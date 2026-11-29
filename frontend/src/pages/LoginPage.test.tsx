import { screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { loadSession } from '../auth/session';
import { API_URL, PROFILE, STRONG_PASSWORD, authResult } from '../test/fixtures';
import { cognito, cognitoError, cognitoOk } from '../test/msw/handlers';
import { server } from '../test/msw/server';
import { renderApp } from '../test/render';

async function logIn(
  user: Awaited<ReturnType<typeof renderApp>>['user'],
  password = STRONG_PASSWORD,
) {
  await user.type(screen.getByLabelText(/^Email/), 'ada@example.com');
  await user.type(screen.getByLabelText(/^Password\*?$/), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('Login page', () => {
  it('logs in with Cognito and opens the profile', async () => {
    let authRequest: Record<string, any> | undefined;
    server.use(
      cognito({
        InitiateAuth: (body) => (
          (authRequest = body),
          cognitoOk({ AuthenticationResult: authResult() })
        ),
      }),
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
    );
    const { user } = await renderApp('/login');

    await logIn(user);

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
    expect(authRequest).toEqual({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: 'test-client-id',
      AuthParameters: { USERNAME: 'ada@example.com', PASSWORD: STRONG_PASSWORD },
    });
    expect(loadSession()?.email).toBe('ada@example.com');
  });

  it('rejects a wrong password without saying which field was wrong', async () => {
    server.use(
      cognito({
        InitiateAuth: () =>
          cognitoError('NotAuthorizedException', 'Incorrect username or password.'),
      }),
    );
    const { user } = await renderApp('/login');

    await logIn(user, 'Wrong!Passw0rd');

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
    expect(loadSession()).toBeNull();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  it('sends an unconfirmed user to the confirmation step', async () => {
    server.use(
      cognito({
        InitiateAuth: () => cognitoError('UserNotConfirmedException', 'User is not confirmed.'),
      }),
    );
    const { user } = await renderApp('/login');

    await logIn(user);
    await user.click(await screen.findByRole('link', { name: 'Enter your code' }));

    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });

  it('explains when an account needs a password reset', async () => {
    server.use(cognito({ InitiateAuth: () => cognitoError('PasswordResetRequiredException') }));
    const { user } = await renderApp('/login');

    await logIn(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('password reset is required');
  });

  it('reports a network failure', async () => {
    server.use(
      http.post('https://cognito-idp.eu-west-1.amazonaws.com/', () => HttpResponse.error()),
    );
    const { user } = await renderApp('/login');

    await logIn(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not reach the sign-in service',
    );
  });

  it('requires both fields', async () => {
    const { user } = await renderApp('/login');

    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });
});
