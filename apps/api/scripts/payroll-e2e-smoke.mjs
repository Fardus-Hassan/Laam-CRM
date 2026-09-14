/**
 * Payroll API smoke. Run: node apps/api/scripts/payroll-e2e-smoke.mjs
 */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = dirname(fileURLToPath(import.meta.url));

function loadRootEnv() {
  const envPath = resolve(__dirname, '../../../.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eq = trimmed.indexOf('=');
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadRootEnv();

const API = process.env.API_BASE ?? 'http://127.0.0.1:3333';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const TENANT = process.env.E2E_TENANT_SLUG ?? 'laam';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'e2e-device';

const fails = [];
const ok = [];

function log(pass, name, detail = '') {
  if (pass) {
    ok.push(name);
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fails.push(name);
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = {
    Accept: 'application/json',
    'x-tenant-slug': TENANT,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function currentYm() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
  })
    .format(new Date())
    .slice(0, 7);
}

/** Prefer previous month so re-runs aren't blocked by an approved current month. */
function smokeYm() {
  if (process.env.E2E_PAYROLL_YM) return process.env.E2E_PAYROLL_YM;
  const cur = currentYm();
  const [y, m] = cur.split('-').map(Number);
  const pm = m === 1 ? 12 : m - 1;
  const py = m === 1 ? y - 1 : y;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

async function main() {
  const yearMonth = smokeYm();
  console.log(`\nPayroll E2E → ${API} as ${EMAIL} (${yearMonth})\n`);

  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
  });
  const token =
    login.data?.accessToken || login.data?.token || login.data?.access_token;
  log(
    !!token && login.status < 400,
    'login',
    token
      ? `token ok (HTTP ${login.status})`
      : JSON.stringify(login.data)?.slice(0, 160),
  );
  if (!token) {
    console.log(`\nResult: ${ok.length} passed, ${fails.length} failed`);
    process.exit(1);
  }

  const seed = await req('/api/crm/payroll/profiles/seed-from-template', {
    method: 'POST',
    token,
    body: {},
  });
  log(
    seed.status === 200 || seed.status === 201,
    'POST seed profiles',
    `created=${seed.data?.created ?? '?'} HTTP ${seed.status}`,
  );

  const profiles = await req('/api/crm/payroll/profiles', { token });
  log(
    profiles.status === 200 &&
      Array.isArray(profiles.data) &&
      profiles.data.length > 0 &&
      profiles.data.some((p) => p.basicBdt > 0),
    'GET profiles',
    `n=${profiles.data?.length ?? 0} basic0=${profiles.data?.[0]?.basicBdt}`,
  );

  // Period may already be approved from a prior run — force regenerate needs draft.
  // If approved/paid, skip regenerate and assert existing period instead.
  const existing = await req(
    `/api/crm/payroll/periods/${encodeURIComponent(yearMonth)}`,
    { token },
  );
  let periodStatus = existing.data?.status;
  if (existing.status === 200 && periodStatus && periodStatus !== 'draft') {
    log(
      true,
      'POST generate period',
      `skipped (already ${periodStatus})`,
    );
  } else {
    const gen = await req('/api/crm/payroll/periods/generate', {
      method: 'POST',
      token,
      body: { yearMonth, force: true },
    });
    log(
      (gen.status === 200 || gen.status === 201) &&
        gen.data?.totalNetBdt > 0 &&
        gen.data?.lineCount > 0,
      'POST generate period',
      gen.status === 200 || gen.status === 201
        ? `lines=${gen.data?.lineCount} net=${gen.data?.totalNetBdt}`
        : JSON.stringify(gen.data)?.slice(0, 200),
    );
    periodStatus = gen.data?.status ?? 'draft';
  }

  const period = await req(
    `/api/crm/payroll/periods/${encodeURIComponent(yearMonth)}`,
    { token },
  );
  log(
    period.status === 200 &&
      period.data?.yearMonth === yearMonth &&
      Array.isArray(period.data?.lines),
    'GET period detail',
    `status=${period.data?.status} lines=${period.data?.lines?.length ?? 0}`,
  );

  const list = await req('/api/crm/payroll/periods', { token });
  log(
    list.status === 200 &&
      Array.isArray(list.data) &&
      list.data.some((p) => p.yearMonth === yearMonth),
    'GET periods list',
    `n=${list.data?.length ?? 0}`,
  );

  const csv = await fetch(
    `${API}/api/crm/payroll/periods/${encodeURIComponent(yearMonth)}/export`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-tenant-slug': TENANT,
        Accept: 'text/csv',
      },
    },
  );
  const csvText = await csv.text();
  log(
    csv.status === 200 && csvText.includes('employee') && csvText.includes('net'),
    'GET export CSV',
    `bytes=${csvText.length}`,
  );

  // Approve only if still draft (idempotent smoke: regenerate makes draft)
  let approveOk = period.data?.status === 'draft';
  if (approveOk) {
    const ap = await req(
      `/api/crm/payroll/periods/${encodeURIComponent(yearMonth)}/approve`,
      { method: 'PATCH', token },
    );
    approveOk = ap.status === 200 && ap.data?.status === 'approved';
    log(approveOk, 'PATCH approve', `status=${ap.data?.status}`);
  } else {
    log(true, 'PATCH approve', `skipped (already ${period.data?.status})`);
  }

  const me = await req('/api/crm/payroll/me/payslips', { token });
  log(
    me.status === 200 && Array.isArray(me.data),
    'GET me/payslips',
    `n=${me.data?.length ?? 0}`,
  );

  console.log(`\nResult: ${ok.length} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
