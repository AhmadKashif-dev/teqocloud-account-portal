/**
 * Client for the portal API. Protected calls send the Cognito access token as a Bearer
 * token; API Gateway's JWT authorizer verifies it before any Lambda runs.
 */

export interface Profile {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface RegisterResult {
  email: string;
  confirmationRequired: boolean;
  codeDeliveryDestination?: string;
}

export interface UpdateProfileInput {
  firstName: string;
  lastName: string;
  phone: string | null;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken: () => Promise<string>;
  /** Called when the API says the token is no longer valid (expired or revoked). */
  onUnauthorized: () => void;
  fetchImpl?: typeof fetch;
}

export class ApiClient {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: ApiClientOptions) {
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  register(input: RegisterInput): Promise<RegisterResult> {
    return this.request('POST', '/register', input, false);
  }

  getProfile(): Promise<Profile> {
    return this.request('GET', '/profile', undefined, true);
  }

  updateProfile(input: UpdateProfileInput): Promise<Profile> {
    return this.request('PUT', '/profile', input, true);
  }

  private async request<T>(
    method: string,
    path: string,
    body: unknown,
    authenticated: boolean,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (authenticated) headers.authorization = `Bearer ${await this.options.getAccessToken()}`;

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.options.baseUrl}${path}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        'Could not reach the server. Check your connection and try again.',
      );
    }

    const payload = await response.json().catch(() => undefined);
    if (response.ok) return payload as T;

    if (response.status === 401 && authenticated) this.options.onUnauthorized();
    const error = (
      payload as {
        error?: { code?: string; message?: string; fieldErrors?: Record<string, string> };
      }
    )?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'HTTP_ERROR',
      response.status === 401
        ? 'Your session has expired. Please log in again.'
        : (error?.message ?? 'Something went wrong. Please try again.'),
      error?.fieldErrors ?? {},
    );
  }
}
