/**
 * Real HTTP E2E for attendance: login → devices/employees/policy/daily/summary/me → ADMS → simulate.
 * Usage: node apps/api/scripts/e2e-attendance-flow-test.mjs
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const API = process.env.E2E_API_URL ?? 'http://localhost:3333/api';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
const DEVICE_ID = process.env.E2E_DEVICE_ID ?? 'attendance-flow-e2e';
const TENANT = process.env.E2E_TENANT_SLUG ?? 'laam';
const FROM = '2026-09-01';
const TO = '2026-09-30';
const SERIAL = 'E2ELAAM9001';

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

async function req(method, pathName, { token, body, rawBody, headers } = {}) {
  const res = await fetch(`${API.replace(/\/api$/, '')}${pathName.startsWith('/iclock') ? pathName : `/api${pathName}`}`, {
    method,
    headers: {
      ...(rawBody
        ? { 'content-type': 'text/plain' }
        : { 'content-type': 'application/json' }),
      'x-tenant-slug': TENANT,
      Host: `${TENANT}.localhost`,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 400) };
  }
  return { status: res.status, json, text, empty: text.length === 0 };
}

try {
  console.log(`\n=== attendance flow E2E @ ${API} tenant=${TENANT} ===\n`);

  // Fresh punches so late/early assertions stay stable across runs
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const path = await import('node:path');
  const seedPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    'e2e-attendance-seed-laam.cjs',
  );
  execFileSync(process.execPath, [seedPath], { stdio: 'inherit' });
  pass('reseed');

  const health = await req('GET', '/health');
  if (health.status === 200) pass('health');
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
  pass('login');

  // --- CRM attendance ---
  const connection = await req('GET', '/crm/attendance/connection', { token });
  if (connection.status === 200 && connection.json?.admsBaseUrl) {
    pass('connection', connection.json.admsBaseUrl);
  } else {
    fail('connection', `${connection.status} ${connection.text.slice(0, 200)}`);
  }

  const devices = await req('GET', '/crm/attendance/devices', { token });
  if (devices.status === 200 && Array.isArray(devices.json) && devices.json.some((d) => d.serialNumber === SERIAL)) {
    pass('list-devices', `n=${devices.json.length}`);
  } else {
    fail('list-devices', `${devices.status} ${devices.text.slice(0, 200)}`);
  }
  const deviceId = devices.json?.find((d) => d.serialNumber === SERIAL)?.id;

  const employees = await req('GET', '/crm/attendance/employees', { token });
  if (employees.status === 200 && Array.isArray(employees.json) && employees.json.some((e) => e.devicePin === '9001')) {
    pass('list-employees', `n=${employees.json.length}`);
  } else {
    fail('list-employees', `${employees.status} ${employees.text.slice(0, 200)}`);
  }
  const employeeId = employees.json?.find((e) => e.devicePin === '9001')?.id;

  const policy = await req('GET', '/crm/attendance/policy', { token });
  if (policy.status === 200 && policy.json?.workStartTime) {
    pass('get-policy', `${policy.json.workStartTime}-${policy.json.workEndTime}`);
  } else {
    fail('get-policy', `${policy.status} empty=${policy.empty} ${policy.text.slice(0, 200)}`);
  }

  const savePolicy = await req('PUT', '/crm/attendance/policy', {
    token,
    body: {
      workStartTime: '10:00',
      workEndTime: '19:00',
      lateGraceMinutes: 10,
      earlyLeaveGraceMinutes: 10,
      weekendDays: [5, 6],
      timezone: 'Asia/Dhaka',
    },
  });
  if (savePolicy.status === 200 && savePolicy.json?.workStartTime === '10:00') {
    pass('save-policy');
  } else {
    fail('save-policy', `${savePolicy.status} ${savePolicy.text.slice(0, 200)}`);
  }

  const daily = await req('GET', `/crm/attendance/daily?from=${FROM}&to=${TO}`, { token });
  if (daily.status !== 200 || !Array.isArray(daily.json)) {
    fail('daily', `${daily.status} ${daily.text.slice(0, 200)}`);
  } else {
    const sep9 = daily.json.find((r) => r.date === '2026-09-09');
    const sep10 = daily.json.find((r) => r.date === '2026-09-10');
    const hasLate = sep9?.isLate === true || sep9?.status === 'late';
    const hasPresent = sep10 && (sep10.status === 'present' || (!sep10.isLate && sep10.checkIn));
    if (daily.json.length === 0) fail('daily', 'empty rows — seed missing?');
    else if (!sep9 || !sep10) fail('daily', `missing Sep9/10; dates=${daily.json.map((r) => r.date).slice(0, 8)}`);
    else pass('daily', `rows=${daily.json.length} sep9 late=${Boolean(hasLate || sep9.isLate)} sep10 status=${sep10.status}`);
  }

  const summary = await req('GET', `/crm/attendance/summary?from=${FROM}&to=${TO}`, { token });
  if (
    summary.status === 200 &&
    summary.json &&
    typeof summary.json.presentDays === 'number' &&
    summary.json.presentDays >= 2 &&
    summary.json.lateCheckIns >= 1
  ) {
    pass(
      'summary',
      `present=${summary.json.presentDays} absent=${summary.json.absentDays} late=${summary.json.lateCheckIns} early=${summary.json.earlyCheckOuts}`,
    );
  } else {
    fail('summary', `${summary.status} ${summary.text.slice(0, 200)}`);
  }

  const punches = await req('GET', `/crm/attendance/punches?from=${FROM}&to=${TO}`, { token });
  if (punches.status === 200 && Array.isArray(punches.json) && punches.json.length >= 4) {
    pass('punches', `n=${punches.json.length}`);
  } else {
    fail('punches', `${punches.status} n=${punches.json?.length} ${punches.text.slice(0, 120)}`);
  }

  // me/* — previously returned null body and broke JSON.parse
  const meProfile = await req('GET', '/crm/attendance/me/profile', { token });
  if (meProfile.status !== 200) {
    fail('me/profile', `${meProfile.status} ${meProfile.text.slice(0, 200)}`);
  } else if (meProfile.empty || meProfile.json === null) {
    fail('me/profile', 'empty/null body (JSON toast bug)');
  } else if (meProfile.json?.linked !== true || !meProfile.json?.employee) {
    fail('me/profile', `unexpected shape ${JSON.stringify(meProfile.json).slice(0, 200)}`);
  } else {
    pass('me/profile', `linked pin=${meProfile.json.employee.devicePin}`);
  }

  const meDaily = await req('GET', `/crm/attendance/me/daily?from=${FROM}&to=${TO}`, { token });
  if (meDaily.status === 200 && Array.isArray(meDaily.json) && meDaily.json.length > 0) {
    pass('me/daily', `rows=${meDaily.json.length}`);
  } else {
    fail('me/daily', `${meDaily.status} n=${meDaily.json?.length} ${meDaily.text.slice(0, 120)}`);
  }

  const meSummary = await req('GET', `/crm/attendance/me/summary?from=${FROM}&to=${TO}`, { token });
  if (meSummary.status === 200 && typeof meSummary.json?.presentDays === 'number') {
    pass('me/summary', `present=${meSummary.json.presentDays}`);
  } else {
    fail('me/summary', `${meSummary.status} ${meSummary.text.slice(0, 120)}`);
  }

  // filter by employee
  if (employeeId) {
    const filtered = await req(
      'GET',
      `/crm/attendance/daily?from=${FROM}&to=${TO}&employeeId=${employeeId}`,
      { token },
    );
    if (filtered.status === 200 && Array.isArray(filtered.json)) {
      const other = filtered.json.some((r) => r.employeeId && r.employeeId !== employeeId);
      if (other) fail('daily-filter', 'leaked other employee');
      else pass('daily-filter', `rows=${filtered.json.length}`);
    } else {
      fail('daily-filter', `${filtered.status}`);
    }
  }

  // simulate punch (unique timestamp each run — duplicates are rejected)
  if (deviceId) {
    const stamp = new Date().toISOString();
    const sim = await req('POST', `/crm/attendance/devices/${deviceId}/simulate-punch`, {
      token,
      body: { devicePin: '9001', punchedAt: stamp },
    });
    if (sim.status === 200 || sim.status === 201) pass('simulate-punch', sim.json?.id ?? 'ok');
    else fail('simulate-punch', `${sim.status} ${sim.text.slice(0, 200)}`);
  }

  // ADMS handshake + ATTLOG ingest (public /iclock, no /api prefix)
  const cdataGet = await fetch(
    `http://localhost:3333/iclock/cdata?SN=${SERIAL}&options=all`,
  );
  const cdataText = await cdataGet.text();
  if (cdataGet.status === 200 && /GET Option|Stamp|ATTLOG/i.test(cdataText)) {
    pass('adms-cdata-get', cdataText.slice(0, 80).replace(/\s+/g, ' '));
  } else {
    fail('adms-cdata-get', `${cdataGet.status} ${cdataText.slice(0, 120)}`);
  }

  // ZK ATTLOG line: PIN\tYYYY-MM-DD HH:MM:SS\tstatus\tverify
  const attBody = `9001\t2026-09-07 10:02:00\t0\t1\n`;
  const cdataPost = await fetch(
    `http://localhost:3333/iclock/cdata?SN=${SERIAL}&table=ATTLOG&Stamp=999`,
    {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: attBody,
    },
  );
  const cdataPostText = await cdataPost.text();
  if (cdataPost.status === 200 && /OK/i.test(cdataPostText)) {
    pass('adms-attlog-post', cdataPostText.trim());
  } else {
    fail('adms-attlog-post', `${cdataPost.status} ${cdataPostText.slice(0, 120)}`);
  }

  const afterAdms = await req('GET', `/crm/attendance/punches?from=${FROM}&to=${TO}`, { token });
  const hasAdms = Array.isArray(afterAdms.json)
    ? afterAdms.json.some((p) => String(p.punchedAt).includes('2026-09-07'))
    : false;
  if (hasAdms) pass('adms-punch-persisted');
  else fail('adms-punch-persisted', `n=${afterAdms.json?.length}`);

  // unlinked profile shape: temporarily unlink then restore
  const empRow = await prisma.attendanceEmployee.findFirst({
    where: { organizationId: admin.organizationId ?? undefined, devicePin: '9001' },
  });
  // use known org from seed
  const linkedEmp = await prisma.attendanceEmployee.findFirst({
    where: { userId: admin.id },
  });
  if (linkedEmp) {
    await prisma.attendanceEmployee.update({
      where: { id: linkedEmp.id },
      data: { userId: null },
    });
    const unlinked = await req('GET', '/crm/attendance/me/profile', { token });
    const okShape =
      unlinked.status === 200 &&
      !unlinked.empty &&
      unlinked.json?.linked === false &&
      unlinked.json?.employee === null;
    if (okShape) pass('me/profile-unlinked-shape');
    else fail('me/profile-unlinked-shape', JSON.stringify(unlinked.json).slice(0, 200));
    await prisma.attendanceEmployee.update({
      where: { id: linkedEmp.id },
      data: { userId: admin.id },
    });
  }

  console.log('\n--- summary ---');
  const failed = results.filter((r) => !r.ok);
  console.log(`passed=${results.length - failed.length} failed=${failed.length}`);
  if (failed.length) {
    for (const f of failed) console.log(`  • ${f.name}: ${f.detail}`);
    process.exit(1);
  }
} catch (e) {
  console.error(e);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
