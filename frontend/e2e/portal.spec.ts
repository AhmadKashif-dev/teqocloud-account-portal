import { expect, test, type Page } from '@playwright/test';
import { CONFIRMATION_CODE, MockBackend } from './support/mock-backend';

const PASSWORD = 'Str0ng!Passw0rd';
const NEW_PASSWORD = 'N3w!Passw0rd';

let backend: MockBackend;

test.beforeEach(async ({ page }) => {
  backend = new MockBackend();
  await backend.install(page);
});

// Every test also proves the app works under the production Content-Security-Policy.
test.afterEach(async ({ page }) => {
  expect(await backend.cspViolations(page)).toEqual([]);
});

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/^Password\*?$/).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

test('full journey: register, confirm, log in, edit profile, change password, log out', async ({
  page,
}) => {
  // Register: name first, then email, password, and a US phone number via the country picker
  await page.goto('/register');
  await page.getByLabel('First name').fill('Grace');
  await page.getByLabel('Last name').fill('Hopper');
  await page.getByLabel('Email').fill('grace@example.com');
  await page.getByLabel(/^Password\*?$/).fill(PASSWORD);
  await expect(page.getByRole('list', { name: 'Password requirements' })).toContainText(
    'A symbol (met)',
  );
  await page.getByRole('button', { name: /^Country code: Finland/ }).click();
  await page.getByPlaceholder('Search country or code…').fill('United States');
  await page.getByRole('option', { name: /United States/ }).click();
  await page.getByLabel('Phone number').fill('2015550123');
  await page.getByRole('button', { name: 'Create account' }).click();

  // Confirm email
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/^(5:00|4:5\d)$/);
  await page.getByLabel('Verification code').fill(CONFIRMATION_CODE);
  await page.getByRole('button', { name: 'Confirm email' }).click();

  // Log in (email is prefilled after confirmation)
  await expect(page.getByRole('status')).toHaveText('Email confirmed. You can now log in.');
  await expect(page.getByLabel('Email')).toHaveValue('grace@example.com');
  await page.getByLabel(/^Password\*?$/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();

  // View profile: the phone came through as E.164 and is shown formatted
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByLabel('First name')).toHaveValue('Grace');
  await expect(page.getByLabel('Email')).toHaveValue('grace@example.com');
  await expect(page.getByLabel('Email')).not.toBeEditable();
  await expect(page.getByLabel('Phone number')).toHaveValue('+1 201 555 0123');
  expect(backend.apiCalls.find((c) => c.path === '/register')?.body).toMatchObject({
    phone: '+12015550123',
  });

  // Edit profile (live validation shows and clears errors while typing)
  await page.getByLabel('First name').fill('');
  await expect(page.getByText('First name is required')).toBeVisible();
  await page.getByLabel('First name').fill('Rear Admiral Grace');
  await expect(page.getByText('First name is required')).toBeHidden();
  await page.getByLabel('Phone number').fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('Your profile has been saved.');
  await page.reload();
  await expect(page.getByLabel('First name')).toHaveValue('Rear Admiral Grace');
  await expect(page.getByLabel('Phone number')).toHaveValue('');

  // Change password
  await page.getByRole('link', { name: 'Change password' }).click();
  await page.getByLabel(/^Current password/).fill(PASSWORD);
  await page.getByLabel(/^New password\*?$/).fill(NEW_PASSWORD);
  await page.getByLabel(/^Repeat new password/).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('status')).toHaveText('Your password has been changed.');

  // Log out
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('status')).toHaveText('You have been logged out.');
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

  // The old password no longer works; the new one does
  await logIn(page, 'grace@example.com', PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.');
  await page.getByLabel(/^Password\*?$/).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
});

test('duplicate registration shows an error on the email field', async ({ page }) => {
  backend.seedUser('taken@example.com', PASSWORD);
  await page.goto('/register');
  await page.getByLabel('First name').fill('Second');
  await page.getByLabel('Last name').fill('Try');
  await page.getByLabel('Email').fill('taken@example.com');
  await page.getByLabel(/^Password\*?$/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByText('An account with this email already exists')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
});

test('wrong password is rejected', async ({ page }) => {
  backend.seedUser('ada@example.com', PASSWORD);
  await page.goto('/login');
  await logIn(page, 'ada@example.com', 'Wrong!Passw0rd');

  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password.');
  await expect(page).toHaveURL(/\/login$/);
});

test('an expired session sends the user back to log in', async ({ page }) => {
  backend.seedUser('ada@example.com', PASSWORD, 'Ada');
  await page.goto('/login');
  await logIn(page, 'ada@example.com', PASSWORD);
  await expect(page.getByLabel('First name')).toHaveValue('Ada');

  backend.expireAllTokens();
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(
    'Your session has expired. Please log in again.',
  );
});

test('the login form works with the keyboard alone', async ({ page }) => {
  backend.seedUser('ada@example.com', PASSWORD);
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

  await page.keyboard.press('Tab'); // skip link
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.getByLabel('Email').focus();
  await page.keyboard.type('ada@example.com');
  await page.keyboard.press('Tab');
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
});

test('the theme can be switched to dark and survives a reload', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  await page.getByRole('button', { name: /Change theme/ }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).not.toBe('rgb(255, 255, 255)');
});

test('home page and the mobile menu drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: "Hi, I'm Kashif Ahmad" })).toBeVisible();
  await expect(page.getByText('Sample content')).toBeVisible();
  // On a phone the inline navigation is replaced by the burger menu.
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();

  await page.getByRole('button', { name: 'Open menu' }).click();
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer).toBeVisible();
  await expect(drawer).toHaveAttribute('data-state', 'open');
  // Slides in from the right edge and ends flush with it.
  await expect
    .poll(async () => {
      const box = await drawer.boundingBox();
      return box ? Math.round(box.x + box.width) : null;
    })
    .toBe(390);
  // No focus outline on the drawer panel itself; focus starts on the close button.
  await expect(drawer.getByRole('button', { name: 'Close menu' })).toBeFocused();
  expect(await drawer.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
  await expect(drawer.getByRole('link')).toHaveText(['Home', 'Log in', 'Register']);

  // Escape closes it and focus returns to the burger button.
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();

  await page.getByRole('button', { name: 'Open menu' }).click();
  await drawer.getByRole('link', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();
  await expect(drawer).toBeHidden();
});
