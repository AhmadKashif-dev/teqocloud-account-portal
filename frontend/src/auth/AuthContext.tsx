import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useConfig } from '../config/ConfigContext';
import { CognitoClient } from './cognito';
import {
  clearSession,
  isExpiring,
  loadSession,
  saveSession,
  sessionFromTokens,
  type Session,
} from './session';

/** Why the user was last signed out, so the login page can say so. */
export type SignOutReason = 'logout' | 'expired';

export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has expired. Please log in again.');
    this.name = 'SessionExpiredError';
  }
}

interface AuthContextValue {
  session: Session | null;
  signOutReason: SignOutReason | null;
  cognito: CognitoClient;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  /** Ends the session because the API or Cognito rejected the token. */
  expireSession(): void;
  /** A valid access token, refreshed first if it is about to expire. */
  getAccessToken(): Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  cognito: cognitoOverride,
}: {
  children: ReactNode;
  cognito?: CognitoClient;
}) {
  const config = useConfig();
  const cognito = useMemo(
    () => cognitoOverride ?? new CognitoClient(config.region, config.userPoolClientId),
    [cognitoOverride, config.region, config.userPoolClientId],
  );
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [signOutReason, setSignOutReason] = useState<SignOutReason | null>(null);
  // Several requests may need a refresh at once; share one refresh call between them.
  const refreshing = useRef<Promise<Session> | null>(null);

  const store = useCallback((next: Session | null, reason: SignOutReason | null = null) => {
    if (next) saveSession(next);
    else clearSession();
    setSession(next);
    setSignOutReason(reason);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      store(sessionFromTokens(await cognito.signIn(email, password)));
    },
    [cognito, store],
  );

  const logout = useCallback(async () => {
    const current = loadSession();
    store(null, 'logout');
    if (current) {
      // Best effort: the local session is already gone even if this call fails.
      await cognito.globalSignOut(current.accessToken).catch(() => undefined);
    }
  }, [cognito, store]);

  const expireSession = useCallback(() => store(null, 'expired'), [store]);

  const getAccessToken = useCallback(async () => {
    const current = loadSession();
    if (!current) throw new SessionExpiredError();
    if (!isExpiring(current)) return current.accessToken;

    refreshing.current ??= cognito
      .refresh(current.refreshToken)
      .then((tokens) => sessionFromTokens(tokens, current.refreshToken))
      .finally(() => {
        refreshing.current = null;
      });
    try {
      const next = await refreshing.current;
      store(next);
      return next.accessToken;
    } catch {
      expireSession();
      throw new SessionExpiredError();
    }
  }, [cognito, store, expireSession]);

  const value = useMemo(
    () => ({ session, signOutReason, cognito, login, logout, expireSession, getAccessToken }),
    [session, signOutReason, cognito, login, logout, expireSession, getAccessToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
