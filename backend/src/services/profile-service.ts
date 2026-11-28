import { NotFoundError } from '../lib/errors.js';
import { toProfileView, type ProfileView } from '../lib/profile.js';
import { updateProfileSchema, validate } from '../lib/validation.js';
import type { ProfileStore } from '../repositories/profile-repository.js';

/** Reads and edits the caller's own profile. `userId` always comes from the verified token. */
export class ProfileService {
  constructor(
    private readonly profiles: ProfileStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async getProfile(userId: string): Promise<ProfileView> {
    const profile = await this.profiles.get(userId);
    if (!profile) throw new NotFoundError('Profile not found');
    return toProfileView(profile);
  }

  /** Validates and saves the editable fields, returning the profile as stored. */
  async updateProfile(userId: string, input: unknown): Promise<ProfileView> {
    const changes = validate(updateProfileSchema, input);
    const saved = await this.profiles.update(userId, changes, this.now().toISOString());
    return toProfileView(saved);
  }
}
