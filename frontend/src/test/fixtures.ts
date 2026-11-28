import type { AppConfig } from '../config/config';

export const TEST_CONFIG: AppConfig = {
  region: 'eu-west-1',
  apiUrl: 'https://api.portal.test',
  userPoolId: 'eu-west-1_TestPool',
  userPoolClientId: 'test-client-id',
};

export const COGNITO_URL = `https://cognito-idp.${TEST_CONFIG.region}.amazonaws.com/`;
export const API_URL = TEST_CONFIG.apiUrl;

/** An unsigned JWT with the given payload: enough for the browser, which never verifies. */
export function makeJwt(payload: Record<string, unknown>): string {
  // JWTs are base64url-encoded UTF-8 JSON.
  const encode = (value: unknown) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.signature`;
}

/** Cognito's AuthenticationResult for a user, valid for `ttlSeconds`. */
export function authResult(email = 'ada@example.com', ttlSeconds = 3600, label = 'a') {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return {
    AccessToken: makeJwt({ sub: 'sub-1', token_use: 'access', exp, label }),
    IdToken: makeJwt({ sub: 'sub-1', email, token_use: 'id', exp }),
    RefreshToken: 'refresh-token',
    ExpiresIn: ttlSeconds,
    TokenType: 'Bearer',
  };
}

export const PROFILE = {
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  phone: '+358401234567',
  createdAt: '2026-11-01T10:00:00.000Z',
  updatedAt: '2026-11-01T10:00:00.000Z',
};

export const STRONG_PASSWORD = 'Str0ng!Passw0rd';
