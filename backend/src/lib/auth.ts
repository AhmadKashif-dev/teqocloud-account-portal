import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';
import { UnauthorizedError } from './errors.js';

/**
 * The caller's user id, taken only from the JWT claims that API Gateway's Cognito
 * authorizer has already verified. Never read a user id from the path, query or body:
 * that is what makes "edit someone else's profile" impossible.
 */
export function getUserId(event: APIGatewayProxyEventV2WithJWTAuthorizer): string {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || sub.length === 0) {
    throw new UnauthorizedError('Missing or invalid access token');
  }
  return sub;
}
