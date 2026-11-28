import { screen } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { loadSession } from './auth/session';
import { API_URL, PROFILE } from './test/fixtures';
import { cognito, cognitoError, cognitoOk } from './test/msw/handlers';
import { server } from './test/msw/server';
import { renderApp, signIn } from './test/render';

describe('routing and session', () => {
  it('sends signed-out visitors from protected pages to the login page', async () => {
    renderApp('/change-password');
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('returns users to the page they asked for after logging in', async () => {
    server.use(
      cognito({
        InitiateAuth: async () => {
          const { authResult } = await import('./test/fixtures');
          return cognitoOk({ AuthenticationResult: authResult() });
        },
      }),
    );
    const { user } = renderApp('/change-password');

    await user.type(await screen.findByLabelText(/^Email/), 'ada@example.com');
    await user.type(screen.getByLabelText(/^Password/), 'Str0ng!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Change password' })).toBeInTheDocument();
  });

  it('keeps signed-in users away from login and register', async () => {
    signIn();
    server.use(http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)));
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
  });

  it('logs out: revokes tokens, clears the session and shows a message', async () => {
    const tokens = signIn();
    let revoked: string | undefined;
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      cognito({ GlobalSignOut: (body) => ((revoked = body.AccessToken), cognitoOk({})) }),
    );
    const { user } = renderApp('/profile');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('You have been logged out.');
    expect(loadSession()).toBeNull();
    expect(sessionStorage.length).toBe(0);
    expect(revoked).toBe(tokens.AccessToken);
    expect(screen.queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument();
  });

  it('still logs out locally if revoking the tokens fails', async () => {
    signIn();
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      cognito({ GlobalSignOut: () => cognitoError('InternalErrorException', 'boom', 500) }),
    );
    const { user } = renderApp('/profile');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('shows a not-found page for unknown routes', async () => {
    renderApp('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('offers a skip link to the main content for keyboard users', async () => {
    const { user } = renderApp('/login');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
  });
});
