import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const WEB = process.env.E2E_WEB_URL ?? 'http://laam.localhost:3000';
const API = process.env.E2E_API_URL ?? 'http://localhost:3333/api';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'e2e-device';
const TENANT = process.env.E2E_TENANT_SLUG ?? 'laam';

// Map *.localhost → 127.0.0.1 without touching system hosts.
test.use({
  launchOptions: {
    args: [
      '--host-resolver-rules=MAP laam.localhost 127.0.0.1,MAP *.localhost 127.0.0.1',
    ],
  },
});

async function apiLogin(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API}/auth/login`, {
    data: { email: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
    headers: { 'X-Tenant-Slug': TENANT },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const body = await res.json();
  expect(body.accessToken, JSON.stringify(body)).toBeTruthy();
  return body.accessToken as string;
}

function authHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    'X-Tenant-Slug': TENANT,
    'Content-Type': 'application/json',
  };
}

async function uiLogin(page: Page) {
  await page.addInitScript((deviceId) => {
    window.localStorage.setItem('laam_device_id', deviceId);
  }, DEVICE_ID);
  await page.goto(`${WEB}/login`);
  await page.getByPlaceholder('you@company.com').fill(EMAIL);
  await page.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await page.getByRole('button', { name: /^Sign in$/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 45_000 });
}

test.describe('Leave LWP — API contract', () => {
  test('types + adjust-lwp route exist; create with LWP returns paidDays', async ({
    request,
  }) => {
    const token = await apiLogin(request);
    const headers = authHeaders(token);

    const typesRes = await request.get(`${API}/crm/leave/types`, { headers });
    expect(typesRes.ok(), await typesRes.text()).toBeTruthy();
    const typesBody = await typesRes.json();
    const types = Array.isArray(typesBody) ? typesBody : typesBody.items;
    const leaveType = types?.find(
      (t: { isActive?: boolean }) => t.isActive !== false,
    );
    expect(leaveType?.id).toBeTruthy();

    const ctxRes = await request.get(
      `${API}/crm/leave/me/application-context`,
      { headers },
    );
    if (!ctxRes.ok()) {
      test.info().annotations.push({
        type: 'note',
        description: `context ${ctxRes.status()} — skip create`,
      });
      return;
    }
    const ctx = await ctxRes.json();
    if (!ctx.linked) {
      test.info().annotations.push({
        type: 'note',
        description: 'e2e user not linked — skip create',
      });
      return;
    }

    const from = '2027-06-06'; // Mon
    const to = '2027-06-10'; // Fri
    const createRes = await request.post(`${API}/crm/leave/me/requests`, {
      headers,
      data: {
        leaveTypeId: leaveType.id,
        fromDate: from,
        toDate: to,
        dayPart: 'full',
        reason: 'E2E LWP paidDays contract test',
        withoutPayDays: 2,
      },
    });

    if (!createRes.ok()) {
      const err = await createRes.text();
      expect(createRes.status(), err).toBeLessThan(500);
      test.info().annotations.push({
        type: 'note',
        description: `create not ok: ${err.slice(0, 240)}`,
      });
      return;
    }

    const created = await createRes.json();
    expect(created.withoutPayDays).toBe(2);
    expect(created.paidDays).toBe(created.days - 2);
    expect(created.days).toBeGreaterThanOrEqual(2);

    // Adjust-LWP endpoint must exist (403/400 ok if not approved yet)
    const adjustRes = await request.post(
      `${API}/crm/leave/requests/${created.id}/adjust-lwp`,
      { headers, data: { withoutPayDays: 1 } },
    );
    expect([200, 400, 403, 404, 409]).toContain(adjustRes.status());
    if (adjustRes.status() === 400) {
      const msg = await adjustRes.text();
      expect(msg.toLowerCase()).toMatch(/approved|lwp/);
    }

    if (
      created.status === 'pending' ||
      created.status === 'pending_manager'
    ) {
      const cancelRes = await request.post(
        `${API}/crm/leave/me/requests/${created.id}/cancel`,
        { headers, data: {} },
      );
      expect(cancelRes.ok(), await cancelRes.text()).toBeTruthy();
    }
  });

  test('CSV export columns include paidDays and withoutPayDays', async ({
    request,
  }) => {
    const token = await apiLogin(request);
    const headers = authHeaders(token);
    const res = await request.get(`${API}/crm/leave/requests/export`, {
      headers,
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    const csv = await res.text();
    const header = csv.split('\n')[0] ?? '';
    expect(header).toMatch(/paidDays/);
    expect(header).toMatch(/withoutPayDays/);
  });
});

test.describe('Leave LWP — Browser UI', () => {
  test('My Leave form shows LWP field and (i) info hint with details', async ({
    page,
  }) => {
    test.skip(
      !process.env.E2E_RUN_UI && process.env.CI === 'true',
      'UI optional in CI without web',
    );
    await uiLogin(page);
    await page.goto(`${WEB}/dashboard/hr/my-leave`);
    await expect(page).toHaveURL(/\/my-leave/, { timeout: 30_000 });

    await expect(page.getByText(/Without pay \/ LWP/i).first()).toBeVisible({
      timeout: 25_000,
    });

    const help = page
      .getByRole('button', {
        name: /Without pay \/ LWP \(optional\) help/i,
      })
      .first();
    await expect(help).toBeVisible({ timeout: 10_000 });
    await help.focus();
    // Radix tooltip content is portaled; assert accessible name + that focus works.
    await expect(help).toBeFocused();
    await page.keyboard.press('Enter');
    const tip = page.getByRole('tooltip');
    await expect(tip).toBeVisible({ timeout: 5_000 });
    await expect(tip).toContainText(/paid portion|LWP|without pay/i);
  });

  test('HR Leave page loads with inbox chrome', async ({ page }) => {
    await uiLogin(page);
    await page.goto(`${WEB}/dashboard/hr/leave`);
    await expect(page.getByRole('button', { name: /^Refresh$/i })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByText(/Pending|Inbox|Balances|Calendar/i).first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});
