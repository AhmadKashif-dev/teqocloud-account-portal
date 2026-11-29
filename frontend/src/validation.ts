import { isValidPhoneNumber } from 'react-phone-number-input';
import { z } from 'zod';
import './zod-setup';

/**
 * Form schemas. Forms validate on every change (React Hook Form `mode: 'onChange'`), so
 * these rules give live feedback. The password rules match the Cognito policy and the
 * backend, so problems are caught before anything is sent.
 */

/** The password policy as data: drives both the Zod schema and the live checklist. */
export const PASSWORD_RULES = [
  {
    id: 'length',
    label: 'At least 8 characters',
    message: 'Password must be at least 8 characters',
    test: (v: string) => v.length >= 8,
  },
  {
    id: 'lower',
    label: 'A lowercase letter',
    message: 'Password must contain a lowercase letter',
    test: (v: string) => /[a-z]/.test(v),
  },
  {
    id: 'upper',
    label: 'An uppercase letter',
    message: 'Password must contain an uppercase letter',
    test: (v: string) => /[A-Z]/.test(v),
  },
  {
    id: 'number',
    label: 'A number',
    message: 'Password must contain a number',
    test: (v: string) => /\d/.test(v),
  },
  {
    id: 'symbol',
    label: 'A symbol',
    message: 'Password must contain a symbol',
    test: (v: string) => /[^A-Za-z0-9]/.test(v),
  },
] as const;

export const passwordRules = PASSWORD_RULES.reduce<z.ZodType<string, string>>(
  (schema, rule) => schema.refine(rule.test, rule.message),
  z.string().min(1, 'Password is required'),
);

const email = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .pipe(z.email('Enter a valid email address'));
const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(50, `${label} must be at most 50 characters`);

/** Optional E.164 phone number, checked against the selected country's numbering plan. */
const optionalPhone = z.string().refine((v) => v === '' || isValidPhoneNumber(v), {
  message: 'Enter a valid phone number for the selected country',
});

export const registerSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  email,
  password: passwordRules,
  phone: optionalPhone,
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const confirmSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Enter the code from the email')
    .regex(/^\d{6}$/, 'The code is 6 digits'),
});
export type ConfirmValues = z.infer<typeof confirmSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  firstName: name('First name'),
  lastName: name('Last name'),
  phone: optionalPhone,
});
export type ProfileValues = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordRules,
    confirmPassword: z.string().min(1, 'Please repeat the new password'),
  })
  .refine((v) => v.newPassword === '' || v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  })
  .refine((v) => v.confirmPassword === '' || v.confirmPassword === v.newPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
