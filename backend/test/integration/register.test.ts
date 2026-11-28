import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRegisterHandler } from '../../src/handlers/register.js';
import { ProfileRepository } from '../../src/repositories/profile-repository.js';
import { RegistrationService } from '../../src/services/registration-service.js';
import { createProfilesTable, deleteTable, localClients } from '../support/dynamodb-local.js';
import { httpEvent, parseResponse } from '../support/events.js';
import { FakeIdentity, VALID_REGISTRATION } from '../support/fakes.js';

// Real handler, service and repository against DynamoDB Local. Only Cognito is faked
// (there is no offline Cognito), via an in-memory identity provider.
const { client, doc } = localClients();
let tableName: string;
let identity: FakeIdentity;
let handler: ReturnType<typeof createRegisterHandler>;

function register(body: unknown) {
  return handler(httpEvent({ method: 'POST', path: '/register', body })).then(parseResponse);
}

beforeAll(async () => {
  tableName = await createProfilesTable(client);
});
afterAll(async () => {
  await deleteTable(client, tableName);
});

beforeEach(() => {
  identity = new FakeIdentity();
  const service = new RegistrationService(identity, new ProfileRepository(doc, tableName));
  handler = createRegisterHandler(() => service);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('POST /register against DynamoDB Local', () => {
  it('stores a profile keyed by the Cognito sub, without the password', async () => {
    const res = await register(VALID_REGISTRATION);

    expect(res.status).toBe(201);
    const sub = identity.users.get('ada.lovelace@example.com')!;
    const { Item } = await doc.send(new GetCommand({ TableName: tableName, Key: { userId: sub } }));
    expect(Item).toMatchObject({
      userId: sub,
      email: 'ada.lovelace@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '+358401234567',
    });
    expect(Item).not.toHaveProperty('password');
  });

  it('rejects a duplicate registration with 409 and keeps the first profile', async () => {
    await register(VALID_REGISTRATION);
    const sub = identity.users.get('ada.lovelace@example.com')!;

    const res = await register({ ...VALID_REGISTRATION, firstName: 'Impostor' });

    expect(res.status).toBe(409);
    expect(res.body.error.fieldErrors.email).toBe('An account with this email already exists');
    const { Item } = await doc.send(new GetCommand({ TableName: tableName, Key: { userId: sub } }));
    expect(Item?.firstName).toBe('Ada');
  });

  it('returns field errors for invalid input', async () => {
    const res = await register({ email: 'bad', password: 'weak', firstName: '', lastName: '' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fieldErrors).sort()).toEqual([
      'email',
      'firstName',
      'lastName',
      'password',
    ]);
    expect(identity.users.size).toBe(0);
  });

  it('rolls back the Cognito user when the profile write fails', async () => {
    // A table that does not exist makes the real PutItem fail.
    const brokenService = new RegistrationService(
      identity,
      new ProfileRepository(doc, 'table-that-does-not-exist'),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const brokenHandler = createRegisterHandler(() => brokenService);

    const res = parseResponse(
      await brokenHandler(
        httpEvent({ method: 'POST', path: '/register', body: VALID_REGISTRATION }),
      ),
    );

    expect(res.status).toBe(500);
    expect(identity.deleted).toHaveLength(1);
    expect(identity.users.size).toBe(0);
  });
});
