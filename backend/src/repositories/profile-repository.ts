import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  GetCommand,
  PutCommand,
  UpdateCommand,
  type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { ConflictError, NotFoundError } from '../lib/errors.js';
import type { Profile } from '../lib/profile.js';

export interface ProfileChanges {
  firstName: string;
  lastName: string;
  /** undefined removes the phone number. */
  phone?: string;
}

export interface ProfileStore {
  create(profile: Profile): Promise<void>;
  get(userId: string): Promise<Profile | undefined>;
  update(userId: string, changes: ProfileChanges, updatedAt: string): Promise<Profile>;
}

/** DynamoDB access for profiles. Table: partition key `userId` (the Cognito sub), no sort key. */
export class ProfileRepository implements ProfileStore {
  constructor(
    private readonly db: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  /** Inserts a new profile; never overwrites an existing one. */
  async create(profile: Profile): Promise<void> {
    try {
      await this.db.send(
        new PutCommand({
          TableName: this.tableName,
          Item: profile,
          ConditionExpression: 'attribute_not_exists(userId)',
        }),
      );
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new ConflictError('A profile already exists for this user');
      }
      throw err;
    }
  }

  async get(userId: string): Promise<Profile | undefined> {
    const result = await this.db.send(
      new GetCommand({ TableName: this.tableName, Key: { userId }, ConsistentRead: true }),
    );
    return result.Item as Profile | undefined;
  }

  /**
   * Updates the editable fields of an existing profile and returns the saved item.
   * The condition stops an update from creating a profile that was never registered.
   */
  async update(userId: string, changes: ProfileChanges, updatedAt: string): Promise<Profile> {
    const names: Record<string, string> = {
      '#firstName': 'firstName',
      '#lastName': 'lastName',
      '#updatedAt': 'updatedAt',
      '#phone': 'phone',
    };
    const values: Record<string, unknown> = {
      ':firstName': changes.firstName,
      ':lastName': changes.lastName,
      ':updatedAt': updatedAt,
    };
    let expression = 'SET #firstName = :firstName, #lastName = :lastName, #updatedAt = :updatedAt';
    if (changes.phone === undefined) {
      expression += ' REMOVE #phone';
    } else {
      expression += ', #phone = :phone';
      values[':phone'] = changes.phone;
    }

    try {
      const result = await this.db.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { userId },
          UpdateExpression: expression,
          ConditionExpression: 'attribute_exists(userId)',
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
        }),
      );
      return result.Attributes as Profile;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new NotFoundError('Profile not found');
      }
      throw err;
    }
  }
}
