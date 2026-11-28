import type { IdentityProvider } from '../identity/cognito-identity.js';
import { logger } from '../lib/logger.js';
import { toProfileView, type Profile, type ProfileView } from '../lib/profile.js';
import { registerSchema, validate } from '../lib/validation.js';
import type { ProfileStore } from '../repositories/profile-repository.js';

export interface RegistrationResult {
  profile: ProfileView;
  /** Where Cognito sent the confirmation code (masked). */
  codeDeliveryDestination?: string;
}

/**
 * Registration writes to two systems: Cognito (identity) and DynamoDB (profile).
 * There is no transaction across them, so this service makes the pair all-or-nothing:
 *
 *   1. Cognito SignUp       - fails: nothing was written, just report the error.
 *   2. DynamoDB PutItem     - fails: undo step 1 with AdminDeleteUser, then report.
 *
 * If the undo itself fails, the orphaned Cognito user is logged for manual clean-up and
 * the original error is still returned.
 */
export class RegistrationService {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly profiles: ProfileStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async register(input: unknown): Promise<RegistrationResult> {
    const data = validate(registerSchema, input);

    const { userSub, codeDeliveryDestination } = await this.identity.signUp(
      data.email,
      data.password,
    );

    const timestamp = this.now().toISOString();
    const profile: Profile = {
      userId: userSub,
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      ...(data.phone ? { phone: data.phone } : {}),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    try {
      await this.profiles.create(profile);
    } catch (err) {
      await this.compensate(userSub);
      throw err;
    }

    return { profile: toProfileView(profile), codeDeliveryDestination };
  }

  /** Removes the Cognito user created in step 1 so no half-registered account remains. */
  private async compensate(userSub: string): Promise<void> {
    try {
      await this.identity.deleteUser(userSub);
      logger.warn('Registration rolled back: profile write failed, Cognito user deleted', {
        userSub,
      });
    } catch (deleteErr) {
      logger.error('Registration rollback failed: orphaned Cognito user needs manual clean-up', {
        userSub,
        error: deleteErr instanceof Error ? deleteErr.message : String(deleteErr),
      });
    }
  }
}
