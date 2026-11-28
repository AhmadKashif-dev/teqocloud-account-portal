import type { APIGatewayProxyEventV2, APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';

/**
 * Realistic API Gateway HTTP API (payload v2.0) events. `claims` is what the Cognito JWT
 * authorizer puts on the request after verifying the access token.
 */
export function httpEvent(options: {
  method: string;
  path: string;
  body?: unknown;
  rawBody?: string;
}): APIGatewayProxyEventV2 {
  const body =
    options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  return {
    version: '2.0',
    routeKey: `${options.method} ${options.path}`,
    rawPath: options.path,
    rawQueryString: '',
    headers: { 'content-type': 'application/json', host: 'api.example.test' },
    isBase64Encoded: false,
    ...(body === undefined ? {} : { body }),
    requestContext: {
      accountId: '123456789012',
      apiId: 'api-id',
      domainName: 'api.example.test',
      domainPrefix: 'api',
      requestId: 'request-id',
      routeKey: `${options.method} ${options.path}`,
      stage: '$default',
      time: '28/Nov/2026:12:00:00 +0000',
      timeEpoch: 1_795_867_200_000,
      http: {
        method: options.method,
        path: options.path,
        protocol: 'HTTP/1.1',
        sourceIp: '203.0.113.10',
        userAgent: 'vitest',
      },
    },
  };
}

export function authorizedEvent(options: {
  method: string;
  path: string;
  sub?: string;
  body?: unknown;
  rawBody?: string;
}): APIGatewayProxyEventV2WithJWTAuthorizer {
  const base = httpEvent(options);
  return {
    ...base,
    requestContext: {
      ...base.requestContext,
      authorizer: {
        principalId: '',
        integrationLatency: 0,
        jwt: {
          claims:
            options.sub === undefined
              ? {}
              : { sub: options.sub, client_id: 'client-id', token_use: 'access' },
          scopes: [],
        },
      },
    },
  };
}

/** Parses a handler's JSON response for assertions. */
export function parseResponse(result: unknown): { status: number; body: any } {
  const response = result as { statusCode: number; body?: string };
  return {
    status: response.statusCode,
    body: response.body ? JSON.parse(response.body) : undefined,
  };
}
