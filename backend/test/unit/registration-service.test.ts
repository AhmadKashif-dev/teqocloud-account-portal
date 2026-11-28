import {
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
  SignUpCommand,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CognitoIdentity } from '../../src/identity/cognito-identity.js';
import { ConflictError, ValidationError } from '../../src/lib/errors.js';
import { ProfileRepository } from '../../src/repositories/profile-repository.js';
import { RegistrationService } from '../../src/services/registration-service.js';
import { VALID_REGISTRATION } from '../support/fakes.js';

// Both AWS clients are mocked, so these tests cover the real service, identity client and
// repository together, including the compensation path, without any network calls.
const cognito = mockClient(CognitoIdentityProviderClient);
const ddb = mockClient(DynamoDBDocumentClient);
const meta = { $metadata: {} };
const NOW = new Date('2026-11-28T10:00:00.000Z');

const service = new RegistrationService(
  new CognitoIdentity(new CognitoIdentityProviderClient({}), 'pool-id', 'client-id'),
  new ProfileRepository(DynamoDBDocumentClient.from(new DynamoDBClient({})), 'profiles'),
  () => NOW,
);

beforeEach(() => {
  cognito.reset();
  ddb.reset();
  cognito.on(SignUpCommand).resolves({
    UserSub: 'sub-1',
    UserConfirmed: false,
    CodeDeliveryDetails: { Destination: 'a***@e***' },
  });
  cognito.on(AdminDeleteUserCommand).resolves({});
  ddb.on(PutCommand).resolves({});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('RegistrationService.register', () => {
  it('creates the Cognito user, then the profile keyed by the sub', async () => {
    const result = await service.register(VALID_REGISTRATION);

    expect(result).toEqual({
      profile: {
        email: 'ada.lovelace@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '+358401234567',
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      },
      codeDeliveryDestination: 'a***@e***',
    });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.Item).toMatchObject({
      userId: 'sub-1',
      email: 'ada.lovelace@example.com',
    });
  });

  it('never stores the password in DynamoDB', async () => {
    await service.register(VALID_REGISTRATION);

    const item = ddb.commandCalls(PutCommand)[0]!.args[0].input.Item!;
    expect(Object.keys(item).sort()).toEqual([
      'createdAt',
      'email',
      'firstName',
      'lastName',
      'phone',
      'updatedAt',
      'userId',
    ]);
    expect(JSON.stringify(item)).not.toContain(VALID_REGISTRATION.password);
  });

  it('omits the phone attribute when no phone is given', async () => {
    await service.register({ ...VALID_REGISTRATION, phone: '' });
    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input.Item).not.toHaveProperty('phone');
  });

  it('rejects invalid input before calling Cognito', async () => {
    await expect(service.register({ ...VALID_REGISTRATION, email: 'nope' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(cognito.commandCalls(SignUpCommand)).toHaveLength(0);
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it('rejects a duplicate email and writes nothing to DynamoDB', async () => {
    cognito.on(SignUpCommand).rejects(new UsernameExistsException({ message: 'exists', ...meta }));

    await expect(service.register(VALID_REGISTRATION)).rejects.toBeInstanceOf(ConflictError);
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
    expect(cognito.commandCalls(AdminDeleteUserCommand)).toHaveLength(0);
  });

  describe('compensation when the profile write fails', () => {
    it('deletes the Cognito user and reports the original error', async () => {
      ddb.on(PutCommand).rejects(new Error('DynamoDB unavailable'));

      await expect(service.register(VALID_REGISTRATION)).rejects.toThrow('DynamoDB unavailable');

      const deletes = cognito.commandCalls(AdminDeleteUserCommand);
      expect(deletes).toHaveLength(1);
      expect(deletes[0]!.args[0].input).toEqual({ UserPoolId: 'pool-id', Username: 'sub-1' });
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('rolled back'));
    });

    it('still reports the original error if the rollback also fails, and logs the orphan', async () => {
      ddb.on(PutCommand).rejects(new Error('DynamoDB unavailable'));
      cognito.on(AdminDeleteUserCommand).rejects(new Error('Cognito unavailable'));

      await expect(service.register(VALID_REGISTRATION)).rejects.toThrow('DynamoDB unavailable');

      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('sub-1'));
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('manual clean-up'));
    });
  });
});
