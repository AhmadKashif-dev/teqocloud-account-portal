import {
  AdminDeleteUserCommand,
  CognitoIdentityProviderServiceException,
  SignUpCommand,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { ConflictError, ValidationError } from '../lib/errors.js';

export interface SignUpResult {
  /** The Cognito `sub`: the stable user id used as the DynamoDB key. */
  userSub: string;
  /** Where the confirmation code was sent, masked by Cognito (e.g. k***@g***). */
  codeDeliveryDestination?: string;
}

/** What the registration service needs from the identity provider. */
export interface IdentityProvider {
  signUp(email: string, password: string): Promise<SignUpResult>;
  /** Removes a user again; used only to undo a sign-up whose profile write failed. */
  deleteUser(userSub: string): Promise<void>;
}

/**
 * Cognito implementation. Only identity data (email + password) goes to Cognito; names and
 * phone live in DynamoDB, so there is a single source of truth for profile fields.
 */
export class CognitoIdentity implements IdentityProvider {
  constructor(
    private readonly client: CognitoIdentityProviderClient,
    private readonly userPoolId: string,
    private readonly clientId: string,
  ) {}

  async signUp(email: string, password: string): Promise<SignUpResult> {
    try {
      const result = await this.client.send(
        new SignUpCommand({
          ClientId: this.clientId,
          Username: email,
          Password: password,
          UserAttributes: [{ Name: 'email', Value: email }],
        }),
      );
      if (!result.UserSub) throw new Error('Cognito SignUp returned no UserSub');
      return {
        userSub: result.UserSub,
        codeDeliveryDestination: result.CodeDeliveryDetails?.Destination,
      };
    } catch (err) {
      throw mapSignUpError(err);
    }
  }

  async deleteUser(userSub: string): Promise<void> {
    // In a pool that signs in with email, the internal username is the sub.
    await this.client.send(
      new AdminDeleteUserCommand({ UserPoolId: this.userPoolId, Username: userSub }),
    );
  }
}

/** Turns Cognito's sign-up errors into field-level errors the form can show. */
function mapSignUpError(err: unknown): unknown {
  if (!(err instanceof CognitoIdentityProviderServiceException)) return err;
  switch (err.name) {
    case 'UsernameExistsException':
      return new ConflictError('An account with this email already exists', {
        email: 'An account with this email already exists',
      });
    case 'InvalidPasswordException':
      return new ValidationError('Password does not meet the requirements', {
        password: err.message.replace(/^Password did not conform with policy: /, ''),
      });
    case 'InvalidParameterException':
      return new ValidationError('Some fields are invalid', { _root: err.message });
    default:
      return err;
  }
}
