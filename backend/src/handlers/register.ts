import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { createCognitoIdentity, createProfileRepository } from '../lib/clients.js';
import { errorResponse, json, parseJsonBody } from '../lib/http.js';
import { RegistrationService } from '../services/registration-service.js';

/** POST /register (public). Creates the Cognito user and the profile, or neither. */
export function createRegisterHandler(getService: () => RegistrationService) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    try {
      const body = parseJsonBody(event.body, event.isBase64Encoded);
      const result = await getService().register(body);
      return json(201, {
        email: result.profile.email,
        confirmationRequired: true,
        codeDeliveryDestination: result.codeDeliveryDestination,
      });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

let service: RegistrationService | undefined;

export const handler = createRegisterHandler(
  () => (service ??= new RegistrationService(createCognitoIdentity(), createProfileRepository())),
);
