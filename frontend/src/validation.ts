import { z } from 'zod';

/**
 * Form schemas. The password rules match the Cognito policy (and the backend), so users
 * see every problem before anything is sent.
 */

export const passwordRules = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/\d/, 'Password must contain a number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a symbol');

export const PASSWORD_HINT =
  'At least 8 characters, with upper and lower case letters, a number and a symbol.';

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
const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\+[1-9]\d{6,14}$/.test(v), {
    message: 'Use international format, e.g. +358401234567',
  });

export const registerSchema = z.object({
  email,
  password: passwordRules,
  firstName: name('First name'),
  lastName: name('Last name'),
  phone: optionalPhone,
});
export type RegisterValues = z.infer<typeof registerSchema>;

export const confirmSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from the email'),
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
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  })
  .refine((v) => v.confirmPassword === v.newPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
