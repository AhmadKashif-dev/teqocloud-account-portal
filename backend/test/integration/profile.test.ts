import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGetProfileHandler } from '../../src/handlers/get-profile.js';
import { createUpdateProfileHandler } from '../../src/handlers/update-profile.js';
import type { Profile } from '../../src/lib/profile.js';
import { ProfileRepository } from '../../src/repositories/profile-repository.js';
import { ProfileService } from '../../src/services/profile-service.js';
import { createProfilesTable, deleteTable, localClients } from '../support/dynamodb-local.js';
import { authorizedEvent, parseResponse } from '../support/events.js';

const { client, doc } = localClients();
let tableName: string;
let getProfile: ReturnType<typeof createGetProfileHandler>;
let updateProfile: ReturnType<typeof createUpdateProfileHandler>;

const alice: Profile = {
  userId: 'sub-alice',
  email: 'alice@example.com',
  firstName: 'Alice',
  lastName: 'Liddell',
  phone: '+358401111111',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};
const bob: Profile = { ...alice, userId: 'sub-bob', email: 'bob@example.com', firstName: 'Bob' };

async function stored(userId: string) {
  const { Item } = await doc.send(new GetCommand({ TableName: tableName, Key: { userId } }));
  return Item as Profile | undefined;
}

beforeAll(async () => {
  tableName = await createProfilesTable(client);
  const service = new ProfileService(new ProfileRepository(doc, tableName));
  getProfile = createGetProfileHandler(() => service);
  updateProfile = createUpdateProfileHandler(() => service);
});
afterAll(async () => {
  await deleteTable(client, tableName);
});
beforeEach(async () => {
  for (const item of [alice, bob])
    await doc.send(new PutCommand({ TableName: tableName, Item: item }));
});

describe('GET /profile against DynamoDB Local', () => {
  it('returns the caller’s own profile', async () => {
    const res = parseResponse(
      await getProfile(authorizedEvent({ method: 'GET', path: '/profile', sub: 'sub-alice' })),
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      email: 'alice@example.com',
      firstName: 'Alice',
      lastName: 'Liddell',
      phone: '+358401111111',
      createdAt: alice.createdAt,
      updatedAt: alice.updatedAt,
    });
  });

  it('rejects a request without verified token claims', async () => {
    const res = parseResponse(
      await getProfile(authorizedEvent({ method: 'GET', path: '/profile' })),
    );

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 404 for a user with no profile', async () => {
    const res = parseResponse(
      await getProfile(authorizedEvent({ method: 'GET', path: '/profile', sub: 'sub-nobody' })),
    );
    expect(res.status).toBe(404);
  });
});

describe('PUT /profile against DynamoDB Local', () => {
  it('saves the changes and returns the stored profile', async () => {
    const res = parseResponse(
      await updateProfile(
        authorizedEvent({
          method: 'PUT',
          path: '/profile',
          sub: 'sub-alice',
          body: { firstName: 'Alicia', lastName: 'Liddell', phone: null },
        }),
      ),
    );

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ firstName: 'Alicia', email: 'alice@example.com' });
    expect(res.body).not.toHaveProperty('phone');
    expect(res.body.updatedAt).not.toBe(alice.updatedAt);
    const item = await stored('sub-alice');
    expect(item?.firstName).toBe('Alicia');
    expect(item).not.toHaveProperty('phone');
  });

  it('cannot edit someone else’s profile: a userId in the body is rejected', async () => {
    const res = parseResponse(
      await updateProfile(
        authorizedEvent({
          method: 'PUT',
          path: '/profile',
          sub: 'sub-alice',
          body: { userId: 'sub-bob', firstName: 'Hacked', lastName: 'Hacked' },
        }),
      ),
    );

    expect(res.status).toBe(400);
    expect(res.body.error.fieldErrors.userId).toBe('This field is not allowed');
    expect((await stored('sub-bob'))?.firstName).toBe('Bob');
    expect((await stored('sub-alice'))?.firstName).toBe('Alice');
  });

  it('cannot edit someone else’s profile: path and query ids are ignored', async () => {
    const event = authorizedEvent({
      method: 'PUT',
      path: '/profile',
      sub: 'sub-alice',
      body: { firstName: 'Changed', lastName: 'Liddell' },
    });
    event.pathParameters = { userId: 'sub-bob' };
    event.queryStringParameters = { userId: 'sub-bob' };

    const res = parseResponse(await updateProfile(event));

    expect(res.status).toBe(200);
    expect((await stored('sub-alice'))?.firstName).toBe('Changed');
    expect((await stored('sub-bob'))?.firstName).toBe('Bob');
  });

  it('cannot change the read-only email', async () => {
    const res = parseResponse(
      await updateProfile(
        authorizedEvent({
          method: 'PUT',
          path: '/profile',
          sub: 'sub-alice',
          body: { firstName: 'Alice', lastName: 'Liddell', email: 'new@example.com' },
        }),
      ),
    );

    expect(res.status).toBe(400);
    expect((await stored('sub-alice'))?.email).toBe('alice@example.com');
  });

  it('does not create a profile for a user who never registered', async () => {
    const res = parseResponse(
      await updateProfile(
        authorizedEvent({
          method: 'PUT',
          path: '/profile',
          sub: 'sub-nobody',
          body: { firstName: 'Ghost', lastName: 'User' },
        }),
      ),
    );

    expect(res.status).toBe(404);
    expect(await stored('sub-nobody')).toBeUndefined();
  });

  it('rejects a request without verified token claims', async () => {
    const res = parseResponse(
      await updateProfile(
        authorizedEvent({
          method: 'PUT',
          path: '/profile',
          body: { firstName: 'A', lastName: 'B' },
        }),
      ),
    );
    expect(res.status).toBe(401);
  });
});
