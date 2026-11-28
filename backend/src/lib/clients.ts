import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { CognitoIdentity } from '../identity/cognito-identity.js';
import { ProfileRepository } from '../repositories/profile-repository.js';
import { requireEnv } from './env.js';

/**
 * Production wiring, created once per Lambda container (outside the handler) and reused
 * across invocations. Credentials come from the Lambda execution role; no keys anywhere.
 */
export function createProfileRepository(): ProfileRepository {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  return new ProfileRepository(db, requireEnv('TABLE_NAME'));
}

export function createCognitoIdentity(): CognitoIdentity {
  return new CognitoIdentity(
    new CognitoIdentityProviderClient({}),
    requireEnv('USER_POOL_ID'),
    requireEnv('USER_POOL_CLIENT_ID'),
  );
}
