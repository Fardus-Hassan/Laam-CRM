/**
 * Local demo only. Fills the Laam Demo attendance sheet for one month
 * with realistic check-in times, leave, a holiday, and staff profiles.
 *
 *   node apps/api/scripts/seed-demo-attendance-month.cjs 2026-12
 */
const { PrismaClient } = require('@prisma/client');

const ORG_ID = '7fd1b132-b29a-463b-a3bd-6258d5f42470';
const ADMIN_USER_ID = '66bc7ce4-3417-45c1-b9b8-dd4efb5b9e88';
const MONTH = process.argv[2] || '2026-12';
const MARKER = `demo-attendance-${MONTH}`;

const TEAM_NAMES = {
  'A2Z Team 1787657872877': 'Accounts Team',
  'A2Z Team 1787657937606': 'Sales Team',
  'A2Z Team 1787658023308': 'Customer Care Team',
  'A2Z Team 1787658106464': 'Field Sales Team',
  'A2Z Team 1787658187049': 'Operations Team',
  'Seed KPI Team 1787574106562': 'KPI Team',
  'Dashboard Local Team': 'Support Team',
};

const PROFILES = {
  '1003': { name: 'Tanvir Ahmed', code: 'EMP-1003', designation: 'Sales Executive', department: 'Sales', joiningDate: '2025-03-12' },
  '1004': { name: 'Farhana Islam', code: 'EMP-1004', designation: 'Sales Executive', department: 'Sales', joiningDate: '2025-04-02' },
  '1001': { name: 'Ayesha Akter', code: 'EMP-1001', designation: 'Senior Agent', department: 'Sales', joiningDate: '2024-06-15' },
  '8090': { name: 'Mahmudul Hasan', code: 'EMP-8090', designation: 'Operations Executive', department: 'Operations', joiningDate: '2023-11-01' },
  '8703': { name: 'Sharmin Akter', code: 'EMP-8703', designation: 'HR Executive', department: 'HR', joiningDate: '2024-08-18' },
  '8560': { name: 'Sadia Rahman', code: 'EMP-8560', designation: 'Operations Executive', department: 'Operations', joiningDate: '2022-08-08' },
  '1005': { name: 'E2E Leave Manager', code: 'EMP-1005', designation: 'Leave Manager', department: 'HR', joiningDate: '2023-02-01' },
  '9001': { name: 'E2E Rafi', code: 'E2E-001', designation: 'Admin', department: 'Operations', joiningDate: '2024-01-01' },
  '1008': { name: 'Fardus Hassan', code: 'EMP-1008', designation: 'Managing Director', department: 'Operations', joiningDate: '2021-01-10' },
  '1007': { name: 'Kamal Hossain', code: 'EMP-1007', designation: 'Team Lead', department: 'Sales', joiningDate: '2022-05-16' },
  '1006': { name: 'Nayeem Islam', code: 'EMP-1006', designation: 'Sales Executive', department: 'Sales', joiningDate: '2024-09-01' },
  '1013': { name: 'Imran Hossain', code: 'EMP-1013', designation: 'Support Executive', department: 'Customer Care', joiningDate: '2025-01-20' },
  '1009': { name: 'Rakibul Hasan', code: 'EMP-1009', designation: 'Logistics Executive', department: 'Logistics', joiningDate: '2024-07-07' },
  '1010': { name: 'Jannatul Ferdous', code: 'EMP-1010', designation: 'Sales Executive', department: 'Sales', joiningDate: '2024-10-14' },
  '1011': { name: 'Sabbir Rahman', code: 'EMP-1011', designation: 'Telesales Executive', department: 'Sales', joiningDate: '2025-02-03' },
  '1014': { name: 'Mitu Akter', code: 'EMP-1014', designation: 'Support Executive', department: 'Customer Care', joiningDate: '2025-06-11' },
  '1015': { name: 'Nusrat Jahan', code: 'EMP-1015', designation: 'Support Executive', department: 'Customer Care', joiningDate: '2025-06-18' },
  '1002': { name: 'Rafiul Islam', code: 'EMP-1002', designation: 'Support Agent', department: 'Customer Care', joiningDate: '2025-01-10' },
  '1012': { name: 'Rubel Mia', code: 'EMP-1012', designation: 'Sales Executive', department: 'Sales', joiningDate: '2024-12-01' },
  'p130021': { name: 'Mehedi Hasan', code: 'EMP-130021', designation: 'Executive', department: 'Sales', joiningDate: '2024-02-01' },
};

const DEPARTMENTS = ['Sales', 'Operations', 'Customer Care', 'Logistics', 'HR', 'Accounts'];
const DESIGNATIONS = [
  'Sales Executive',
  'Senior Agent',
  'Support Agent',
  'Support Executive',
  'Operations Executive',
  'Logistics Executive',
  'Telesales Executive',
  'HR Executive',
  'Team Lead',
  'Admin',
  'Executive',
  'Leave Manager',
  'Managing Director',
];

function daysInMonth(ym) {
  const [year, month] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: last }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
}

function weekday(ymd) {
  return new Date(`${ymd}T12:00:00+06:00`).getDay();
}

function hash(text) {
  let n = 2166136261;
  for (const ch of text) {
    n ^= ch.charCodeAt(0);
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}

function slugify(label) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function ensureOption(prisma, kind, label, sortOrder) {
  const slug = slugify(label);
  await prisma.hrOrgOption.upsert({
    where: { organizationId_kind_slug: { organizationId: ORG_ID, kind, slug } },
    create: { organizationId: ORG_ID, kind, label, slug, sortOrder, isActive: true },
    update: { label, isActive: true },
  });
}

async function main() {
  const prisma = new PrismaClient();
  const dates = daysInMonth(MONTH);
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  try {
    for (const [from, to] of Object.entries(TEAM_NAMES)) {
      await prisma.team.updateMany({
        where: { organizationId: ORG_ID, name: from },
        data: { name: to },
      });
    }

    await prisma.hrOrgOption.updateMany({
      where: { organizationId: ORG_ID, kind: 'department', label: 'hi' },
      data: { isActive: false },
    });
    for (const [index, label] of DEPARTMENTS.entries()) {
      await ensureOption(prisma, 'department', label, index + 1);
    }
    for (const [index, label] of DESIGNATIONS.entries()) {
      await ensureOption(prisma, 'designation', label, index + 1);
    }

    const employees = await prisma.attendanceEmployee.findMany({
      where: { organizationId: ORG_ID, isActive: true },
    });
    for (const employee of employees) {
      const profile = PROFILES[employee.devicePin];
      if (!profile) continue;
      await prisma.attendanceEmployee.update({
        where: { id: employee.id },
        data: {
          name: profile.name,
          employeeCode: profile.code,
          designation: profile.designation,
          department: profile.department,
          joiningDate: profile.joiningDate,
        },
      });
    }

    const holidayDate = `${MONTH}-16`;
    if (dates.includes(holidayDate)) {
      await prisma.orgHoliday.upsert({
        where: { organizationId_date: { organizationId: ORG_ID, date: holidayDate } },
        create: { organizationId: ORG_ID, date: holidayDate, name: 'Victory Day' },
        update: { name: 'Victory Day' },
      });
    }

    const types = await prisma.leaveType.findMany({ where: { organizationId: ORG_ID } });
    const typeByCode = Object.fromEntries(types.map((row) => [row.code, row]));
    const refreshed = await prisma.attendanceEmployee.findMany({
      where: { organizationId: ORG_ID, isActive: true },
    });
    const byPin = Object.fromEntries(refreshed.map((row) => [row.devicePin, row]));

    await prisma.leaveRequest.deleteMany({
      where: { organizationId: ORG_ID, reason: { startsWith: MARKER } },
    });

    const leaves = [
      { pin: '1001', code: 'casual', from: `${MONTH}-08`, to: `${MONTH}-08`, dayPart: 'full', days: 1 },
      { pin: '1002', code: 'casual', from: `${MONTH}-07`, to: `${MONTH}-07`, dayPart: 'am', days: 0.5 },
      { pin: '1009', code: 'sick', from: `${MONTH}-21`, to: `${MONTH}-22`, dayPart: 'full', days: 2 },
      { pin: '1010', code: 'annual', from: `${MONTH}-14`, to: `${MONTH}-14`, dayPart: 'full', days: 1 },
      { pin: '1014', code: 'lwp', from: `${MONTH}-03`, to: `${MONTH}-03`, dayPart: 'full', days: 1 },
      { pin: '1015', code: 'sick', from: `${MONTH}-09`, to: `${MONTH}-09`, dayPart: 'pm', days: 0.5 },
    ].filter((row) => dates.includes(row.from) && dates.includes(row.to) && byPin[row.pin] && typeByCode[row.code]);

    const leaveDays = new Map();
    for (const leave of leaves) {
      const employee = byPin[leave.pin];
      const type = typeByCode[leave.code];
      const created = await prisma.leaveRequest.create({
        data: {
          organizationId: ORG_ID,
          employeeId: employee.id,
          leaveTypeId: type.id,
          requestedByUserId: ADMIN_USER_ID,
          fromDate: leave.from,
          toDate: leave.to,
          dayPart: leave.dayPart,
          days: leave.days,
          reason: `${MARKER} ${type.name}`,
          reasonKind: 'planned',
          status: 'approved',
          reviewedByUserId: ADMIN_USER_ID,
          reviewedAt: new Date(),
          allocations: {
            create: { leaveTypeId: type.id, days: leave.days, sortOrder: 0 },
          },
        },
      });
      const span = dates.filter((date) => date >= leave.from && date <= leave.to);
      for (const date of span) {
        leaveDays.set(`${leave.pin}|${date}`, leave.dayPart);
      }
      void created;
    }

    const device = await prisma.attendanceDevice.findFirst({
      where: { organizationId: ORG_ID, enabled: true },
    });
    await prisma.attendancePunch.deleteMany({
      where: { organizationId: ORG_ID, rawLine: MARKER },
    });

    const punches = [];
    for (const employee of refreshed) {
      for (const date of dates) {
        if (date > today) continue;
        const day = weekday(date);
        if (day === 5 || day === 6 || date === holidayDate) continue;
        const leavePart = leaveDays.get(`${employee.devicePin}|${date}`);
        if (leavePart === 'full') continue;
        const roll = hash(`${employee.devicePin}|${date}`) % 100;
        if (!leavePart && roll < 6) continue;
        const late = !leavePart && roll >= 6 && roll < 16;
        const inMinute = late ? 16 + (roll % 28) : roll % 12;
        const inHour = leavePart === 'am' ? 14 : 10;
        const inMin = leavePart === 'am' ? 2 + (roll % 10) : inMinute;
        const outMinute = 2 + (roll % 16);
        punches.push({
          organizationId: ORG_ID,
          deviceId: device?.id ?? null,
          serialNumber: device?.serialNumber ?? 'MANUAL',
          devicePin: employee.devicePin,
          employeeId: employee.id,
          punchedAt: new Date(`${date}T${String(inHour).padStart(2, '0')}:${String(inMin).padStart(2, '0')}:00+06:00`),
          rawLine: MARKER,
        });
        if (leavePart !== 'pm') {
          punches.push({
            organizationId: ORG_ID,
            deviceId: device?.id ?? null,
            serialNumber: device?.serialNumber ?? 'MANUAL',
            devicePin: employee.devicePin,
            employeeId: employee.id,
            punchedAt: new Date(`${date}T19:${String(outMinute).padStart(2, '0')}:00+06:00`),
            rawLine: MARKER,
          });
        } else {
          punches.push({
            organizationId: ORG_ID,
            deviceId: device?.id ?? null,
            serialNumber: device?.serialNumber ?? 'MANUAL',
            devicePin: employee.devicePin,
            employeeId: employee.id,
            punchedAt: new Date(`${date}T13:${String(10 + (roll % 15)).padStart(2, '0')}:00+06:00`),
            rawLine: MARKER,
          });
        }
      }
    }

    if (punches.length) await prisma.attendancePunch.createMany({ data: punches });
    console.log(`Seeded ${punches.length} punches and ${leaves.length} leave rows for ${MONTH}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
