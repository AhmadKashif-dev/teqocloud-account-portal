import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from 'aws-lambda';
import { getUserId } from '../lib/auth.js';
import { createProfileRepository } from '../lib/clients.js';
import { errorResponse, json } from '../lib/http.js';
import { ProfileService } from '../services/profile-service.js';

/** GET /profile (authenticated). Returns the caller's own profile. */
export function createGetProfileHandler(getService: () => ProfileService) {
  return async (
    event: APIGatewayProxyEventV2WithJWTAuthorizer,
  ): Promise<APIGatewayProxyResultV2> => {
    try {
      const userId = getUserId(event);
      return json(200, await getService().getProfile(userId));
    } catch (err) {
      return errorResponse(err);
    }
  };
}

let service: ProfileService | undefined;

export const handler = createGetProfileHandler(
  () => (service ??= new ProfileService(createProfileRepository())),
);
