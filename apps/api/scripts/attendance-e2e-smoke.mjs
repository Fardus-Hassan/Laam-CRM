/**
 * Local attendance E2E smoke against running API (no secrets from .env).
 * Uses seeded E2E tenant defaults from prisma/seed.mjs.
 * Run: node apps/api/scripts/attendance-e2e-smoke.mjs
 */
const API = process.env.API_BASE ?? 'http://127.0.0.1:3333';
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e.admin@laam.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'e2e.admin2026';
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
    'x-tenant-slug': 'laam',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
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
  return { status: res.status, data, text };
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
  console.log(`\nAttendance E2E → ${API} as ${EMAIL}\n`);

  // 0) public
  {
    const h = await req('/api/health');
    log(h.status === 200 && h.data?.status === 'ok', 'GET /api/health');
  }
  {
    const adms = await fetch(`${API}/iclock/cdata?SN=E2E-SMOKE`, {
      headers: { Host: 'localhost' },
    });
    const t = await adms.text();
    log(adms.status === 200 && t.includes('OK'), 'GET /iclock/cdata (public ADMS)');
  }

  // 1) login
  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
  });
  const token = login.data?.accessToken ?? login.data?.token ?? null;
  log(
    login.status === 200 || login.status === 201,
    'POST /api/auth/login',
    token ? 'token ok' : `status=${login.status} body=${JSON.stringify(login.data)?.slice(0, 200)}`,
  );
  if (!token) {
    console.log('\nCannot continue without token. Seed E2E user? pnpm db:seed\n');
    process.exit(1);
  }

  const auth = { token };
  const today = todayBd();
  const serial = `E2ESMOKE${Date.now().toString().slice(-6)}`;

  // 2) policy + connection
  {
    const p = await req('/api/crm/attendance/policy', auth);
    log(
      p.status === 200 && p.data?.timezone === 'Asia/Dhaka' && p.data?.workStartTime,
      'GET /crm/attendance/policy',
      p.data?.workStartTime ? `${p.data.workStartTime}-${p.data.workEndTime}` : `status=${p.status}`,
    );
  }
  {
    const c = await req('/api/crm/attendance/connection', auth);
    log(c.status === 200 && typeof c.data?.admsBaseUrl === 'string', 'GET /crm/attendance/connection');
  }

  // 3) create device
  let deviceId = null;
  {
    const d = await req('/api/crm/attendance/devices', {
      ...auth,
      method: 'POST',
      body: {
        name: 'E2E Smoke Device',
        shortName: 'E2E',
        serialNumber: serial,
        deviceModel: 'SenseFace',
        locationName: 'Lab',
        enabled: true,
      },
    });
    deviceId = d.data?.id ?? null;
    log(
      (d.status === 200 || d.status === 201) && deviceId,
      'POST /crm/attendance/devices',
      deviceId ? serial : JSON.stringify(d.data)?.slice(0, 180),
    );
  }

  // 4) create employee linked to current user (for correction) + another for alerts
  let employeeId = null;
  let employeePin = `9${String(Date.now()).slice(-3)}`;
  {
    const me = await req('/api/auth/session', auth);
    const userId = me.data?.user?.id ?? me.data?.id ?? null;
    const emp = await req('/api/crm/attendance/employees', {
      ...auth,
      method: 'POST',
      body: {
        devicePin: employeePin,
        name: 'E2E Employee',
        userId: userId || undefined,
        isActive: true,
      },
    });
    // if user already linked, create without userId
    if (emp.status >= 400) {
      employeePin = `8${String(Date.now()).slice(-3)}`;
      const emp2 = await req('/api/crm/attendance/employees', {
        ...auth,
        method: 'POST',
        body: {
          devicePin: employeePin,
          name: 'E2E Employee Solo',
          isActive: true,
        },
      });
      employeeId = emp2.data?.id ?? null;
      log(
        (emp2.status === 200 || emp2.status === 201) && employeeId,
        'POST /crm/attendance/employees',
        employeeId ? `PIN ${employeePin}` : JSON.stringify(emp2.data)?.slice(0, 180),
      );
    } else {
      employeeId = emp.data?.id ?? null;
      log(
        !!employeeId,
        'POST /crm/attendance/employees',
        employeeId ? `PIN ${employeePin} linked` : JSON.stringify(emp.data)?.slice(0, 180),
      );
    }
  }

  // 5) manual punch
  let manualPunchId = null;
  {
    const punch = await req('/api/crm/attendance/punches/manual', {
      ...auth,
      method: 'POST',
      body: {
        employeeId,
        date: today,
        time: '10:15',
        note: 'E2E manual check-in',
      },
    });
    manualPunchId = punch.data?.id ?? null;
    log(
      (punch.status === 200 || punch.status === 201) &&
        punch.data?.serialNumber === 'MANUAL' &&
        manualPunchId,
      'POST /crm/attendance/punches/manual',
      punch.data?.serialNumber ?? JSON.stringify(punch.data)?.slice(0, 180),
    );
  }

  // 6) daily / summary / alerts / badges
  {
    const daily = await req(
      `/api/crm/attendance/daily?from=${today}&to=${today}`,
      auth,
    );
    const hasEmp = Array.isArray(daily.data) && daily.data.some((r) => r.employeeId === employeeId);
    log(daily.status === 200 && hasEmp, 'GET /crm/attendance/daily', `rows=${daily.data?.length ?? 0}`);
  }
  {
    const sum = await req(
      `/api/crm/attendance/summary?from=${today}&to=${today}`,
      auth,
    );
    log(sum.status === 200 && typeof sum.data?.presentDays === 'number', 'GET /crm/attendance/summary');
  }
  {
    const alerts = await req('/api/crm/attendance/alerts/today', auth);
    log(
      alerts.status === 200 &&
        typeof alerts.data?.lateCount === 'number' &&
        typeof alerts.data?.earlyLeaveCount === 'number' &&
        typeof alerts.data?.badgeCount === 'number',
      'GET /crm/attendance/alerts/today',
      `total=${alerts.data?.total} badge=${alerts.data?.badgeCount}`,
    );
  }
  {
    const badges = await req('/api/crm/nav/badges', auth);
    log(
      badges.status === 200 && typeof badges.data?.attendance === 'number',
      'GET /crm/nav/badges (attendance)',
      `attendance=${badges.data?.attendance}`,
    );
  }

  // 7) soft-delete manual punch
  if (manualPunchId) {
    const del = await req(`/api/crm/attendance/punches/${manualPunchId}`, {
      ...auth,
      method: 'DELETE',
    });
    log(del.status === 200 || del.status === 201, 'DELETE manual punch (soft)');
    const again = await req('/api/crm/attendance/punches?manualOnly=1&limit=50', auth);
    const stillThere =
      Array.isArray(again.data) && again.data.some((p) => p.id === manualPunchId);
    log(!stillThere, 'Soft-deleted punch hidden from list');
  }

  // 8) correction request (needs linked employee for current user)
  {
    const profile = await req('/api/crm/attendance/me/profile', auth);
    const linked = !!profile.data?.employee;
    log(profile.status === 200, 'GET /crm/attendance/me/profile', linked ? 'linked' : 'not linked');

    if (linked) {
      // Clear leftover pending from a prior failed smoke run.
      const pendingList = await req(
        '/api/crm/attendance/correction-requests?status=pending',
        auth,
      );
      if (Array.isArray(pendingList.data)) {
        for (const row of pendingList.data) {
          if (row.employeeId === profile.data?.employee?.id) {
            await req(`/api/crm/attendance/correction-requests/${row.id}/reject`, {
              ...auth,
              method: 'POST',
              body: { reviewNote: 'E2E cleanup' },
            });
          }
        }
      }

      // Unique minute so re-runs do not collide with prior approved MANUAL punches.
      const mm = String(new Date().getSeconds() % 50).padStart(2, '0');
      const checkInTime = `14:${mm}`;
      const create = await req('/api/crm/attendance/me/correction-requests', {
        ...auth,
        method: 'POST',
        body: {
          date: today,
          checkInTime,
          checkOutTime: null,
          reason: 'E2E correction smoke test',
        },
      });
      const reqId = create.data?.id;
      log(
        (create.status === 200 || create.status === 201) && create.data?.status === 'pending',
        'POST /me/correction-requests',
        create.data?.status ?? JSON.stringify(create.data)?.slice(0, 160),
      );

      if (reqId) {
        const approve = await req(
          `/api/crm/attendance/correction-requests/${reqId}/approve`,
          { ...auth, method: 'POST', body: { reviewNote: 'E2E ok' } },
        );
        log(
          (approve.status === 200 || approve.status === 201) &&
            approve.data?.status === 'approved',
          'POST correction-requests/:id/approve',
          approve.data?.status ?? JSON.stringify(approve.data)?.slice(0, 160),
        );
      }
    } else {
      log(true, 'SKIP correction flow (admin not linked to employee)');
    }
  }

  // 9) ADMS ATTLOG ingest for registered device
  if (deviceId) {
    const body = `${employeePin}\t${today} 11:00:00\t0\t1\n`;
    const adms = await fetch(
      `${API}/iclock/cdata?SN=${encodeURIComponent(serial)}&table=ATTLOG`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', Host: 'localhost' },
        body,
      },
    );
    const t = await adms.text();
    log(adms.status === 200 && t.includes('OK'), 'POST /iclock/cdata ATTLOG');

    const punches = await req('/api/crm/attendance/punches?limit=20', auth);
    const found =
      Array.isArray(punches.data) &&
      punches.data.some(
        (p) => p.serialNumber === serial.toUpperCase() && p.devicePin === employeePin,
      );
    log(found, 'Device punch visible in list after ADMS');
  }

  // cleanup device (best effort)
  if (deviceId) {
    await req(`/api/crm/attendance/devices/${deviceId}`, { ...auth, method: 'DELETE' });
  }

  console.log(`\nResult: ${ok.length} passed, ${fails.length} failed`);
  if (fails.length) {
    console.log('Failed:', fails.join(', '));
    process.exit(1);
  }
  console.log('All attendance API smoke checks passed.\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
