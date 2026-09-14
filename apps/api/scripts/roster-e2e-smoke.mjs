/**
 * Quick roster API smoke. Run: node apps/api/scripts/roster-e2e-smoke.mjs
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

function todayBd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function main() {
  console.log(`\nRoster E2E → ${API} as ${EMAIL}\n`);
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

  const templates = await req('/api/crm/roster/templates', { token });
  log(
    templates.status === 200 &&
      Array.isArray(templates.data) &&
      templates.data.length >= 3,
    'GET templates',
    `n=${templates.data?.length ?? 0}`,
  );
  const morning =
    (templates.data || []).find((t) => t.code === 'morning' && t.isActive) ||
    (templates.data || []).find((t) => t.isActive);

  const emps = await req('/api/crm/attendance/employees', { token });
  log(
    emps.status === 200 && Array.isArray(emps.data) && emps.data.length > 0,
    'GET employees',
    `n=${emps.data?.length ?? 0}`,
  );
  const emp = (emps.data || []).find((e) => e.isActive) || emps.data?.[0];
  const day = todayBd();

  const board = await req(`/api/crm/roster/board?from=${day}&to=${day}`, {
    token,
  });
  log(
    board.status === 200 && Array.isArray(board.data?.employees),
    'GET board',
    `emps=${board.data?.employees?.length ?? 0}`,
  );

  if (!emp || !morning) {
    log(false, 'assign flow', 'missing employee or morning template');
  } else {
    const up = await req('/api/crm/roster/assignments', {
      method: 'PUT',
      token,
      body: {
        employeeId: emp.id,
        date: day,
        shiftTemplateId: morning.id,
        isOff: false,
      },
    });
    log(
      up.status < 400 && up.data?.employeeId === emp.id,
      'PUT assign morning',
      up.data?.shiftTemplateCode || String(up.status),
    );

    const duty = await req(`/api/crm/roster/on-duty?date=${day}`, { token });
    log(
      duty.status === 200 &&
        (duty.data || []).some((d) => d.employeeId === emp.id),
      'GET on-duty includes emp',
      `n=${duty.data?.length ?? 0}`,
    );

    const off = await req('/api/crm/roster/assignments', {
      method: 'PUT',
      token,
      body: { employeeId: emp.id, date: day, isOff: true },
    });
    log(off.status < 400 && off.data?.isOff === true, 'PUT mark off');

    const miss = await req(`/api/crm/roster/mismatches?date=${day}`, { token });
    log(
      miss.status === 200 && Array.isArray(miss.data),
      'GET mismatches',
      `n=${miss.data?.length ?? 0}`,
    );

    const daily = await req(
      `/api/crm/attendance/daily?from=${day}&to=${day}&employeeId=${emp.id}`,
      { token },
    );
    const row = (daily.data || []).find(
      (r) => r.employeeId === emp.id && r.date === day,
    );
    log(
      daily.status === 200 &&
        !!row &&
        (row.status === 'no_shift' ||
          String(row.scheduleLabel || '').includes('Off')),
      'attendance daily shows roster off',
      `${row?.status} / ${row?.scheduleLabel}`,
    );

    const clr = await req(
      `/api/crm/roster/assignments/${emp.id}/${day}`,
      { method: 'DELETE', token },
    );
    log(clr.status < 400, 'DELETE assignment cleanup');
  }

  console.log(`\nResult: ${ok.length} passed, ${fails.length} failed`);
  if (fails.length) process.exit(1);
  console.log('All roster API smoke checks passed.\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
