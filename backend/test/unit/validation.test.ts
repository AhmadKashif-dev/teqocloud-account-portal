import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/lib/errors.js';
import { registerSchema, updateProfileSchema, validate } from '../../src/lib/validation.js';
import { VALID_REGISTRATION } from '../support/fakes.js';

function fieldErrorsOf(fn: () => unknown): Record<string, string> {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(ValidationError);
    return (err as ValidationError).fieldErrors ?? {};
  }
  throw new Error('expected a ValidationError');
}

describe('registerSchema', () => {
  it('normalises email to trimmed lower case', () => {
    const data = validate(registerSchema, { ...VALID_REGISTRATION, email: '  Ada@Example.COM ' });
    expect(data.email).toBe('ada@example.com');
  });

  it('treats an empty phone as no phone', () => {
    expect(validate(registerSchema, { ...VALID_REGISTRATION, phone: '' }).phone).toBeUndefined();
    expect(validate(registerSchema, { ...VALID_REGISTRATION, phone: null }).phone).toBeUndefined();
    const { phone: _phone, ...withoutPhone } = VALID_REGISTRATION;
    expect(validate(registerSchema, withoutPhone).phone).toBeUndefined();
  });

  it.each([
    ['short1!A', undefined],
    ['short', 'Password must be at least 8 characters'],
    ['alllowercase1!', 'Password must contain an uppercase letter'],
    ['ALLUPPERCASE1!', 'Password must contain a lowercase letter'],
    ['NoDigitsHere!', 'Password must contain a number'],
    ['NoSymbols123', 'Password must contain a symbol'],
  ])('checks password %s against the policy', (password, expected) => {
    if (expected === undefined) {
      expect(() => validate(registerSchema, { ...VALID_REGISTRATION, password })).not.toThrow();
    } else {
      expect(
        fieldErrorsOf(() => validate(registerSchema, { ...VALID_REGISTRATION, password })).password,
      ).toBe(expected);
    }
  });

  it('reports every invalid field at once', () => {
    const errors = fieldErrorsOf(() =>
      validate(registerSchema, {
        email: 'not-an-email',
        password: 'x',
        firstName: ' ',
        phone: '123',
      }),
    );
    expect(Object.keys(errors).sort()).toEqual([
      'email',
      'firstName',
      'lastName',
      'password',
      'phone',
    ]);
    expect(errors.email).toBe('Enter a valid email address');
    expect(errors.lastName).toBe('Last name is required');
  });

  it('rejects unknown fields', () => {
    const errors = fieldErrorsOf(() =>
      validate(registerSchema, { ...VALID_REGISTRATION, isAdmin: true }),
    );
    expect(errors.isAdmin).toBe('This field is not allowed');
  });
});

describe('updateProfileSchema', () => {
  it('accepts names and phone', () => {
    expect(
      validate(updateProfileSchema, {
        firstName: ' Grace ',
        lastName: 'Hopper',
        phone: '+15551234567',
      }),
    ).toEqual({ firstName: 'Grace', lastName: 'Hopper', phone: '+15551234567' });
  });

  it('rejects attempts to set userId or email', () => {
    const errors = fieldErrorsOf(() =>
      validate(updateProfileSchema, {
        firstName: 'A',
        lastName: 'B',
        userId: 'someone-else',
        email: 'new@example.com',
      }),
    );
    expect(errors).toEqual({
      userId: 'This field is not allowed',
      email: 'This field is not allowed',
    });
  });

  it('rejects a body that is not an object', () => {
    expect(fieldErrorsOf(() => validate(updateProfileSchema, 'hello'))._root).toBeDefined();
  });

  it('limits name length', () => {
    const errors = fieldErrorsOf(() =>
      validate(updateProfileSchema, { firstName: 'x'.repeat(51), lastName: 'B' }),
    );
    expect(errors.firstName).toBe('First name must be at most 50 characters');
  });
});
