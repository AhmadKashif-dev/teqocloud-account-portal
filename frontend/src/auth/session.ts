import type { AuthTokens } from './cognito';
import { decodeJwtPayload } from './jwt';

/**
 * The signed-in user's tokens. Kept in sessionStorage so a page reload keeps you signed
 * in, while closing the tab signs you out. Nothing auth-related is stored anywhere else.
 */
export interface Session {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  /** Epoch milliseconds when the access token expires (from its `exp` claim). */
  expiresAt: number;
  email: string;
}

const STORAGE_KEY = 'portal.session';

export function sessionFromTokens(tokens: AuthTokens, previousRefreshToken?: string): Session {
  const refreshToken = tokens.refreshToken ?? previousRefreshToken;
  if (!refreshToken) throw new Error('No refresh token');
  const access = decodeJwtPayload(tokens.accessToken);
  const id = decodeJwtPayload(tokens.idToken);
  return {
    accessToken: tokens.accessToken,
    idToken: tokens.idToken,
    refreshToken,
    expiresAt:
      typeof access.exp === 'number' ? access.exp * 1000 : Date.now() + tokens.expiresIn * 1000,
    email: typeof id.email === 'string' ? id.email : '',
  };
}

/** True when the access token expires within `marginMs` (refresh a little early). */
export function isExpiring(session: Session, now = Date.now(), marginMs = 60_000): boolean {
  return session.expiresAt - marginMs <= now;
}

export function loadSession(storage: Storage = sessionStorage): Session | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session, storage: Storage = sessionStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(storage: Storage = sessionStorage): void {
  storage.removeItem(STORAGE_KEY);
}
