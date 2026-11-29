import type { Page, Route } from '@playwright/test';

/**
 * An in-memory stand-in for Cognito and the portal API, installed with page.route().
 * It behaves like the real services for the flows under test (sign-up, confirmation,
 * login, token refresh, change password, global sign-out, profile read/update), so the
 * E2E tests need no AWS account and no network.
 */

export const REGION = 'eu-west-1';

/**
 * The production Content-Security-Policy (infra/lib/constructs/hosting.ts), with
 * connect-src pointed at the mocked API. Served on every page so the E2E run fails if any
 * component (Radix, cmdk, flags, Tailwind) needs something the real policy would block.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  `connect-src 'self' https://api.e2e.test https://cognito-idp.${'eu-west-1'}.amazonaws.com`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
export const API_URL = 'https://api.e2e.test';
const COGNITO_URL = `https://cognito-idp.${REGION}.amazonaws.com/`;
export const CONFIRMATION_CODE = '123456';

interface User {
  sub: string;
  email: string;
  password: string;
  confirmed: boolean;
  profile: {
    firstName: string;
    lastName: string;
    phone?: string;
    createdAt: string;
    updatedAt: string;
  };
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-amz-target, x-amz-user-agent',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
};

function jwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(payload)}.sig`;
}

export class MockBackend {
  private readonly users = new Map<string, User>();
  private readonly accessTokens = new Map<string, string>(); // token -> sub
  private readonly refreshTokens = new Map<string, string>(); // token -> sub
  private counter = 0;
  /** Requests the API received, for assertions. */
  readonly apiCalls: Array<{ method: string; path: string; body?: unknown }> = [];

  async install(page: Page): Promise<void> {
    // Lowest priority (registered first): add the CSP header to HTML documents only.
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback();
      const response = await route.fetch();
      return route.fulfill({
        response,
        headers: { ...response.headers(), 'content-security-policy': CSP },
      });
    });
    // Record CSP violations so tests can assert there are none.
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`,
        );
      });
    });
    await page.route('**/config.json', (route) =>
      route.fulfill({
        json: {
          region: REGION,
          apiUrl: API_URL,
          userPoolId: `${REGION}_e2e`,
          userPoolClientId: 'e2e-client',
        },
      }),
    );
    await page.route(COGNITO_URL, (route) => this.cognito(route));
    await page.route(`${API_URL}/**`, (route) => this.api(route));
  }

  async cspViolations(page: Page): Promise<string[]> {
    return page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
    );
  }

  /** Simulates every access and refresh token expiring (e.g. the user was away for days). */
  expireAllTokens(): void {
    this.accessTokens.clear();
    this.refreshTokens.clear();
  }

  /** Adds an already-confirmed user, as if they registered earlier. */
  seedUser(email: string, password: string, firstName = 'Existing', lastName = 'User'): void {
    const now = new Date().toISOString();
    this.users.set(email, {
      sub: `sub-${++this.counter}`,
      email,
      password,
      confirmed: true,
      profile: { firstName, lastName, createdAt: now, updatedAt: now },
    });
  }

  // ---------------------------------------------------------------- Cognito

  private async cognito(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const operation = (request.headers()['x-amz-target'] ?? '').split('.').pop();
    const body = request.postDataJSON() as Record<string, any>;
    const ok = (json: unknown = {}) => route.fulfill({ status: 200, headers: CORS, json });
    const fail = (type: string, message: string) =>
      route.fulfill({ status: 400, headers: CORS, json: { __type: type, message } });

    switch (operation) {
      case 'InitiateAuth': {
        if (body.AuthFlow === 'REFRESH_TOKEN_AUTH') {
          const sub = this.refreshTokens.get(body.AuthParameters.REFRESH_TOKEN);
          if (!sub) return fail('NotAuthorizedException', 'Refresh Token has expired');
          return ok({ AuthenticationResult: this.issueTokens(this.userBySub(sub)!, false) });
        }
        const user = this.users.get(String(body.AuthParameters.USERNAME).toLowerCase());
        if (!user || user.password !== body.AuthParameters.PASSWORD) {
          return fail('NotAuthorizedException', 'Incorrect username or password.');
        }
        if (!user.confirmed) return fail('UserNotConfirmedException', 'User is not confirmed.');
        return ok({ AuthenticationResult: this.issueTokens(user, true) });
      }
      case 'ConfirmSignUp': {
        const user = this.users.get(body.Username);
        if (!user)
          return fail('UserNotFoundException', 'Username/client id combination not found.');
        if (body.ConfirmationCode !== CONFIRMATION_CODE) {
          return fail(
            'CodeMismatchException',
            'Invalid verification code provided, please try again.',
          );
        }
        user.confirmed = true;
        return ok();
      }
      case 'ResendConfirmationCode':
        return ok({ CodeDeliveryDetails: { Destination: 'x***@e***', DeliveryMedium: 'EMAIL' } });
      case 'ChangePassword': {
        const user = this.userByAccessToken(body.AccessToken);
        if (!user) return fail('NotAuthorizedException', 'Access Token has expired');
        if (user.password !== body.PreviousPassword) {
          return fail('NotAuthorizedException', 'Incorrect username or password.');
        }
        user.password = body.ProposedPassword;
        return ok();
      }
      case 'GlobalSignOut': {
        const user = this.userByAccessToken(body.AccessToken);
        if (user) this.revoke(user.sub);
        return ok();
      }
      default:
        return fail('InvalidParameterException', `Unsupported operation ${operation}`);
    }
  }

  private issueTokens(user: User, withRefresh: boolean) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const id = ++this.counter;
    const accessToken = jwt({ sub: user.sub, token_use: 'access', exp, id });
    this.accessTokens.set(accessToken, user.sub);
    const result: Record<string, unknown> = {
      AccessToken: accessToken,
      IdToken: jwt({ sub: user.sub, email: user.email, token_use: 'id', exp }),
      ExpiresIn: 3600,
      TokenType: 'Bearer',
    };
    if (withRefresh) {
      const refreshToken = `refresh-${id}`;
      this.refreshTokens.set(refreshToken, user.sub);
      result.RefreshToken = refreshToken;
    }
    return result;
  }

  private revoke(sub: string) {
    for (const [token, owner] of this.accessTokens)
      if (owner === sub) this.accessTokens.delete(token);
    for (const [token, owner] of this.refreshTokens)
      if (owner === sub) this.refreshTokens.delete(token);
  }

  private userBySub(sub: string) {
    return [...this.users.values()].find((u) => u.sub === sub);
  }

  private userByAccessToken(token: string) {
    const sub = this.accessTokens.get(token);
    return sub ? this.userBySub(sub) : undefined;
  }

  // ---------------------------------------------------------------- API

  private async api(route: Route) {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const path = new URL(request.url()).pathname;
    const body = request.postData() ? request.postDataJSON() : undefined;
    this.apiCalls.push({ method: request.method(), path, body });
    const reply = (status: number, json: unknown) => route.fulfill({ status, headers: CORS, json });
    const error = (
      status: number,
      code: string,
      message: string,
      fieldErrors?: Record<string, string>,
    ) => reply(status, { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } });

    if (request.method() === 'POST' && path === '/register') {
      const email = String(body.email).trim().toLowerCase();
      if (this.users.has(email)) {
        return error(409, 'CONFLICT', 'An account with this email already exists', {
          email: 'An account with this email already exists',
        });
      }
      const now = new Date().toISOString();
      this.users.set(email, {
        sub: `sub-${++this.counter}`,
        email,
        password: body.password,
        confirmed: false,
        profile: {
          firstName: body.firstName,
          lastName: body.lastName,
          phone: body.phone,
          createdAt: now,
          updatedAt: now,
        },
      });
      return reply(201, {
        email,
        confirmationRequired: true,
        codeDeliveryDestination: 'x***@e***',
      });
    }

    // Protected routes: what API Gateway's JWT authorizer would do.
    const token = request.headers()['authorization']?.replace(/^Bearer /, '') ?? '';
    const user = this.userByAccessToken(token);
    if (!user) return reply(401, { message: 'Unauthorized' });

    if (path === '/profile' && request.method() === 'GET') {
      return reply(200, { email: user.email, ...user.profile });
    }
    if (path === '/profile' && request.method() === 'PUT') {
      user.profile = {
        ...user.profile,
        firstName: body.firstName,
        lastName: body.lastName,
        phone: body.phone ?? undefined,
        updatedAt: new Date().toISOString(),
      };
      return reply(200, { email: user.email, ...user.profile });
    }
    return error(404, 'NOT_FOUND', 'Not found');
  }
}
