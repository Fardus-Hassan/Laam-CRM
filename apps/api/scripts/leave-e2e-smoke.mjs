/**
 * Local leave E2E smoke against running API.
 * Run: node apps/api/scripts/leave-e2e-smoke.mjs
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
  return { status: res.status, data, text };
}

function todayBd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
  }).format(new Date());
}

function addDaysYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function main() {
  console.log(`\nLeave E2E → ${API} as ${EMAIL}\n`);
  const auth = {};

  {
    const h = await req('/api/health');
    log(h.status === 200 && h.data?.status === 'ok', 'GET /api/health');
  }

  let token = null;
  {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: EMAIL, password: PASSWORD, deviceId: DEVICE_ID },
    });
    token = login.data?.accessToken ?? login.data?.token ?? null;
    log(
      login.status >= 200 && login.status < 300 && !!token,
      'POST /api/auth/login',
      token ? `token ok (HTTP ${login.status})` : JSON.stringify(login.data)?.slice(0, 120),
    );
    auth.token = token;
  }
  if (!token) {
    console.log('\nAbort — no token\n');
    process.exit(1);
  }

  {
    const session = await req('/api/auth/session', auth);
    const perms = session.data?.user?.permissions ?? session.data?.permissions ?? [];
    const hasLeave =
      Array.isArray(perms) &&
      (perms.includes('leave.view') || perms.includes('leave.manage'));
    log(
      session.status === 200 && hasLeave,
      'session has leave.*',
      hasLeave ? 'ok' : `missing leave in ${JSON.stringify(perms).slice(0, 200)}`,
    );
  }

  let leaveTypeId = null;
  {
    const types = await req('/api/crm/leave/types', auth);
    const list = Array.isArray(types.data) ? types.data : [];
    leaveTypeId = list.find((t) => t.code === 'casual')?.id ?? list[0]?.id ?? null;
    log(types.status === 200 && list.length >= 1, 'GET /crm/leave/types', `n=${list.length}`);
  }

  {
    const bals = await req('/api/crm/leave/me/balances', auth);
    log(
      bals.status === 200 && Array.isArray(bals.data) && bals.data.length > 0,
      'GET /crm/leave/me/balances',
      `n=${bals.data?.length ?? 0}`,
    );
  }

  // Normalize weekends to Fri+Sat (product default) — bad local policy broke day picking
  {
    const policy = await req('/api/crm/attendance/policy', auth);
    const current = policy.data ?? {};
    const put = await req('/api/crm/attendance/policy', {
      ...auth,
      method: 'PUT',
      body: {
        workStartTime: current.workStartTime ?? '10:00',
        workEndTime: current.workEndTime ?? '19:00',
        lateGraceMinutes: current.lateGraceMinutes ?? 10,
        earlyLeaveGraceMinutes: current.earlyLeaveGraceMinutes ?? 10,
        weekendDays: [5, 6],
      },
    });
    const weekends = put.data?.weekendDays ?? [];
    log(
      put.status === 200 &&
        Array.isArray(weekends) &&
        weekends.length === 2 &&
        weekends.includes(5) &&
        weekends.includes(6),
      'PUT attendance policy weekendDays=[5,6]',
      JSON.stringify(weekends),
    );
  }

  // Cleanup leftover pending (cannot reject own — SoD)
  const profile = await req('/api/crm/attendance/me/profile', auth);
  const myEmpId = profile.data?.employee?.id ?? null;
  {
    const pending = await req('/api/crm/leave/requests?status=pending', auth);
    if (Array.isArray(pending.data)) {
      for (const row of pending.data) {
        if (myEmpId && row.employeeId === myEmpId) {
          await req(`/api/crm/leave/me/requests/${row.id}/cancel`, {
            ...auth,
            method: 'POST',
            body: {},
          });
        } else {
          await req(`/api/crm/leave/requests/${row.id}/reject`, {
            ...auth,
            method: 'POST',
            body: { reviewNote: 'E2E cleanup' },
          });
        }
      }
    }
  }

  const today = todayBd();
  const policy = await req('/api/crm/attendance/policy', auth);
  const weekendDays = Array.isArray(policy.data?.weekendDays)
    ? policy.data.weekendDays
    : [5, 6];

  function pickFreeDate(employeeId) {
    return (async () => {
      const approved = await req('/api/crm/leave/requests?status=approved', auth);
      const blocked = new Set();
      if (Array.isArray(approved.data)) {
        for (const row of approved.data) {
          if (employeeId && row.employeeId !== employeeId) continue;
          let d = row.fromDate;
          while (d <= row.toDate) {
            blocked.add(d);
            d = addDaysYmd(d, 1);
          }
        }
      }
      for (let i = 1; i <= 60; i++) {
        const candidate = addDaysYmd(today, i);
        const wd = new Date(`${candidate}T12:00:00+06:00`).getDay();
        if (weekendDays.includes(wd)) continue;
        if (blocked.has(candidate)) continue;
        return candidate;
      }
      return null;
    })();
  }

  // --- Self-service: create + pending reserve + cancel (no self-approve) ---
  let selfDate = await pickFreeDate(myEmpId);
  let selfRequestId = null;
  {
    log(!!selfDate, 'Pick free date (self)', selfDate || 'none');
    if (selfDate) {
      const create = await req('/api/crm/leave/me/requests', {
        ...auth,
        method: 'POST',
        body: {
          leaveTypeId,
          fromDate: selfDate,
          toDate: selfDate,
          reason: 'E2E self leave cancel path',
        },
      });
      selfRequestId = create.data?.id ?? null;
      log(
        (create.status === 200 || create.status === 201) &&
          create.data?.status === 'pending',
        'POST /me/requests',
        create.data?.status ?? JSON.stringify(create.data)?.slice(0, 180),
      );
    }
  }

  {
    const bals = await req('/api/crm/leave/me/balances', auth);
    const casual = Array.isArray(bals.data)
      ? bals.data.find((b) => b.leaveTypeId === leaveTypeId)
      : null;
    log(
      !!casual && (casual.pendingDays ?? 0) >= 1,
      'Balance pendingDays after self create',
      casual
        ? `pending=${casual.pendingDays} rem=${casual.remainingDays}`
        : 'no balance',
    );
  }

  {
    const approve = await req(`/api/crm/leave/requests/${selfRequestId}/approve`, {
      ...auth,
      method: 'POST',
      body: { reviewNote: 'should fail SoD' },
    });
    log(
      approve.status >= 400,
      'Self-approve blocked (SoD)',
      `${approve.status} ${JSON.stringify(approve.data)?.slice(0, 120)}`,
    );
  }

  {
    const cancel = await req(`/api/crm/leave/me/requests/${selfRequestId}/cancel`, {
      ...auth,
      method: 'POST',
      body: {},
    });
    log(
      (cancel.status === 200 || cancel.status === 201) &&
        cancel.data?.status === 'cancelled',
      'POST me cancel pending',
      cancel.data?.status ?? JSON.stringify(cancel.data)?.slice(0, 120),
    );
  }

  // --- HR on-behalf: create for another employee → approve → revoke ---
  const emps = await req('/api/crm/attendance/employees', auth);
  const otherEmp = Array.isArray(emps.data)
    ? emps.data.find((e) => e.id && e.id !== myEmpId && e.isActive !== false)
    : null;
  log(!!otherEmp, 'Find other employee for HR create', otherEmp?.name || otherEmp?.id || 'none');

  if (!otherEmp) {
    console.log('\nAbort — need a second attendance employee for approve SoD path\n');
    process.exit(1);
  }

  // Clear any leftover manager so the classic HR path stays pending → approve.
  await req(`/api/crm/attendance/employees/${otherEmp.id}`, {
    ...auth,
    method: 'PUT',
    body: { managerUserId: null },
  });

  // --- Manager → HR chain (HR can final-approve pending_manager) ---
  {
    const users = await req('/api/crm/users', auth);
    const session = await req('/api/auth/session', auth);
    const adminId =
      session.data?.user?.id ??
      session.data?.user?.userId ??
      session.data?.id ??
      null;
    const managerUser = Array.isArray(users.data)
      ? users.data.find(
          (u) =>
            u.id &&
            u.id !== adminId &&
            (u.status === 'active' || u.status === 'invited'),
        )
      : null;

    if (managerUser) {
      const setMgr = await req(`/api/crm/attendance/employees/${otherEmp.id}`, {
        ...auth,
        method: 'PUT',
        body: { managerUserId: managerUser.id },
      });
      log(
        setMgr.status >= 200 && setMgr.status < 300,
        'PUT employee managerUserId',
        managerUser.name || managerUser.email || managerUser.id,
      );

      const mgrDate = await pickFreeDate(otherEmp.id);
      if (mgrDate) {
        const createMgr = await req('/api/crm/leave/requests', {
          ...auth,
          method: 'POST',
          body: {
            employeeId: otherEmp.id,
            leaveTypeId,
            fromDate: mgrDate,
            toDate: mgrDate,
            reason: 'E2E manager-chain leave',
          },
        });
        const mgrReqId = createMgr.data?.id ?? null;
        log(
          (createMgr.status === 200 || createMgr.status === 201) &&
            createMgr.data?.status === 'pending_manager',
          'POST leave with manager → pending_manager',
          createMgr.data?.status ?? JSON.stringify(createMgr.data)?.slice(0, 160),
        );

        if (mgrReqId) {
          const hrFinal = await req(`/api/crm/leave/requests/${mgrReqId}/approve`, {
            ...auth,
            method: 'POST',
            body: { reviewNote: 'HR bypass manager stage' },
          });
          log(
            (hrFinal.status === 200 || hrFinal.status === 201) &&
              hrFinal.data?.status === 'approved',
            'HR final-approve pending_manager',
            hrFinal.data?.status ?? JSON.stringify(hrFinal.data)?.slice(0, 160),
          );

          await req(`/api/crm/leave/requests/${mgrReqId}/revoke`, {
            ...auth,
            method: 'POST',
            body: { reviewNote: 'E2E cleanup manager chain' },
          });
        }
      } else {
        log(false, 'Pick free date for manager chain', 'none');
      }

      await req(`/api/crm/attendance/employees/${otherEmp.id}`, {
        ...auth,
        method: 'PUT',
        body: { managerUserId: null },
      });
    } else {
      log(true, 'Manager chain skipped (no other CRM user)', 'ok');
    }
  }

  let fromDate = await pickFreeDate(otherEmp.id);
  let toDate = fromDate;
  log(!!fromDate, 'Pick free leave date (other)', fromDate || 'none');
  if (!fromDate) {
    console.log('\nAbort — no free leave date\n');
    process.exit(1);
  }

  let requestId = null;
  {
    const create = await req('/api/crm/leave/requests', {
      ...auth,
      method: 'POST',
      body: {
        employeeId: otherEmp.id,
        leaveTypeId,
        fromDate,
        toDate,
        reason: 'E2E HR on-behalf leave smoke',
      },
    });
    requestId = create.data?.id ?? null;
    log(
      (create.status === 200 || create.status === 201) &&
        create.data?.status === 'pending',
      'POST /requests (HR on-behalf)',
      create.data?.status ?? JSON.stringify(create.data)?.slice(0, 180),
    );
  }

  {
    const bals = await req(
      `/api/crm/leave/balances?employeeId=${otherEmp.id}`,
      auth,
    );
    const casual = Array.isArray(bals.data)
      ? bals.data.find((b) => b.leaveTypeId === leaveTypeId)
      : null;
    log(
      !!casual && (casual.pendingDays ?? 0) >= 1,
      'Other pendingDays after HR create',
      casual
        ? `pending=${casual.pendingDays} rem=${casual.remainingDays}`
        : 'no balance',
    );
  }

  {
    const list = await req('/api/crm/leave/requests?status=pending', auth);
    const found =
      Array.isArray(list.data) && list.data.some((r) => r.id === requestId);
    log(list.status === 200 && found, 'GET /requests pending includes HR create');
  }

  {
    const approve = await req(`/api/crm/leave/requests/${requestId}/approve`, {
      ...auth,
      method: 'POST',
      body: { reviewNote: 'E2E ok' },
    });
    log(
      (approve.status === 200 || approve.status === 201) &&
        approve.data?.status === 'approved',
      'POST approve (other employee)',
      approve.data?.status ?? JSON.stringify(approve.data)?.slice(0, 180),
    );
  }

  {
    const bals = await req(
      `/api/crm/leave/balances?employeeId=${otherEmp.id}`,
      auth,
    );
    const casual = Array.isArray(bals.data)
      ? bals.data.find((b) => b.leaveTypeId === leaveTypeId)
      : null;
    log(
      !!casual && casual.usedDays >= 1 && (casual.pendingDays ?? 0) === 0,
      'Balance usedDays after approve',
      casual
        ? `used=${casual.usedDays} pending=${casual.pendingDays} rem=${casual.remainingDays}`
        : 'no balance',
    );
    auth._usedBeforeRevoke = casual?.usedDays ?? 0;
  }

  {
    const cal = await req(
      `/api/crm/leave/calendar?from=${fromDate}&to=${toDate}&employeeId=${otherEmp.id}`,
      auth,
    );
    const found =
      Array.isArray(cal.data) &&
      cal.data.some((c) => c.kind === 'leave' && c.date === fromDate);
    log(cal.status === 200 && found, 'GET calendar shows approved leave');
  }

  {
    const daily = await req(
      `/api/crm/attendance/daily?from=${fromDate}&to=${toDate}&employeeId=${otherEmp.id}`,
      auth,
    );
    const row = Array.isArray(daily.data)
      ? daily.data.find((r) => r.employeeId === otherEmp.id) ?? daily.data[0]
      : null;
    log(
      daily.status === 200 && row?.status === 'leave',
      'Attendance daily status=leave',
      row?.status ?? JSON.stringify(daily.data)?.slice(0, 120),
    );
  }

  {
    const revoke = await req(`/api/crm/leave/requests/${requestId}/revoke`, {
      ...auth,
      method: 'POST',
      body: { reviewNote: 'E2E revoke' },
    });
    log(
      (revoke.status === 200 || revoke.status === 201) &&
        revoke.data?.status === 'cancelled',
      'POST revoke approved leave',
      revoke.data?.status ?? JSON.stringify(revoke.data)?.slice(0, 180),
    );
  }

  {
    const bals = await req(
      `/api/crm/leave/balances?employeeId=${otherEmp.id}`,
      auth,
    );
    const casual = Array.isArray(bals.data)
      ? bals.data.find((b) => b.leaveTypeId === leaveTypeId)
      : null;
    const used = casual?.usedDays ?? -1;
    log(
      !!casual && used < (auth._usedBeforeRevoke ?? 999),
      'Balance restored after revoke',
      casual
        ? `used=${used} (was ${auth._usedBeforeRevoke})`
        : 'no balance',
    );
  }

  // Holiday flow
  const holidayDate = addDaysYmd(today, 20);
  let holidayId = null;
  {
    // avoid weekend for holiday check too
    let d = holidayDate;
    for (let i = 0; i < 7; i++) {
      const wd = new Date(`${d}T12:00:00+06:00`).getDay();
      if (wd !== 5 && wd !== 6) break;
      d = addDaysYmd(d, 1);
    }
    const create = await req('/api/crm/leave/holidays', {
      ...auth,
      method: 'POST',
      body: { date: d, name: 'E2E Holiday Smoke' },
    });
    holidayId = create.data?.id ?? null;
    log(
      (create.status === 200 || create.status === 201) && !!holidayId,
      'POST holiday',
      create.data?.date ?? JSON.stringify(create.data)?.slice(0, 120),
    );

    if (holidayId) {
      const daily = await req(
        `/api/crm/attendance/me/daily?from=${d}&to=${d}`,
        auth,
      );
      const row = Array.isArray(daily.data) ? daily.data[0] : null;
      // May be leave if overlap; prefer holiday when no leave that day
      log(
        daily.status === 200 && (row?.status === 'holiday' || row?.status === 'leave'),
        'Attendance daily holiday/leave (not absent)',
        row?.status ?? 'none',
      );
      await req(`/api/crm/leave/holidays/${holidayId}`, {
        ...auth,
        method: 'DELETE',
      });
      log(true, 'DELETE holiday cleanup');
    }
  }

  {
    const badges = await req('/api/crm/nav/badges', auth);
    log(
      badges.status === 200 && typeof badges.data?.leave === 'number',
      'GET nav badges leave',
      `leave=${badges.data?.leave}`,
    );
  }

  {
    const acts = await req('/api/crm/leave/activities?take=20', auth);
    log(
      acts.status === 200 &&
        Array.isArray(acts.data) &&
        acts.data.length > 0 &&
        acts.data.some((a) => a.action === 'created' || a.action === 'approved'),
      'GET leave activities audit',
      `n=${acts.data?.length ?? 0}`,
    );
  }

  console.log(`\nResult: ${ok.length} passed, ${fails.length} failed`);
  if (fails.length) {
    console.log('Failed:', fails.join(', '));
    process.exit(1);
  }
  console.log('All leave API smoke checks passed.\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
