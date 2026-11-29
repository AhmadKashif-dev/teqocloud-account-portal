import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { saveSession, sessionFromTokens } from '../auth/session';
import { TEST_CONFIG, authResult } from './fixtures';

/**
 * Renders the whole app at `path`, as a user would see it, and waits until the (lazily
 * loaded) page has rendered its heading.
 */
export async function renderApp(path: string) {
  const user = userEvent.setup();
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <App config={TEST_CONFIG} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1 });
  return { user, ...utils };
}

/** Starts the test signed in, as if the user had logged in earlier in this tab. */
export function signIn(options: { ttlSeconds?: number; email?: string } = {}) {
  const tokens = authResult(options.email, options.ttlSeconds ?? 3600);
  saveSession(
    sessionFromTokens({
      accessToken: tokens.AccessToken,
      idToken: tokens.IdToken,
      refreshToken: tokens.RefreshToken,
      expiresIn: tokens.ExpiresIn,
    }),
  );
  return tokens;
}
