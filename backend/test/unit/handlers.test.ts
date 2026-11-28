import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGetProfileHandler } from '../../src/handlers/get-profile.js';
import { createRegisterHandler } from '../../src/handlers/register.js';
import { createUpdateProfileHandler } from '../../src/handlers/update-profile.js';
import { ConflictError, NotFoundError } from '../../src/lib/errors.js';
import type { ProfileService } from '../../src/services/profile-service.js';
import type { RegistrationService } from '../../src/services/registration-service.js';
import { authorizedEvent, httpEvent, parseResponse } from '../support/events.js';
import { VALID_REGISTRATION } from '../support/fakes.js';

const view = {
  email: 'ada@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  createdAt: 'T1',
  updatedAt: 'T1',
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('POST /register handler', () => {
  const registration = { register: vi.fn() };
  const handler = createRegisterHandler(() => registration as unknown as RegistrationService);

  it('returns 201 and asks for email confirmation', async () => {
    registration.register.mockResolvedValue({ profile: view, codeDeliveryDestination: 'a***' });

    const res = parseResponse(
      await handler(httpEvent({ method: 'POST', path: '/register', body: VALID_REGISTRATION })),
    );

    expect(res).toEqual({
      status: 201,
      body: {
        email: 'ada@example.com',
        confirmationRequired: true,
        codeDeliveryDestination: 'a***',
      },
    });
    expect(registration.register).toHaveBeenCalledWith(VALID_REGISTRATION);
  });

  it('returns 409 with a field error for a duplicate email', async () => {
    registration.register.mockRejectedValue(
      new ConflictError('An account with this email already exists', { email: 'taken' }),
    );

    const res = parseResponse(
      await handler(httpEvent({ method: 'POST', path: '/register', body: VALID_REGISTRATION })),
    );

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'CONFLICT',
      message: 'An account with this email already exists',
      fieldErrors: { email: 'taken' },
    });
  });

  it('returns 400 for a missing or malformed body', async () => {
    expect(
      parseResponse(await handler(httpEvent({ method: 'POST', path: '/register' }))).status,
    ).toBe(400);
    expect(
      parseResponse(
        await handler(httpEvent({ method: 'POST', path: '/register', rawBody: '{oops' })),
      ).body.error.message,
    ).toBe('Request body must be valid JSON');
  });

  it('decodes base64 bodies', async () => {
    registration.register.mockResolvedValue({ profile: view });
    const event = httpEvent({
      method: 'POST',
      path: '/register',
      rawBody: Buffer.from(JSON.stringify(VALID_REGISTRATION)).toString('base64'),
    });
    event.isBase64Encoded = true;

    expect(parseResponse(await handler(event)).status).toBe(201);
    expect(registration.register).toHaveBeenCalledWith(VALID_REGISTRATION);
  });

  it('hides unexpected errors behind a generic 500', async () => {
    registration.register.mockRejectedValue(new Error('secret internal detail'));

    const res = parseResponse(
      await handler(httpEvent({ method: 'POST', path: '/register', body: VALID_REGISTRATION })),
    );

    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    expect(console.error).toHaveBeenCalled();
  });
});

describe('GET /profile handler', () => {
  const profiles = { getProfile: vi.fn(), updateProfile: vi.fn() };
  const handler = createGetProfileHandler(() => profiles as unknown as ProfileService);

  it('returns the profile of the user in the token', async () => {
    profiles.getProfile.mockResolvedValue(view);

    const res = parseResponse(
      await handler(authorizedEvent({ method: 'GET', path: '/profile', sub: 'sub-1' })),
    );

    expect(res).toEqual({ status: 200, body: view });
    expect(profiles.getProfile).toHaveBeenCalledWith('sub-1');
  });

  it('returns 401 when there are no verified claims', async () => {
    const res = parseResponse(await handler(authorizedEvent({ method: 'GET', path: '/profile' })));

    expect(res.status).toBe(401);
    expect(profiles.getProfile).not.toHaveBeenCalled();
  });

  it('returns 404 when the profile does not exist', async () => {
    profiles.getProfile.mockRejectedValue(new NotFoundError('Profile not found'));
    const res = parseResponse(
      await handler(authorizedEvent({ method: 'GET', path: '/profile', sub: 'x' })),
    );
    expect(res.status).toBe(404);
  });
});

describe('PUT /profile handler', () => {
  const profiles = { getProfile: vi.fn(), updateProfile: vi.fn() };
  const handler = createUpdateProfileHandler(() => profiles as unknown as ProfileService);

  it('updates the profile of the user in the token, not one named in the request', async () => {
    profiles.updateProfile.mockResolvedValue(view);
    const body = { firstName: 'Ada', lastName: 'Lovelace' };

    const event = authorizedEvent({ method: 'PUT', path: '/profile', sub: 'sub-1', body });
    event.pathParameters = { userId: 'sub-2' };
    event.queryStringParameters = { userId: 'sub-2' };
    const res = parseResponse(await handler(event));

    expect(res).toEqual({ status: 200, body: view });
    expect(profiles.updateProfile).toHaveBeenCalledWith('sub-1', body);
  });

  it('returns 401 when there are no verified claims', async () => {
    const res = parseResponse(
      await handler(authorizedEvent({ method: 'PUT', path: '/profile', body: { firstName: 'A' } })),
    );
    expect(res.status).toBe(401);
    expect(profiles.updateProfile).not.toHaveBeenCalled();
  });
});
