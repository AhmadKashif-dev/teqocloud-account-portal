import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SessionExpiredError, useAuth } from '../auth/AuthContext';
import { CognitoError } from '../auth/cognito';
import { cognitoMessage } from '../auth/messages';
import { FormAlert } from '../components/FormAlert';
import { SubmitButton } from '../components/SubmitButton';
import { TextField } from '../components/TextField';
import { usePageTitle } from '../components/usePageTitle';
import { PASSWORD_HINT, changePasswordSchema, type ChangePasswordValues } from '../validation';

export function ChangePasswordPage() {
  usePageTitle('Change password');
  const { cognito, getAccessToken, expireSession } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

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
    <>
      <h1>Change password</h1>
      <FormAlert kind="success">{success}</FormAlert>
      <FormAlert kind="error">{formError}</FormAlert>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          hint={PASSWORD_HINT}
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <TextField
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <div className="actions">
          <SubmitButton busy={isSubmitting} busyLabel="Changing password…">
            Change password
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
