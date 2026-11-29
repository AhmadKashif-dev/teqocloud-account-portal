import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { CognitoError } from '../auth/cognito';
import { cognitoMessage } from '../auth/messages';
import { FormAlert } from '../components/FormAlert';
import { PageCard } from '../components/PageCard';
import { RequiredNote } from '../components/RequiredNote';
import { SubmitButton } from '../components/SubmitButton';
import { PasswordField } from '../components/PasswordField';
import { TextField } from '../components/TextField';
import { TextLink } from '../components/TextLink';
import { usePageTitle } from '../components/usePageTitle';
import { loginSchema, type LoginValues } from '../validation';

interface LoginState {
  from?: string;
  email?: string;
  notice?: string;
}

export function LoginPage() {
  usePageTitle('Log in');
  const { login, signOutReason } = useAuth();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as LoginState;
  const [formError, setFormError] = useState<ReactNode>(null);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onChange',
    defaultValues: { email: state.email ?? '', password: '' },
  });

  const notice =
    state.notice ??
    (signOutReason === 'expired'
      ? 'Your session has expired. Please log in again.'
      : signOutReason === 'logout'
        ? 'You have been logged out.'
        : null);

  async function onSubmit({ email, password }: LoginValues) {
    setFormError(null);
    try {
      await login(email, password);
      navigate(state.from ?? '/profile', { replace: true });
    } catch (err) {
      if (err instanceof CognitoError && err.code === 'NotAuthorizedException') {
        setFormError('Incorrect email or password.');
      } else if (err instanceof CognitoError && err.code === 'UserNotConfirmedException') {
        setFormError(
          <>
            Please confirm your email before logging in.{' '}
            <TextLink to={`/register?confirm=${encodeURIComponent(getValues('email'))}`}>
              Enter your code
            </TextLink>
          </>,
        );
      } else if (err instanceof CognitoError && err.code === 'PasswordResetRequiredException') {
        setFormError('A password reset is required for this account. Please contact support.');
      } else {
        setFormError(cognitoMessage(err, 'Could not log in. Please try again.'));
      }
    }
  }

  return (
    <PageCard
      title="Log in"
      description="Welcome back. Log in with your email and password."
      footer={
        <span>
          New here? <TextLink to="/register">Create an account</TextLink>
        </span>
      }
    >
      <FormAlert kind="info">{notice}</FormAlert>
      <FormAlert kind="error">{formError}</FormAlert>
      <RequiredNote />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5">
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          required
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          required
          error={errors.password?.message}
          {...register('password')}
        />
        <SubmitButton busy={isSubmitting} busyLabel="Logging in…">
          Log in
        </SubmitButton>
      </form>
    </PageCard>
  );
}
