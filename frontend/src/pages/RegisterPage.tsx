import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch, type Path } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { ApiError } from '../api/client';
import { useApi } from '../api/useApi';
import { recordCodeSent } from '../auth/codeExpiry';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { PasswordRequirements } from '../components/PasswordRequirements';
import { PhoneField } from '../components/PhoneField';
import { RequiredNote } from '../components/RequiredNote';
import { SubmitButton } from '../components/SubmitButton';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';
import { TextLink } from '../components/TextLink';
import { usePageTitle } from '../components/usePageTitle';
import { registerSchema, type RegisterValues } from '../validation';
import { ConfirmEmailForm } from './ConfirmEmailForm';

const FIELDS: Array<Path<RegisterValues>> = ['firstName', 'lastName', 'email', 'password', 'phone'];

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
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onChange',
    defaultValues: { firstName: '', lastName: '', email: '', password: '', phone: '' },
  });
  // Re-renders only when this field changes, to update the live checklist.
  const password = useWatch({ control, name: 'password' });
  usePageTitle(pending ? 'Confirm your email' : 'Create an account');

  async function onSubmit(values: RegisterValues) {
    setFormError(null);
    try {
      const result = await api.register({ ...values, phone: values.phone || undefined });
      recordCodeSent(result.email);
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
    <PageCard
      title="Create an account"
      description="Register to manage your profile."
      footer={
        <span>
          Already have an account? <TextLink to="/login">Log in</TextLink>
        </span>
      }
    >
      <FormAlert kind="error">{formError}</FormAlert>
      <RequiredNote />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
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
        </div>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          required
          hint={<PasswordRequirements password={password} />}
          error={errors.password?.message}
          {...register('password')}
        />
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <PhoneField
              label="Phone number"
              hint="Optional. Pick your country, then type the number."
              error={errors.phone?.message}
              {...field}
            />
          )}
        />
        <SubmitButton busy={isSubmitting} busyLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </PageCard>
  );
}
