import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError } from '../../src/lib/errors.js';
import type { Profile } from '../../src/lib/profile.js';
import { ProfileRepository } from '../../src/repositories/profile-repository.js';

const ddb = mockClient(DynamoDBDocumentClient);
const repo = new ProfileRepository(DynamoDBDocumentClient.from(new DynamoDBClient({})), 'profiles');
const meta = { $metadata: {} };

const profile: Profile = {
  userId: 'sub-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:00:00.000Z',
};

beforeEach(() => ddb.reset());

describe('ProfileRepository.create', () => {
  it('puts the item only if no profile exists for the user', async () => {
    ddb.on(PutCommand).resolves({});

    await repo.create(profile);

    expect(ddb.commandCalls(PutCommand)[0]!.args[0].input).toEqual({
      TableName: 'profiles',
      Item: profile,
      ConditionExpression: 'attribute_not_exists(userId)',
    });
  });

  it('turns a failed condition into a conflict', async () => {
    ddb.on(PutCommand).rejects(new ConditionalCheckFailedException({ message: 'x', ...meta }));
    await expect(repo.create(profile)).rejects.toBeInstanceOf(ConflictError);
  });

  it('rethrows other DynamoDB errors', async () => {
    ddb.on(PutCommand).rejects(new Error('throttled'));
    await expect(repo.create(profile)).rejects.toThrow('throttled');
  });
});

describe('ProfileRepository.get', () => {
  it('returns the item with a consistent read', async () => {
    ddb.on(GetCommand).resolves({ Item: profile });

    await expect(repo.get('sub-1')).resolves.toEqual(profile);
    expect(ddb.commandCalls(GetCommand)[0]!.args[0].input).toEqual({
      TableName: 'profiles',
      Key: { userId: 'sub-1' },
      ConsistentRead: true,
    });
  });

  it('returns undefined when there is no item', async () => {
    ddb.on(GetCommand).resolves({});
    await expect(repo.get('nobody')).resolves.toBeUndefined();
  });
});

describe('ProfileRepository.update', () => {
  it('sets names and phone on an existing item and returns the new item', async () => {
    const saved = { ...profile, firstName: 'Augusta', phone: '+358401234567' };
    ddb.on(UpdateCommand).resolves({ Attributes: saved });

    await expect(
      repo.update(
        'sub-1',
        { firstName: 'Augusta', lastName: 'Lovelace', phone: '+358401234567' },
        'T2',
      ),
    ).resolves.toEqual(saved);

    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.Key).toEqual({ userId: 'sub-1' });
    expect(input.ConditionExpression).toBe('attribute_exists(userId)');
    expect(input.ReturnValues).toBe('ALL_NEW');
    expect(input.UpdateExpression).toBe(
      'SET #firstName = :firstName, #lastName = :lastName, #updatedAt = :updatedAt, #phone = :phone',
    );
    expect(input.ExpressionAttributeValues).toEqual({
      ':firstName': 'Augusta',
      ':lastName': 'Lovelace',
      ':updatedAt': 'T2',
      ':phone': '+358401234567',
    });
  });

  it('removes the phone when none is given', async () => {
    ddb.on(UpdateCommand).resolves({ Attributes: profile });

    await repo.update('sub-1', { firstName: 'Ada', lastName: 'Lovelace' }, 'T2');

    const input = ddb.commandCalls(UpdateCommand)[0]!.args[0].input;
    expect(input.UpdateExpression).toMatch(/ REMOVE #phone$/);
    expect(input.ExpressionAttributeValues).not.toHaveProperty(':phone');
  });

  it('turns a missing profile into not found', async () => {
    ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'x', ...meta }));
    await expect(
      repo.update('nobody', { firstName: 'A', lastName: 'B' }, 'T2'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rethrows other DynamoDB errors', async () => {
    ddb.on(UpdateCommand).rejects(new Error('boom'));
    await expect(repo.update('sub-1', { firstName: 'A', lastName: 'B' }, 'T2')).rejects.toThrow(
      'boom',
    );
  });
});
