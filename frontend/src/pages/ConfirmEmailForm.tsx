import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '../auth/AuthContext';
import { CognitoError } from '../auth/cognito';
import { cognitoMessage } from '../auth/messages';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { RequiredNote } from '../components/RequiredNote';
import { SubmitButton } from '../components/SubmitButton';
import { TextField } from '../components/TextField';
import { confirmSchema, type ConfirmValues } from '../validation';

/** Step 2 of registration: enter the code Cognito emailed. */
export function ConfirmEmailForm({ email, destination }: { email: string; destination?: string }) {
  const { cognito } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ConfirmValues>({
    resolver: zodResolver(confirmSchema),
    mode: 'onChange',
    defaultValues: { code: '' },
  });

  async function onSubmit({ code }: ConfirmValues) {
    setFormError(null);
    setInfo(null);
    try {
      await cognito.confirmSignUp(email, code);
      navigate('/login', {
        replace: true,
        state: { email, notice: 'Email confirmed. You can now log in.' },
      });
    } catch (err) {
      if (err instanceof CognitoError && err.code === 'CodeMismatchException') {
        setError(
          'code',
          { message: 'That code is not correct. Check the email and try again.' },
          { shouldFocus: true },
        );
      } else if (err instanceof CognitoError && err.code === 'ExpiredCodeException') {
        setError(
          'code',
          { message: 'That code has expired. Send a new one below.' },
          { shouldFocus: true },
        );
      } else if (err instanceof CognitoError && err.code === 'NotAuthorizedException') {
        // Cognito says the user is already confirmed.
        navigate('/login', {
          replace: true,
          state: { email, notice: 'Your email is already confirmed. Please log in.' },
        });
      } else {
        setFormError(cognitoMessage(err, 'Could not confirm your email. Please try again.'));
      }
    }
  }

  async function resend() {
    setFormError(null);
    setInfo(null);
    setResending(true);
    try {
      await cognito.resendConfirmationCode(email);
      setInfo('A new code is on its way. Check your inbox.');
    } catch (err) {
      setFormError(cognitoMessage(err, 'Could not send a new code. Please try again.'));
    } finally {
      setResending(false);
    }
  }

  return (
    <PageCard
      title="Confirm your email"
      description={
        <>
          We sent a 6-digit code to{' '}
          <strong className="text-foreground">{destination ?? email}</strong>. Enter it below to
          activate your account.
        </>
      }
    >
      <FormAlert kind="error">{formError}</FormAlert>
      <FormAlert kind="success">{info}</FormAlert>
      <RequiredNote />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        <TextField
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          error={errors.code?.message}
          {...register('code')}
        />
        <div className="flex flex-wrap gap-3">
          <SubmitButton busy={isSubmitting} busyLabel="Confirming…">
            Confirm email
          </SubmitButton>
          <Button type="button" variant="outline" onClick={resend} disabled={resending}>
            {resending ? 'Sending…' : 'Send a new code'}
          </Button>
        </div>
      </form>
    </PageCard>
  );
}
