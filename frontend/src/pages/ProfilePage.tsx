import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { ApiError, type Profile } from '../api/client';
import { useApi } from '../api/useApi';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { PhoneField } from '../components/PhoneField';
import { RequiredNote } from '../components/RequiredNote';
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
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    mode: 'onChange',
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
      <PageCard title="Your profile">
        <p role="status" className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading your profile…
        </p>
      </PageCard>
    );
  }

  if (load.status === 'error') {
    return (
      <PageCard title="Your profile">
        <FormAlert kind="error">{load.message}</FormAlert>
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            setLoad({ status: 'loading' });
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </PageCard>
    );
  }

  return (
    <PageCard title="Your profile" description="View and update your personal details.">
      <FormAlert kind="success">{success}</FormAlert>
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
          value={load.profile.email}
          readOnly
          hint="Your email can't be changed."
        />
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <PhoneField
              label="Phone number"
              hint="Optional. Clear it to remove your number."
              error={errors.phone?.message}
              {...field}
            />
          )}
        />
        <div className="flex flex-wrap gap-3">
          <SubmitButton busy={isSubmitting} busyLabel="Saving…">
            Save changes
          </SubmitButton>
          <Button
            type="button"
            variant="outline"
            disabled={!isDirty || isSubmitting}
            onClick={() => reset(toValues(load.profile))}
          >
            Discard changes
          </Button>
        </div>
      </form>
    </PageCard>
  );
}
