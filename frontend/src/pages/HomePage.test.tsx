import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ARTICLES } from '../content/home';
import { renderApp, signIn } from '../test/render';

describe('Home page', () => {
  it('is the landing page, introduces Kashif Ahmad and lists sample AI and tech content', async () => {
    await renderApp('/');

    expect(
      screen.getByRole('heading', { level: 1, name: "Hi, I'm Kashif Ahmad" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Skills' })).getByText('TypeScript'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /AI & technology/ })).toBeInTheDocument();
    expect(screen.getByText('Sample content')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(ARTICLES.map((a) => a.title)),
    );
    expect(document.title).toBe('Home · Account Portal');
  });

  it('invites visitors to register or log in', async () => {
    await renderApp('/');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: /Create an account/ })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(main).getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('links signed-in users to their profile', async () => {
    signIn();
    await renderApp('/');
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: /Go to your profile/ }),
    ).toHaveAttribute('href', '/profile');
  });
});
