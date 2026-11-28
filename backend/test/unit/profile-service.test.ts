import { describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../src/lib/errors.js';
import type { Profile } from '../../src/lib/profile.js';
import type { ProfileStore } from '../../src/repositories/profile-repository.js';
import { ProfileService } from '../../src/services/profile-service.js';

const NOW = new Date('2026-11-28T12:00:00.000Z');
const stored: Profile = {
  userId: 'sub-1',
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

function storeWith(overrides: Partial<ProfileStore> = {}): ProfileStore {
  return {
    create: vi.fn(),
    get: vi.fn().mockResolvedValue(stored),
    update: vi.fn(async (_id, changes, updatedAt) => ({ ...stored, ...changes, updatedAt })),
    ...overrides,
  };
}

describe('ProfileService.getProfile', () => {
  it('returns the profile without the internal user id', async () => {
    const store = storeWith();
    const profile = await new ProfileService(store).getProfile('sub-1');

    expect(store.get).toHaveBeenCalledWith('sub-1');
    expect(profile).not.toHaveProperty('userId');
    expect(profile.email).toBe('ada@example.com');
  });

  it('throws not found when there is no profile', async () => {
    const service = new ProfileService(storeWith({ get: vi.fn().mockResolvedValue(undefined) }));
    await expect(service.getProfile('nobody')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('ProfileService.updateProfile', () => {
  it('saves the validated changes for the given user and returns the saved profile', async () => {
    const store = storeWith();
    const saved = await new ProfileService(store, () => NOW).updateProfile('sub-1', {
      firstName: ' Augusta ',
      lastName: 'King',
      phone: '+447700900123',
    });

    expect(store.update).toHaveBeenCalledWith(
      'sub-1',
      { firstName: 'Augusta', lastName: 'King', phone: '+447700900123' },
      NOW.toISOString(),
    );
    expect(saved).toMatchObject({
      firstName: 'Augusta',
      lastName: 'King',
      email: 'ada@example.com',
    });
  });

  it('cannot be pointed at another user through the body', async () => {
    const store = storeWith();
    await expect(
      new ProfileService(store).updateProfile('sub-1', {
        firstName: 'Mallory',
        lastName: 'Evil',
        userId: 'sub-2',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(store.update).not.toHaveBeenCalled();
  });

  it('rejects invalid input without writing', async () => {
    const store = storeWith();
    await expect(
      new ProfileService(store).updateProfile('sub-1', {
        firstName: '',
        lastName: 'B',
        phone: '0401',
      }),
    ).rejects.toMatchObject({
      fieldErrors: { firstName: 'First name is required', phone: expect.any(String) },
    });
    expect(store.update).not.toHaveBeenCalled();
  });
});
