import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.E2E_WEB_URL ?? 'http://laam.localhost:3000';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'e2e-device';

test.use({
  launchOptions: {
    args: [
      '--host-resolver-rules=MAP laam.localhost 127.0.0.1,MAP *.localhost 127.0.0.1',
    ],
  },
});

async function login(page: Page) {
  await page.addInitScript((deviceId) => {
    window.localStorage.setItem('laam_device_id', deviceId);
  }, DEVICE_ID);

  await page.goto(`${WEB}/login`);
  await page.getByPlaceholder('you@company.com').fill(EMAIL);
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: /^Sign in$/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 45_000 });
}

test('Leave UI: HR + My + Setup load and show core chrome', async ({ page }) => {
  await login(page);

  await page.goto(`${WEB}/dashboard/hr/leave`);
  await expect(page).toHaveURL(/\/dashboard\/hr\/leave/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /^Refresh$/i })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/Pending requests|Balances|Calendar/i).first()).toBeVisible({
    timeout: 20_000,
  });

  await page.goto(`${WEB}/dashboard/hr/my-leave`);
  await expect(page).toHaveURL(/\/my-leave/);
  await expect(
    page.getByText(/Request leave|My requests|remaining|not linked/i).first(),
  ).toBeVisible({ timeout: 20_000 });

  await page.goto(`${WEB}/dashboard/settings/leave`);
  await expect(page.getByText(/Leave types|Holidays/i).first()).toBeVisible({
    timeout: 30_000,
  });
});
