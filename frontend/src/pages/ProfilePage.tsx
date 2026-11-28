import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, type Path } from 'react-hook-form';
import { ApiError, type Profile } from '../api/client';
import { useApi } from '../api/useApi';
import { FormAlert } from '../components/FormAlert';
import { SubmitButton } from '../components/SubmitButton';
import { TextField } from '../components/TextField';
import { usePageTitle } from '../components/usePageTitle';
import { profileSchema, type ProfileValues } from '../validation';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: Profile };

const FIELDS: Array<Path<ProfileValues>> = ['firstName', 'lastName', 'phone'];

function toValues(profile: Profile): ProfileValues {
  return { firstName: profile.firstName, lastName: profile.lastName, phone: profile.phone ?? '' };
}

export function ProfilePage() {
  usePageTitle('Your profile');
  const api = useApi();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { firstName: '', lastName: '', phone: '' },
  });

  useEffect(() => {
    let cancelled = false;
    api
      .getProfile()
      .then((profile) => {
        if (cancelled) return;
        reset(toValues(profile));
        setLoad({ status: 'ready', profile });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setLoad({
            status: 'error',
            message: err instanceof Error ? err.message : 'Could not load your profile.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [api, reset, attempt]);

  async function onSubmit(values: ProfileValues) {
    setFormError(null);
    setSuccess(null);
    try {
      const saved = await api.updateProfile({
        firstName: values.firstName,
        lastName: values.lastName,
        phone: values.phone === '' ? null : values.phone,
      });
      reset(toValues(saved));
      setLoad({ status: 'ready', profile: saved });
      setSuccess('Your profile has been saved.');
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        for (const [field, message] of Object.entries(err.fieldErrors)) {
          if (FIELDS.includes(field as Path<ProfileValues>))
            setError(field as Path<ProfileValues>, { message });
          else setFormError(message);
        }
      } else {
        setFormError(err instanceof Error ? err.message : 'Could not save your profile.');
      }
    }
  }

  if (load.status === 'loading') {
    return (
      <>
        <h1>Your profile</h1>
        <p role="status" className="loading">
          Loading your profile…
        </p>
      </>
    );
  }

  if (load.status === 'error') {
    return (
      <>
        <h1>Your profile</h1>
        <FormAlert kind="error">{load.message}</FormAlert>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setLoad({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </>
    );
  }

  return (
    <>
      <h1>Your profile</h1>
      <FormAlert kind="success">{success}</FormAlert>
      <FormAlert kind="error">{formError}</FormAlert>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Email"
          type="email"
          value={load.profile.email}
          readOnly
          required
          hint="Your email cannot be changed."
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
          hint="International format, e.g. +358401234567. Leave empty to remove."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <div className="actions">
          <SubmitButton busy={isSubmitting} busyLabel="Saving…">
            Save changes
          </SubmitButton>
          <button
            type="button"
            className="secondary"
            disabled={!isDirty || isSubmitting}
            onClick={() => reset(toValues(load.profile))}
          >
            Discard changes
          </button>
        </div>
      </form>
    </>
  );
}
