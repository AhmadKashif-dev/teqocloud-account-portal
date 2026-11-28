import { z } from 'zod';
import { ValidationError, type FieldErrors } from './errors.js';

/**
 * Input schemas. The password rules mirror the Cognito User Pool policy in the CDK stack,
 * so most bad input is rejected here with a clear field message before Cognito is called.
 */

export const PASSWORD_MIN_LENGTH = 8;

const name = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(50, `${label} must be at most 50 characters`);

/** E.164, e.g. +358401234567: the format Cognito and SMS providers expect. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/, 'Phone number must be in international format, e.g. +358401234567');

export const passwordSchema = z
  .string({ error: 'Password is required' })
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(256, 'Password must be at most 256 characters')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/\d/, 'Password must contain a number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a symbol');

export const registerSchema = z.strictObject({
  email: z
    .string({ error: 'Email is required' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Enter a valid email address')),
  password: passwordSchema,
  firstName: name('First name'),
  lastName: name('Last name'),
  // Optional: absent, null or "" all mean "no phone number".
  phone: z
    .union([phoneSchema, z.literal(''), z.null()])
    .optional()
    .transform((v) => v || undefined),
});
export type RegisterInput = z.output<typeof registerSchema>;

/**
 * Profile update. Strict: unknown keys such as `userId` or `email` are rejected, so the
 * body can never redirect the write to another user or change the read-only email.
 */
export const updateProfileSchema = z.strictObject({
  firstName: name('First name'),
  lastName: name('Last name'),
  // null or "" removes the phone number.
  phone: z
    .union([phoneSchema, z.literal(''), z.null()])
    .optional()
    .transform((v) => v || undefined),
});
export type UpdateProfileInput = z.output<typeof updateProfileSchema>;

/** Validates `input` against `schema`, throwing a ValidationError with per-field messages. */
export function validate<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fieldErrors: FieldErrors = {};
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fieldErrors[key] ??= 'This field is not allowed';
      continue;
    }
    const field = issue.path.length > 0 ? issue.path.join('.') : '_root';
    fieldErrors[field] ??= issue.message;
  }
  throw new ValidationError('Some fields are invalid', fieldErrors);
}
