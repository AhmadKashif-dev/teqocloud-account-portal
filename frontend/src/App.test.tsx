import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { loadSession } from './auth/session';
import { API_URL, PROFILE } from './test/fixtures';
import { cognito, cognitoError, cognitoOk } from './test/msw/handlers';
import { server } from './test/msw/server';
import { renderApp, signIn } from './test/render';

describe('routing and session', () => {
  it('sends signed-out visitors from protected pages to the login page', async () => {
    await renderApp('/change-password');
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
    const { user } = await renderApp('/change-password');

    await user.type(await screen.findByLabelText(/^Email/), 'ada@example.com');
    await user.type(screen.getByLabelText(/^Password\*?$/), 'Str0ng!Passw0rd');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Change password' })).toBeInTheDocument();
  });

  it('keeps signed-in users away from login and register', async () => {
    signIn();
    server.use(http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)));
    await renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
  });

  it('logs out: revokes tokens, clears the session and shows a message', async () => {
    const tokens = signIn();
    let revoked: string | undefined;
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      cognito({ GlobalSignOut: (body) => ((revoked = body.AccessToken), cognitoOk({})) }),
    );
    const { user } = await renderApp('/profile');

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
    const { user } = await renderApp('/profile');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(loadSession()).toBeNull();
  });

  it('shows a not-found page for unknown routes', async () => {
    await renderApp('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('shows "Account Portal" and Log in / Register as buttons when signed out', async () => {
    await renderApp('/login');

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(screen.getByRole('link', { name: 'Account Portal' })).toBeInTheDocument();
    expect(screen.queryByText(/TeqoCloud/)).not.toBeInTheDocument();
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Home', 'Log in', 'Register']);
    for (const name of ['Log in', 'Register']) {
      const link = within(nav).getByRole('link', { name });
      expect(link).toHaveAttribute('data-slot', 'button');
    }
    expect(within(nav).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches between light, dark and system themes and remembers the choice', async () => {
    const { user } = await renderApp('/login');
    const html = document.documentElement;

    await user.click(screen.getByRole('button', { name: /Change theme/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));
    expect(html).toHaveClass('dark');
    expect(localStorage.getItem('portal.theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Theme: dark. Change theme' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Light' }));
    expect(html).not.toHaveClass('dark');
    expect(localStorage.getItem('portal.theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Theme: light. Change theme' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'System' }));
    expect(localStorage.getItem('portal.theme')).toBeNull();
    expect(html).not.toHaveClass('dark'); // jsdom reports no OS dark-mode preference
  });

  it('opens the mobile menu drawer and closes it after navigating', async () => {
    const { user } = await renderApp('/');
    const burger = screen.getByRole('button', { name: 'Open menu' });
    expect(burger).toHaveAttribute('aria-expanded', 'false');

    await user.click(burger);

    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(burger).toHaveAttribute('aria-expanded', 'true');
    const mobileNav = within(drawer).getByRole('navigation', { name: 'Mobile' });
    expect(
      within(mobileNav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Home', 'Log in', 'Register']);

    await user.click(within(mobileNav).getByRole('link', { name: 'Register' }));

    expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
    // The drawer slides out, then closes.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(burger).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the drawer with its close button and offers log out when signed in', async () => {
    signIn();
    server.use(http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)));
    const { user } = await renderApp('/profile');

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(
      within(drawer)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Home', 'Profile', 'Change password']);
    expect(within(drawer).getByRole('button', { name: 'Log out' })).toBeInTheDocument();

    expect(within(drawer).getByRole('button', { name: 'Close menu' })).toHaveFocus();

    await user.click(within(drawer).getByRole('button', { name: 'Close menu' }));
    expect(drawer).toHaveAttribute('data-state', 'closing');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('starts in the saved theme', async () => {
    localStorage.setItem('portal.theme', 'dark');
    await renderApp('/login');
    expect(document.documentElement).toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Theme: dark. Change theme' })).toBeInTheDocument();
  });

  it('offers a skip link to the main content for keyboard users', async () => {
    const { user } = await renderApp('/login');
    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
  });
});
