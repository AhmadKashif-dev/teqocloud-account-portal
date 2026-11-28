import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Path } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import { useApi } from '../api/useApi';
import { FormAlert } from '../components/FormAlert';
import { SubmitButton } from '../components/SubmitButton';
import { TextField } from '../components/TextField';
import { usePageTitle } from '../components/usePageTitle';
import { PASSWORD_HINT, registerSchema, type RegisterValues } from '../validation';
import { ConfirmEmailForm } from './ConfirmEmailForm';

const FIELDS: Array<Path<RegisterValues>> = ['email', 'password', 'firstName', 'lastName', 'phone'];

export function RegisterPage() {
  const api = useApi();
  const [params] = useSearchParams();
  // /register?confirm=<email> jumps straight to the confirmation step (e.g. from login).
  const [pending, setPending] = useState<{ email: string; destination?: string } | null>(() => {
    const email = params.get('confirm');
    return email ? { email } : null;
  });
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', firstName: '', lastName: '', phone: '' },
  });
  usePageTitle(pending ? 'Confirm your email' : 'Create an account');

  async function onSubmit(values: RegisterValues) {
    setFormError(null);
    try {
      const result = await api.register({
        ...values,
        ...(values.phone ? {} : { phone: undefined }),
      });
      setPending({ email: result.email, destination: result.codeDeliveryDestination });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        let focused = false;
        for (const [field, message] of Object.entries(err.fieldErrors)) {
          if (FIELDS.includes(field as Path<RegisterValues>)) {
            setError(field as Path<RegisterValues>, { message }, { shouldFocus: !focused });
            focused = true;
          } else {
            setFormError(message);
          }
        }
      } else {
        setFormError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
      }
    }
  }

  if (pending) return <ConfirmEmailForm email={pending.email} destination={pending.destination} />;

  return (
    <>
      <h1>Create an account</h1>
      <FormAlert kind="error">{formError}</FormAlert>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          hint={PASSWORD_HINT}
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="First name"
          autoComplete="given-name"
          required
          error={errors.firstName?.message}
          {...register('firstName')}
        />
        <TextField
          label="Last name"
          autoComplete="family-name"
          required
          error={errors.lastName?.message}
          {...register('lastName')}
        />
        <TextField
          label="Phone number"
          type="tel"
          autoComplete="tel"
          hint="International format, e.g. +358401234567"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <div className="actions">
          <SubmitButton busy={isSubmitting} busyLabel="Creating account…">
            Create account
          </SubmitButton>
        </div>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </>
  );
}
