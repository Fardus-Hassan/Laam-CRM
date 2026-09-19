import { expect, test, type Page } from '@playwright/test';

const WEB = process.env.E2E_WEB_URL ?? 'http://laam.localhost:3000';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'e2e-device';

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

test('Attendance UI: HR + My + Setup + Devices load', async ({ page }) => {
  await login(page);

  await page.goto(`${WEB}/dashboard/hr/attendance`);
  await expect(page).toHaveURL(/\/dashboard\/hr\/attendance/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /^Refresh$/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /My attendance/i })).toBeVisible();
  await expect(page.getByText(/Correction requests/i).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Today.?s alerts|Present|Absent/i).first()).toBeVisible();

  // Open request dialog chrome via My attendance
  await page.goto(`${WEB}/dashboard/hr/my-attendance`);
  await expect(page).toHaveURL(/\/my-attendance/);
  await expect(
    page.getByText(/Daily log|Request correction|not linked|My correction/i).first(),
  ).toBeVisible({ timeout: 20_000 });

  await page.goto(`${WEB}/dashboard/settings/attendance`);
  await expect(page.getByText(/Attendance setup|work start|grace/i).first()).toBeVisible({
    timeout: 30_000,
  });

  await page.goto(`${WEB}/dashboard/settings/integrations/attendance-devices`);
  await expect(page.getByText(/Attendance devices|Devices & PIN|Recent punches|ADMS/i).first()).toBeVisible({
    timeout: 30_000,
  });
});
