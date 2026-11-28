import { HttpResponse, http, type JsonBodyType, type RequestHandler } from 'msw';
import { COGNITO_URL } from '../fixtures';

// Default handlers shared by all tests. Override per test with server.use(...).
export const handlers: RequestHandler[] = [];

type CognitoReply = (body: Record<string, any>) => Response | Promise<Response>;

/**
 * Mocks the Cognito User Pools API. Cognito uses one URL for everything and picks the
 * operation from the X-Amz-Target header, e.g. "AWSCognitoIdentityProviderService.InitiateAuth".
 */
export function cognito(replies: Record<string, CognitoReply>) {
  return http.post(COGNITO_URL, async ({ request }) => {
    const operation = request.headers.get('x-amz-target')?.split('.').pop() ?? '';
    const reply = replies[operation];
    if (!reply) return cognitoError('InvalidParameterException', `Unmocked operation ${operation}`);
    return reply((await request.json()) as Record<string, any>);
  });
}

export function cognitoOk(body: JsonBodyType = {}) {
  return HttpResponse.json(body, { headers: { 'content-type': 'application/x-amz-json-1.1' } });
}

export function cognitoError(type: string, message = type, status = 400) {
  return HttpResponse.json({ __type: type, message }, { status });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  fieldErrors?: Record<string, string>,
) {
  return HttpResponse.json(
    { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } },
    { status },
  );
}
