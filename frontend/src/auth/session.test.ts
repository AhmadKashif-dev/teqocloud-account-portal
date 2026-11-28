import { describe, expect, it } from 'vitest';
import { makeJwt } from '../test/fixtures';
import { isExpiring, loadSession, saveSession, sessionFromTokens } from './session';

describe('session', () => {
  const exp = 2_000_000_000;
  const tokens = {
    accessToken: makeJwt({ sub: 's', exp }),
    idToken: makeJwt({ sub: 's', email: 'ünï@example.com' }),
    refreshToken: 'r',
    expiresIn: 3600,
  };

  it('reads expiry from the access token and email (UTF-8) from the ID token', () => {
    expect(sessionFromTokens(tokens)).toMatchObject({
      expiresAt: exp * 1000,
      email: 'ünï@example.com',
    });
  });

  it('keeps the previous refresh token after a refresh', () => {
    const { refreshToken: _r, ...refreshed } = tokens;
    expect(sessionFromTokens(refreshed, 'old').refreshToken).toBe('old');
    expect(() => sessionFromTokens(refreshed)).toThrow('No refresh token');
  });

  it('treats a token as expiring one minute early', () => {
    const session = sessionFromTokens(tokens);
    expect(isExpiring(session, exp * 1000 - 120_000)).toBe(false);
    expect(isExpiring(session, exp * 1000 - 30_000)).toBe(true);
  });

  it('survives corrupt storage', () => {
    sessionStorage.setItem('portal.session', '{not json');
    expect(loadSession()).toBeNull();
    saveSession(sessionFromTokens(tokens));
    expect(loadSession()?.refreshToken).toBe('r');
  });
});
