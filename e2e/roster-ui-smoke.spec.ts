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

test('Roster UI: board + on duty + shifts + my roster', async ({ page }) => {
  await login(page);

  await page.goto(`${WEB}/dashboard/hr/roster`);
  await expect(page).toHaveURL(/\/dashboard\/hr\/roster/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: /^Refresh$/i })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(/^Month board$/i)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /^Board$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /On duty/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Mismatches/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Shifts/i })).toBeVisible();

  // Paint tools appear for managers
  await expect(page.getByText(/^Paint$/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^Morning$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Clear$/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Off$/i }).first()).toBeVisible();

  // Board has sticky employee column
  await expect(page.getByText(/^Employee$/i).first()).toBeVisible();

  await page.getByRole('button', { name: /On duty/i }).click();
  await expect(page.getByText(/Who is on duty/i)).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /Mismatches/i }).click();
  await expect(
    page.getByText(/Roster vs attendance mismatches/i),
  ).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /^Shifts/i }).click();
  await expect(page.getByText(/Shift templates/i)).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText(/Morning/i).first()).toBeVisible();

  await page.goto(`${WEB}/dashboard/hr/my-roster`);
  await expect(page).toHaveURL(/\/my-roster/);
  await expect(page.getByText(/Scheduled days|No roster assignments/i).first()).toBeVisible({
    timeout: 20_000,
  });
});
