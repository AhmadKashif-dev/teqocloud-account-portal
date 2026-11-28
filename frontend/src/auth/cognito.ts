/**
 * A thin client for the Cognito User Pools API, called straight from the browser.
 * These operations are public (no AWS credentials needed): they are authorised by the app
 * client id, a password, a confirmation code or the user's own access token.
 *
 * Using fetch directly keeps the bundle small and makes every call easy to mock in tests.
 */

export class CognitoError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CognitoError';
  }
}

export interface AuthTokens {
  accessToken: string;
  idToken: string;
  /** Absent when tokens come from a refresh: the old refresh token stays valid. */
  refreshToken?: string;
  expiresIn: number;
}

interface AuthenticationResult {
  AccessToken: string;
  IdToken: string;
  RefreshToken?: string;
  ExpiresIn: number;
}

export class CognitoClient {
  private readonly endpoint: string;

  constructor(
    region: string,
    private readonly clientId: string,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {
    this.endpoint = `https://cognito-idp.${region}.amazonaws.com/`;
  }

  async signIn(email: string, password: string): Promise<AuthTokens> {
    const result = await this.call<{
      AuthenticationResult?: AuthenticationResult;
      ChallengeName?: string;
    }>('InitiateAuth', {
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: this.clientId,
      AuthParameters: { USERNAME: email, PASSWORD: password },
    });
    if (!result.AuthenticationResult) {
      throw new CognitoError(
        result.ChallengeName ?? 'UnsupportedChallenge',
        'This account needs a sign-in step the portal does not support.',
      );
    }
    return toTokens(result.AuthenticationResult);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    const result = await this.call<{ AuthenticationResult: AuthenticationResult }>('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: this.clientId,
      AuthParameters: { REFRESH_TOKEN: refreshToken },
    });
    return toTokens(result.AuthenticationResult);
  }

  async confirmSignUp(email: string, code: string): Promise<void> {
    await this.call('ConfirmSignUp', {
      ClientId: this.clientId,
      Username: email,
      ConfirmationCode: code,
    });
  }

  async resendConfirmationCode(email: string): Promise<void> {
    await this.call('ResendConfirmationCode', { ClientId: this.clientId, Username: email });
  }

  async changePassword(accessToken: string, previous: string, proposed: string): Promise<void> {
    await this.call('ChangePassword', {
      AccessToken: accessToken,
      PreviousPassword: previous,
      ProposedPassword: proposed,
    });
  }

  /** Revokes the user's refresh tokens everywhere, so a stolen one stops working. */
  async globalSignOut(accessToken: string): Promise<void> {
    await this.call('GlobalSignOut', { AccessToken: accessToken });
  }

  private async call<T = unknown>(operation: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': `AWSCognitoIdentityProviderService.${operation}`,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new CognitoError(
        'NetworkError',
        'Could not reach the sign-in service. Check your connection.',
      );
    }

    const payload = (await response.json().catch(() => ({}))) as {
      __type?: string;
      message?: string;
      Message?: string;
    };
    if (!response.ok) {
      // Cognito returns e.g. {"__type":"NotAuthorizedException","message":"..."}; some
      // responses prefix the type with a namespace ("com.amazonaws...#Type").
      const code = (payload.__type ?? 'UnknownError').split('#').pop()!;
      throw new CognitoError(code, payload.message ?? payload.Message ?? 'Request failed');
    }
    return payload as T;
  }
}

function toTokens(result: AuthenticationResult): AuthTokens {
  return {
    accessToken: result.AccessToken,
    idToken: result.IdToken,
    expiresIn: result.ExpiresIn,
    ...(result.RefreshToken ? { refreshToken: result.RefreshToken } : {}),
  };
}
