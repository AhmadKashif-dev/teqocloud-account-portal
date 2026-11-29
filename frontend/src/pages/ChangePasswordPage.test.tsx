import { screen } from '@testing-library/react';
import { delay } from 'msw';
import { describe, expect, it } from 'vitest';
import { STRONG_PASSWORD } from '../test/fixtures';
import { cognito, cognitoError, cognitoOk } from '../test/msw/handlers';
import { server } from '../test/msw/server';
import { renderApp, signIn } from '../test/render';

const NEW_PASSWORD = 'N3w!Passw0rd';

async function submit(
  user: Awaited<ReturnType<typeof renderApp>>['user'],
  {
    current = STRONG_PASSWORD,
    next = NEW_PASSWORD,
    repeat,
  }: { current?: string; next?: string; repeat?: string } = {},
) {
  repeat ??= next;
  await user.type(screen.getByLabelText(/^Current password/), current);
  await user.type(screen.getByLabelText(/^New password/), next);
  await user.type(screen.getByLabelText(/^Repeat new password/), repeat);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('Change password page', () => {
  it('changes the password through Cognito with the user’s access token', async () => {
    const tokens = signIn();
    let request: Record<string, any> | undefined;
    server.use(
      cognito({
        ChangePassword: async (body) => {
          request = body;
          await delay(30);
          return cognitoOk({});
        },
      }),
    );
    const { user } = await renderApp('/change-password');

    await submit(user);

    expect(screen.getByRole('button', { name: 'Changing password…' })).toBeDisabled();
    expect(await screen.findByRole('status')).toHaveTextContent('Your password has been changed.');
    expect(request).toEqual({
      AccessToken: tokens.AccessToken,
      PreviousPassword: STRONG_PASSWORD,
      ProposedPassword: NEW_PASSWORD,
    });
    expect(screen.getByLabelText(/^Current password/)).toHaveValue('');
  });

  it('has a show/hide button on each of the three password fields', async () => {
    signIn();
    const { user } = await renderApp('/change-password');

    for (const label of ['current password', 'new password', 'repeat new password']) {
      const toggle = screen.getByRole('button', { name: `Show ${label}` });
      await user.click(toggle);
      expect(screen.getByRole('button', { name: `Hide ${label}` })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    for (const input of [/^Current password/, /^New password/, /^Repeat new password/]) {
      expect(screen.getByLabelText(input)).toHaveAttribute('type', 'text');
    }
  });

  it('requires the new password to differ from the current one', async () => {
    signIn();
    let calls = 0;
    server.use(cognito({ ChangePassword: () => (calls++, cognitoOk({})) }));
    const { user } = await renderApp('/change-password');

    await submit(user, { next: STRONG_PASSWORD });

    expect(
      await screen.findByText('New password must be different from the current one'),
    ).toBeInTheDocument();
    expect(calls).toBe(0);
  });

  it('enforces the password policy and a matching repeat', async () => {
    signIn();
    const { user } = await renderApp('/change-password');

    await submit(user, { next: 'weakpassword', repeat: 'different' });

    expect(
      await screen.findByText('Password must contain an uppercase letter'),
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('rejects a wrong current password with a clear message', async () => {
    signIn();
    server.use(
      cognito({
        ChangePassword: () =>
          cognitoError('NotAuthorizedException', 'Incorrect username or password.'),
      }),
    );
    const { user } = await renderApp('/change-password');

    await submit(user, { current: 'Wrong!Passw0rd' });

    const current = screen.getByLabelText(/^Current password/);
    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
    expect(current).toHaveAttribute('aria-invalid', 'true');
    expect(current).toHaveFocus();
  });

  it('reports a new password that Cognito rejects', async () => {
    signIn();
    server.use(cognito({ ChangePassword: () => cognitoError('InvalidPasswordException') }));
    const { user } = await renderApp('/change-password');

    await submit(user);

    expect(
      await screen.findByText('The new password does not meet the requirements.'),
    ).toBeInTheDocument();
  });

  it('reports throttling', async () => {
    signIn();
    server.use(cognito({ ChangePassword: () => cognitoError('LimitExceededException') }));
    const { user } = await renderApp('/change-password');

    await submit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });

  it('ends the session when Cognito rejects the access token', async () => {
    signIn();
    server.use(
      cognito({
        ChangePassword: () =>
          cognitoError('NotAuthorizedException', 'Access Token has been revoked'),
      }),
    );
    const { user } = await renderApp('/change-password');

    await submit(user);

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your session has expired');
  });
});
