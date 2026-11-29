import { screen, waitFor } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { loadSession } from '../auth/session';
import { API_URL, PROFILE, authResult } from '../test/fixtures';
import { apiError, cognito, cognitoError, cognitoOk } from '../test/msw/handlers';
import { server } from '../test/msw/server';
import { renderApp, signIn } from '../test/render';

describe('Profile page', () => {
  it('shows a loading state, then the profile with a read-only email', async () => {
    const tokens = signIn();
    let authorization: string | null = null;
    server.use(
      http.get(`${API_URL}/profile`, async ({ request }) => {
        authorization = request.headers.get('authorization');
        await delay(30);
        return HttpResponse.json(PROFILE);
      }),
    );
    await renderApp('/profile');

    expect(screen.getByRole('status')).toHaveTextContent('Loading your profile');
    expect(await screen.findByLabelText(/^First name/)).toHaveValue('Ada');
    expect(screen.getByLabelText(/^Last name/)).toHaveValue('Lovelace');
    expect(screen.getByLabelText(/^Phone number/)).toHaveValue('+358 40 1234567');
    const email = screen.getByLabelText(/^Email/);
    expect(email).toHaveValue('ada@example.com');
    expect(email).toHaveAttribute('readonly');
    expect(authorization).toBe(`Bearer ${tokens.AccessToken}`);
  });

  it('saves changes and shows the saved profile', async () => {
    signIn();
    let sent: unknown;
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      http.put(`${API_URL}/profile`, async ({ request }) => {
        sent = await request.json();
        await delay(30);
        return HttpResponse.json({
          ...PROFILE,
          firstName: 'Augusta',
          phone: undefined,
          updatedAt: 'later',
        });
      }),
    );
    const { user } = await renderApp('/profile');

    const firstName = await screen.findByLabelText(/^First name/);
    await user.clear(firstName);
    await user.type(firstName, 'Augusta');
    await user.clear(screen.getByLabelText(/^Phone number/));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(await screen.findByRole('status')).toHaveTextContent('Your profile has been saved.');
    expect(sent).toEqual({ firstName: 'Augusta', lastName: 'Lovelace', phone: null });
    expect(screen.getByLabelText(/^First name/)).toHaveValue('Augusta');
    expect(screen.getByLabelText(/^Phone number/)).toHaveValue('');
  });

  it('validates input before saving', async () => {
    signIn();
    let puts = 0;
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      http.put(`${API_URL}/profile`, () => (puts++, HttpResponse.json(PROFILE))),
    );
    const { user } = await renderApp('/profile');

    await user.clear(await screen.findByLabelText(/^Last name/));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Last name is required')).toBeInTheDocument();
    expect(puts).toBe(0);
  });

  it('shows field errors returned by the API', async () => {
    signIn();
    server.use(
      http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)),
      http.put(`${API_URL}/profile`, () =>
        apiError(400, 'VALIDATION_ERROR', 'Some fields are invalid', {
          firstName: 'Server says no',
        }),
      ),
    );
    const { user } = await renderApp('/profile');

    await user.type(await screen.findByLabelText(/^First name/), 'x');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Server says no')).toBeInTheDocument();
  });

  it('discards unsaved edits', async () => {
    signIn();
    server.use(http.get(`${API_URL}/profile`, () => HttpResponse.json(PROFILE)));
    const { user } = await renderApp('/profile');

    const firstName = await screen.findByLabelText(/^First name/);
    const discard = screen.getByRole('button', { name: 'Discard changes' });
    expect(discard).toBeDisabled();
    await user.type(firstName, 'zzz');
    await user.click(discard);

    expect(firstName).toHaveValue('Ada');
  });

  it('offers a retry when loading fails', async () => {
    signIn();
    let calls = 0;
    server.use(
      http.get(`${API_URL}/profile`, () =>
        ++calls === 1
          ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.')
          : HttpResponse.json(PROFILE),
      ),
    );
    const { user } = await renderApp('/profile');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByLabelText(/^First name/)).toHaveValue('Ada');
  });

  it('sends the user to log in when the API rejects the token as expired', async () => {
    signIn();
    server.use(
      http.get(`${API_URL}/profile`, () =>
        HttpResponse.json({ message: 'Unauthorized' }, { status: 401 }),
      ),
    );
    await renderApp('/profile');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your session has expired. Please log in again.',
    );
    expect(loadSession()).toBeNull();
  });

  it('refreshes an expired access token before calling the API', async () => {
    signIn({ ttlSeconds: -10 });
    const fresh = authResult('ada@example.com', 3600, 'fresh');
    let authorization: string | null = null;
    server.use(
      cognito({
        InitiateAuth: (body) =>
          body.AuthFlow === 'REFRESH_TOKEN_AUTH' &&
          body.AuthParameters.REFRESH_TOKEN === 'refresh-token'
            ? cognitoOk({ AuthenticationResult: { ...fresh, RefreshToken: undefined } })
            : cognitoError('NotAuthorizedException'),
      }),
      http.get(`${API_URL}/profile`, ({ request }) => {
        authorization = request.headers.get('authorization');
        return HttpResponse.json(PROFILE);
      }),
    );
    await renderApp('/profile');

    expect(await screen.findByLabelText(/^First name/)).toHaveValue('Ada');
    expect(authorization).toBe(`Bearer ${fresh.AccessToken}`);
    expect(loadSession()?.refreshToken).toBe('refresh-token');
  });

  it('logs the user out when the token has expired and cannot be refreshed', async () => {
    signIn({ ttlSeconds: -10 });
    server.use(
      cognito({
        InitiateAuth: () => cognitoError('NotAuthorizedException', 'Refresh Token has expired'),
      }),
    );
    await renderApp('/profile');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Your session has expired'),
    );
  });
});
