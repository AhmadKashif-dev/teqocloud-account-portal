import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { SessionExpiredError, useAuth } from '../auth/AuthContext';
import { CognitoError } from '../auth/cognito';
import { cognitoMessage } from '../auth/messages';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { PasswordRequirements } from '../components/PasswordRequirements';
import { RequiredNote } from '../components/RequiredNote';
import { SubmitButton } from '../components/SubmitButton';
import { TextField } from '../components/TextField';
import { usePageTitle } from '../components/usePageTitle';
import { changePasswordSchema, type ChangePasswordValues } from '../validation';

export function ChangePasswordPage() {
  usePageTitle('Change password');
  const { cognito, getAccessToken, expireSession } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onChange',
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  // Re-renders only when this field changes, to update the live checklist.
  const password = useWatch({ control, name: 'newPassword' });
  async function onSubmit(values: ChangePasswordValues) {
    setFormError(null);
    setSuccess(null);
    try {
      const accessToken = await getAccessToken();
      await cognito.changePassword(accessToken, values.currentPassword, values.newPassword);
      reset();
      setSuccess('Your password has been changed.');
    } catch (err) {
      if (err instanceof SessionExpiredError) return; // RequireAuth sends the user to /login.
      if (
        err instanceof CognitoError &&
        err.code === 'NotAuthorizedException' &&
        /token/i.test(err.message)
      ) {
        expireSession();
      } else if (err instanceof CognitoError && err.code === 'NotAuthorizedException') {
        setError(
          'currentPassword',
          { message: 'Your current password is incorrect.' },
          { shouldFocus: true },
        );
      } else if (err instanceof CognitoError && err.code === 'InvalidPasswordException') {
        setError(
          'newPassword',
          { message: 'The new password does not meet the requirements.' },
          { shouldFocus: true },
        );
      } else {
        setFormError(cognitoMessage(err, 'Could not change your password. Please try again.'));
      }
    }
  }

  return (
    <PageCard title="Change password" description="Choose a new password for your account.">
      <FormAlert kind="success">{success}</FormAlert>
      <FormAlert kind="error">{formError}</FormAlert>
      <RequiredNote />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.currentPassword?.message}
          {...register('currentPassword', { deps: ['newPassword'] })}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          hint={<PasswordRequirements password={password} />}
          error={errors.newPassword?.message}
          {...register('newPassword', { deps: ['confirmPassword'] })}
        />
        <TextField
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <SubmitButton busy={isSubmitting} busyLabel="Changing password…">
          Change password
        </SubmitButton>
      </form>
    </PageCard>
  );
}
