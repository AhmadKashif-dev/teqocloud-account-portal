import { screen, waitFor } from '@testing-library/react';
import { HttpResponse, delay, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { API_URL, STRONG_PASSWORD } from '../test/fixtures';
import { apiError, cognito, cognitoError, cognitoOk } from '../test/msw/handlers';
import { server } from '../test/msw/server';
import { renderApp } from '../test/render';

async function fillForm(
  user: Awaited<ReturnType<typeof renderApp>>['user'],
  overrides: Record<string, string> = {},
) {
  const values = {
    Email: 'ada@example.com',
    Password: STRONG_PASSWORD,
    'First name': 'Ada',
    'Last name': 'Lovelace',
    'Phone number': '',
    ...overrides,
  };
  for (const [label, value] of Object.entries(values)) {
    if (value) await user.type(screen.getByLabelText(new RegExp(`^${label}\\*?$`)), value);
  }
}

describe('Register page', () => {
  it('shows field errors and sends nothing when the form is invalid', async () => {
    let requests = 0;
    server.use(http.post(`${API_URL}/register`, () => (requests++, HttpResponse.json({}))));
    const { user } = await renderApp('/register');

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Last name is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText(/^First name/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^First name/)).toHaveFocus();
    expect(requests).toBe(0);
  });

  it('validates each field live, while the user types', async () => {
    const { user } = await renderApp('/register');

    await user.type(screen.getByLabelText(/^Email/), 'ada@');
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Email/), 'example.com');
    await waitFor(() =>
      expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument(),
    );

    await user.type(screen.getByLabelText(/^Phone number/), '0401');
    expect(
      await screen.findByText('Enter a valid phone number for the selected country'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Phone number/), '234567');
    await waitFor(() =>
      expect(
        screen.queryByText('Enter a valid phone number for the selected country'),
      ).not.toBeInTheDocument(),
    );
  });

  it('ticks off the password requirements as the user types', async () => {
    const { user } = await renderApp('/register');
    const checklist = screen.getByRole('list', { name: 'Password requirements' });
    expect(checklist).toHaveTextContent('At least 8 characters (not met)');

    await user.type(screen.getByLabelText(/^Password\*?$/), 'abcDEF12');

    expect(checklist).toHaveTextContent('At least 8 characters (met)');
    expect(checklist).toHaveTextContent('An uppercase letter (met)');
    expect(checklist).toHaveTextContent('A symbol (not met)');
    expect(await screen.findByText('Password must contain a symbol')).toBeInTheDocument();
  });

  it('shows and hides the password with the eye button', async () => {
    const { user } = await renderApp('/register');
    const password = screen.getByLabelText(/^Password\*?$/);
    const toggle = screen.getByRole('button', { name: 'Show password' });

    await user.type(password, 'secret');
    expect(password).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('secret');
  });

  it('marks required fields with an asterisk and lists them in the right order', async () => {
    await renderApp('/register');

    const labels = [...document.querySelectorAll('form label')].map((label) => label.textContent);
    expect(labels).toEqual(['First name*', 'Last name*', 'Email*', 'Password*', 'Phone number']);
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText(/^Phone number/)).not.toHaveAttribute('aria-required');
  });

  it('lets the user pick a country code for the phone number', async () => {
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API_URL}/register`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          { email: 'ada@example.com', confirmationRequired: true },
          { status: 201 },
        );
      }),
    );
    const { user } = await renderApp('/register');

    await user.click(screen.getByRole('button', { name: /^Country code: Finland \+358/ }));
    await user.type(screen.getByPlaceholderText('Search country or code…'), 'Swed');
    await user.click(await screen.findByRole('option', { name: /Sweden/ }));
    expect(screen.getByRole('button', { name: /^Country code: Sweden \+46/ })).toBeInTheDocument();

    await fillForm(user, { 'Phone number': '701234567' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await screen.findByRole('heading', { name: 'Confirm your email' });
    expect(body?.phone).toBe('+46701234567');
  });

  it('shows a duplicate email as an error on the email field', async () => {
    server.use(
      http.post(`${API_URL}/register`, () =>
        apiError(409, 'CONFLICT', 'An account with this email already exists', {
          email: 'An account with this email already exists',
        }),
      ),
    );
    const { user } = await renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    const email = screen.getByLabelText(/^Email/);
    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('An account with this email already exists');
    expect(email).toHaveFocus();
  });

  it('shows a loading state, then the confirmation step', async () => {
    let body: unknown;
    server.use(
      http.post(`${API_URL}/register`, async ({ request }) => {
        body = await request.json();
        await delay(50);
        return HttpResponse.json(
          {
            email: 'ada@example.com',
            confirmationRequired: true,
            codeDeliveryDestination: 'a***@e***',
          },
          { status: 201 },
        );
      }),
    );
    const { user } = await renderApp('/register');

    await fillForm(user, { 'Phone number': '040 1234567' });
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByRole('button', { name: 'Creating account…' })).toBeDisabled();
    expect(await screen.findByRole('heading', { name: 'Confirm your email' })).toBeInTheDocument();
    expect(screen.getByText('a***@e***')).toBeInTheDocument();
    expect(body).toEqual({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '+358401234567',
    });
  });

  it('shows a server-wide error when the API is unreachable', async () => {
    server.use(http.post(`${API_URL}/register`, () => HttpResponse.error()));
    const { user } = await renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });
});

describe('Confirm email step', () => {
  it('rejects a wrong code, then confirms and sends the user to log in', async () => {
    const codes: string[] = [];
    server.use(
      cognito({
        ConfirmSignUp: (body) => {
          codes.push(body.ConfirmationCode);
          return body.ConfirmationCode === '123456'
            ? cognitoOk()
            : cognitoError('CodeMismatchException', 'Invalid verification code provided');
        },
      }),
    );
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.type(screen.getByLabelText(/^Verification code/), '000000');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByText(/That code is not correct/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Verification code/));
    await user.type(screen.getByLabelText(/^Verification code/), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Email confirmed. You can now log in.');
    expect(screen.getByLabelText(/^Email/)).toHaveValue('ada@example.com');
    expect(codes).toEqual(['000000', '123456']);
  });

  it('validates the code format locally', async () => {
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.type(screen.getByLabelText(/^Verification code/), '12');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));

    expect(await screen.findByText('The code is 6 digits')).toBeInTheDocument();
  });

  it('explains an expired code', async () => {
    server.use(cognito({ ConfirmSignUp: () => cognitoError('ExpiredCodeException', 'expired') }));
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.type(screen.getByLabelText(/^Verification code/), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));

    expect(await screen.findByText(/That code has expired/)).toBeInTheDocument();
  });

  it('treats an already-confirmed account as done', async () => {
    server.use(
      cognito({
        ConfirmSignUp: () =>
          cognitoError(
            'NotAuthorizedException',
            'User cannot be confirmed. Current status is CONFIRMED',
          ),
      }),
    );
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.type(screen.getByLabelText(/^Verification code/), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirm email' }));

    expect(
      await screen.findByText('Your email is already confirmed. Please log in.'),
    ).toBeInTheDocument();
  });

  it('sends a new code on request', async () => {
    let resent = '';
    server.use(
      cognito({ ResendConfirmationCode: (body) => ((resent = body.Username), cognitoOk({})) }),
    );
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.click(screen.getByRole('button', { name: 'Send a new code' }));

    expect(
      await screen.findByText('A new code is on its way. Check your inbox.'),
    ).toBeInTheDocument();
    expect(resent).toBe('ada@example.com');
  });

  it('uses six one-digit boxes that accept digits only', async () => {
    const { user } = await renderApp('/register?confirm=ada%40example.com');
    const code = screen.getByLabelText(/^Verification code/);

    await user.type(code, '12ab34');

    expect(code).toHaveValue('1234');
    expect(code).toHaveAttribute('maxlength', '6');
    expect(code).toHaveAttribute('inputmode', 'numeric');
  });

  it('counts down the 5 minutes a code is valid for', async () => {
    sessionStorage.setItem('portal.codeSentAt.ada@example.com', String(Date.now() - 4 * 60 * 1000));
    await renderApp('/register?confirm=ada%40example.com');

    expect(screen.getByRole('timer')).toHaveTextContent(/^(1:00|0:59)$/);
    expect(screen.getByLabelText(/^Verification code/)).toBeEnabled();
  });

  it('locks an expired code and unlocks it after sending a new one', async () => {
    sessionStorage.setItem('portal.codeSentAt.ada@example.com', String(Date.now() - 6 * 60 * 1000));
    server.use(cognito({ ResendConfirmationCode: () => cognitoOk({}) }));
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This code has expired. Send a new code to continue.',
    );
    expect(screen.getByLabelText(/^Verification code/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Confirm email' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send a new code' }));

    expect(
      await screen.findByText('A new code is on its way. Check your inbox.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/^(5:00|4:59)$/);
    expect(screen.getByLabelText(/^Verification code/)).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Confirm email' })).toBeInTheDocument();
  });

  it('starts the countdown when the code is first sent', async () => {
    server.use(
      http.post(`${API_URL}/register`, () =>
        HttpResponse.json(
          { email: 'ada@example.com', confirmationRequired: true },
          { status: 201 },
        ),
      ),
    );
    const { user } = await renderApp('/register');

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('timer')).toHaveTextContent(/^(5:00|4:59)$/);
  });

  it('explains the 5-minute rule when it does not know when the code was sent', async () => {
    await renderApp('/register?confirm=ada%40example.com');
    expect(screen.getByText(/Codes expire 5 minutes after they are sent/)).toBeInTheDocument();
  });

  it('reports throttling when resending too often', async () => {
    server.use(cognito({ ResendConfirmationCode: () => cognitoError('LimitExceededException') }));
    const { user } = await renderApp('/register?confirm=ada%40example.com');

    await user.click(screen.getByRole('button', { name: 'Send a new code' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many attempts'));
  });
});
