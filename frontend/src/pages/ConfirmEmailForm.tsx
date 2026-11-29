import { zodResolver } from '@hookform/resolvers/zod';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { Clock } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import { useAuth } from '../auth/AuthContext';
import { CODE_LIFETIME_MS, codeSentAt, formatRemaining, recordCodeSent } from '../auth/codeExpiry';
import { CognitoError } from '../auth/cognito';
import { cognitoMessage } from '../auth/messages';
import { FieldShell, fieldIds } from '../components/FieldShell';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { RequiredNote } from '../components/RequiredNote';
import { SubmitButton } from '../components/SubmitButton';
import { confirmSchema, type ConfirmValues } from '../validation';

/** Ticks once a second while a countdown is running. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

/** Step 2 of registration: enter the 6-digit code Cognito emailed. */
export function ConfirmEmailForm({ email, destination }: { email: string; destination?: string }) {
  const { cognito } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [sentAt, setSentAt] = useState(() => codeSentAt(email));
  const now = useNow(sentAt !== null);
  // max(): `now` ticks once a second, so it can be slightly older than a just-sent code.
  const remaining = sentAt === null ? null : sentAt + CODE_LIFETIME_MS - Math.max(now, sentAt);
  const expired = remaining !== null && remaining <= 0;
  const ids = fieldIds(useId(), undefined, undefined);

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ConfirmValues>({
    resolver: zodResolver(confirmSchema),
    mode: 'onChange',
    defaultValues: { code: '' },
  });
  const codeIds = fieldIds(ids.inputId, undefined, errors.code?.message);

  async function onSubmit({ code }: ConfirmValues) {
    setFormError(null);
    setInfo(null);
    if (expired) return;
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
      setSentAt(recordCodeSent(email));
      reset({ code: '' });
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
      <FormAlert kind="error">
        {expired ? 'This code has expired. Send a new code to continue.' : formError}
      </FormAlert>
      <FormAlert kind="success">{info}</FormAlert>
      <RequiredNote />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        <FieldShell label="Verification code" required error={errors.code?.message} ids={codeIds}>
          <Controller
            control={control}
            name="code"
            render={({ field }) => (
              <InputOTP
                id={codeIds.inputId}
                maxLength={6}
                pattern={REGEXP_ONLY_DIGITS}
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={expired}
                aria-invalid={errors.code ? true : undefined}
                aria-describedby={codeIds.describedBy}
                aria-required
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
              >
                <InputOTPGroup>
                  <InputOTPSlot index={0} />
                  <InputOTPSlot index={1} />
                  <InputOTPSlot index={2} />
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup>
                  <InputOTPSlot index={3} />
                  <InputOTPSlot index={4} />
                  <InputOTPSlot index={5} />
                </InputOTPGroup>
              </InputOTP>
            )}
          />
        </FieldShell>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock aria-hidden="true" className="size-4" />
          {remaining === null ? (
            <span>
              Codes expire 5 minutes after they are sent. If yours is older, send a new one.
            </span>
          ) : expired ? (
            <span>Code expired.</span>
          ) : (
            <span>
              Code expires in{' '}
              <span
                role="timer"
                aria-live="off"
                className="font-medium text-foreground tabular-nums"
              >
                {formatRemaining(remaining)}
              </span>
            </span>
          )}
        </p>
        <div className="flex flex-wrap gap-3">
          {expired ? null : (
            <SubmitButton busy={isSubmitting} busyLabel="Confirming…">
              Confirm email
            </SubmitButton>
          )}
          <Button
            type="button"
            variant={expired ? 'default' : 'outline'}
            onClick={resend}
            disabled={resending}
          >
            {resending ? 'Sending…' : 'Send a new code'}
          </Button>
        </div>
      </form>
    </PageCard>
  );
}
