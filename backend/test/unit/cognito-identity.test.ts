import {
  AdminDeleteUserCommand,
  CognitoIdentityProviderClient,
  InvalidParameterException,
  InvalidPasswordException,
  SignUpCommand,
  TooManyRequestsException,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { CognitoIdentity } from '../../src/identity/cognito-identity.js';
import { ConflictError, ValidationError } from '../../src/lib/errors.js';

const cognito = mockClient(CognitoIdentityProviderClient);
const identity = new CognitoIdentity(new CognitoIdentityProviderClient({}), 'pool-id', 'client-id');
const meta = { $metadata: {} };

beforeEach(() => cognito.reset());

describe('CognitoIdentity.signUp', () => {
  it('signs up with the email as username and returns the sub', async () => {
    cognito.on(SignUpCommand).resolves({
      UserSub: 'sub-1',
      UserConfirmed: false,
      CodeDeliveryDetails: { Destination: 'a***@e***', DeliveryMedium: 'EMAIL' },
    });

    await expect(identity.signUp('ada@example.com', 'Str0ng!Passw0rd')).resolves.toEqual({
      userSub: 'sub-1',
      codeDeliveryDestination: 'a***@e***',
    });
    expect(cognito.commandCalls(SignUpCommand)[0]!.args[0].input).toEqual({
      ClientId: 'client-id',
      Username: 'ada@example.com',
      Password: 'Str0ng!Passw0rd',
      UserAttributes: [{ Name: 'email', Value: 'ada@example.com' }],
    });
  });

  it('maps a duplicate email to a 409 with an email field error', async () => {
    cognito.on(SignUpCommand).rejects(new UsernameExistsException({ message: 'exists', ...meta }));

    const err = await identity.signUp('ada@example.com', 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).fieldErrors).toEqual({
      email: 'An account with this email already exists',
    });
  });

  it('maps a weak password to a password field error', async () => {
    cognito.on(SignUpCommand).rejects(
      new InvalidPasswordException({
        message: 'Password did not conform with policy: Password must have symbol characters',
        ...meta,
      }),
    );

    const err = await identity.signUp('ada@example.com', 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).fieldErrors).toEqual({
      password: 'Password must have symbol characters',
    });
  });

  it('maps invalid parameters to a validation error', async () => {
    cognito.on(SignUpCommand).rejects(new InvalidParameterException({ message: 'bad', ...meta }));
    await expect(identity.signUp('a@b.co', 'x')).rejects.toBeInstanceOf(ValidationError);
  });

  it('passes other errors through unchanged', async () => {
    const throttled = new TooManyRequestsException({ message: 'slow down', ...meta });
    cognito.on(SignUpCommand).rejects(throttled);
    await expect(identity.signUp('a@b.co', 'x')).rejects.toBe(throttled);
  });

  it('fails if Cognito returns no sub', async () => {
    cognito.on(SignUpCommand).resolves({ UserConfirmed: false });
    await expect(identity.signUp('a@b.co', 'x')).rejects.toThrow('no UserSub');
  });
});

describe('CognitoIdentity.deleteUser', () => {
  it('deletes the user by sub in the configured pool', async () => {
    cognito.on(AdminDeleteUserCommand).resolves({});

    await identity.deleteUser('sub-1');

    expect(cognito.commandCalls(AdminDeleteUserCommand)[0]!.args[0].input).toEqual({
      UserPoolId: 'pool-id',
      Username: 'sub-1',
    });
  });
});
