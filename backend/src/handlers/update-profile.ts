import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { getUserId } from '../lib/auth.js';
import { createProfileRepository } from '../lib/clients.js';
import { errorResponse, json, parseJsonBody } from '../lib/http.js';
import { ProfileService } from '../services/profile-service.js';

/** PUT /profile (authenticated). Updates the caller's own profile and returns it. */
export function createUpdateProfileHandler(getService: () => ProfileService) {
  return async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyResultV2> => {
    try {
      const userId = getUserId(event);
      const body = parseJsonBody(event.body, event.isBase64Encoded);
      return json(200, await getService().updateProfile(userId, body));
    } catch (err) {
      return errorResponse(err);
    }
  };
}

let service: ProfileService | undefined;

export const handler = createUpdateProfileHandler(
  () => (service ??= new ProfileService(createProfileRepository())),
);
