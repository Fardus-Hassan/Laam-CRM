/**
 * Real HTTP test for dashboard-layouts (login → GET → PUT → GET → DELETE).
 * Usage: node apps/api/scripts/test-dashboard-layout-http.mjs
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const API = process.env.E2E_API_URL ?? 'http://localhost:3333/api';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'dash-layout-http-test';
const TENANT = process.env.E2E_TENANT_SLUG ?? 'laam';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const layoutMod = await import(
  pathToFileURL(path.join(root, 'packages/types/dist/lib/dashboard-layout.js')).href
);
const { defaultLayoutForTemplate } = layoutMod;

const prisma = new PrismaClient();
const results = [];

function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}
function fail(name, err) {
  results.push({ name, ok: false, detail: String(err) });
  console.error(`FAIL  ${name}: ${err}`);
}

async function req(method, pathName, { token, body } = {}) {
  const started = Date.now();
  const res = await fetch(`${API}${pathName}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-tenant-slug': TENANT,
      Host: `${TENANT}.localhost`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const ms = Date.now() - started;
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 400) };
  }
  return { status: res.status, json, text, ms };
}

try {
  console.log(`\n=== dashboard-layouts HTTP @ ${API} ===\n`);

  const health = await req('GET', '/health');
  if (health.status === 200) pass('health', `${health.ms}ms`);
  else fail('health', `${health.status}`);

  const admin = await prisma.user.findUnique({ where: { email: EMAIL } });
  if (!admin) {
    fail('admin-user', `missing ${EMAIL}`);
    process.exit(1);
  }
  await prisma.trustedDevice.upsert({
    where: { userId_deviceId: { userId: admin.id, deviceId: DEVICE_ID } },
    create: { userId: admin.id, deviceId: DEVICE_ID },
    update: {},
  });
  pass('trusted-device');

  const login = await req('POST', '/auth/login', {
    body: { email: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
  });
  const token = login.json?.accessToken ?? login.json?.token;
  if (!token || login.json?.requiresDeviceOtp) {
    fail('login', `${login.status} otp=${login.json?.requiresDeviceOtp} ${login.text.slice(0, 200)}`);
    process.exit(1);
  }
  pass('login', `${login.ms}ms`);

  const get1 = await req('GET', '/crm/dashboard-layouts?role=org_admin', { token });
  if (get1.status !== 200) {
    fail('GET layout', `${get1.status} ${get1.text.slice(0, 300)}`);
  } else {
    pass('GET layout', `${get1.ms}ms source=${get1.json?.source} n=${get1.json?.widgets?.length}`);
  }

  const defaults = defaultLayoutForTemplate('executive');
  const hideId =
    defaults.widgets.find((w) => w.id === 'alerts')?.id ??
    defaults.widgets[0]?.id;
  const widgets = defaults.widgets.map((w) =>
    w.id === hideId ? { ...w, visible: false } : w,
  );

  const put = await req('PUT', '/crm/dashboard-layouts', {
    token,
    body: { role: 'org_admin', widgets },
  });
  if (put.status !== 200 && put.status !== 201) {
    fail('PUT save', `${put.status} ${put.ms}ms ${put.text.slice(0, 400)}`);
  } else if (!put.json?.updatedAt) {
    fail('PUT save', `no updatedAt (${put.ms}ms)`);
  } else if (put.json?.widgets?.find((w) => w.id === hideId)?.visible !== false) {
    fail('PUT save', `widget ${hideId} still visible`);
  } else {
    pass('PUT save', `${put.ms}ms updatedAt=${put.json.updatedAt}`);
  }

  const get2 = await req('GET', '/crm/dashboard-layouts?role=org_admin', { token });
  if (get2.status !== 200) {
    fail('GET after save', `${get2.status}`);
  } else if (get2.json?.source !== 'custom') {
    fail('GET after save', `source=${get2.json?.source}`);
  } else if (get2.json?.widgets?.find((w) => w.id === hideId)?.visible !== false) {
    fail('GET after save', `${hideId} visible again`);
  } else {
    pass('GET after save', `${get2.ms}ms persisted`);
  }

  // Concurrent PUT stress (simulates busy browser)
  const concurrent = await Promise.all(
    [1, 2, 3].map((i) =>
      req('PUT', '/crm/dashboard-layouts', {
        token,
        body: {
          role: 'org_admin',
          widgets: widgets.map((w, idx) =>
            idx === i ? { ...w, visible: !w.visible } : w,
          ),
        },
      }),
    ),
  );
  const slow = concurrent.filter((r) => r.ms > 8000);
  const bad = concurrent.filter((r) => r.status >= 400);
  if (bad.length) fail('concurrent PUT', bad.map((r) => `${r.status}/${r.ms}ms`).join(', '));
  else if (slow.length) fail('concurrent PUT', `slow>${8000}ms: ${slow.map((r) => r.ms).join(',')}`);
  else pass('concurrent PUT', concurrent.map((r) => `${r.ms}ms`).join(', '));

  const del = await req('DELETE', '/crm/dashboard-layouts?role=org_admin', { token });
  if (del.status !== 200) fail('DELETE reset', `${del.status} ${del.text.slice(0, 200)}`);
  else pass('DELETE reset', `${del.ms}ms source=${del.json?.source}`);

  const get3 = await req('GET', '/crm/dashboard-layouts?role=org_admin', { token });
  if (get3.json?.source === 'default') pass('GET after reset', `${get3.ms}ms`);
  else fail('GET after reset', `source=${get3.json?.source}`);
} catch (error) {
  fail('unexpected', error);
} finally {
  await prisma.$disconnect();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
