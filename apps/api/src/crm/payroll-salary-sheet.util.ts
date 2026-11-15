import ExcelJS from 'exceljs';
import type {
  PayrollLine,
  PayrollPeriod,
  SalarySheetSignature,
} from '@laam/types';

export type SalarySheetEmployee = {
  designation: string | null;
  joiningDate: string | null;
  bankAccount: string | null;
};

export type SalarySheetColumnType = { id: string; name: string; isActive: boolean };

export type SalarySheetInput = {
  organizationName: string;
  period: PayrollPeriod;
  lines: PayrollLine[];
  employees: Map<string, SalarySheetEmployee>;
  allowanceTypes: SalarySheetColumnType[];
  earningItemTypes: SalarySheetColumnType[];
  deductionItemTypes: SalarySheetColumnType[];
  signatures: SalarySheetSignature[];
};

type Group = 'employee' | 'attendance' | 'earnings' | 'deductions' | 'net';

type Column = {
  group: Group;
  header: string;
  width: number;
  format?: 'money' | 'days' | 'text';
  total?: boolean;
  value: (line: PayrollLine, index: number) => string | number | null;
};

const GROUP_LABEL: Record<Group, string> = {
  employee: 'Employee Information',
  attendance: 'Attendance',
  earnings: 'Earnings',
  deductions: 'Deductions',
  net: 'Payable',
};

const GROUP_FILL: Record<Group, string> = {
  employee: 'FFD9E1F2',
  attendance: 'FFFFF2CC',
  earnings: 'FFE2EFDA',
  deductions: 'FFFCE4D6',
  net: 'FFDDEBF7',
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function monthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${y}`;
}

function formatYmd(ymd: string | null | undefined): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(ymd)) return '';
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')}-${MONTHS[m - 1].slice(0, 3)}-${y}`;
}

/** "0Y 9M 14D" from joining date to the end of the pay period. */
export function jobDuration(joiningDate: string | null, asOf: string): string {
  if (!joiningDate || !/^\d{4}-\d{2}-\d{2}/.test(joiningDate) || joiningDate > asOf) {
    return '';
  }
  const [jy, jm, jd] = joiningDate.slice(0, 10).split('-').map(Number);
  const [ay, am, ad] = asOf.slice(0, 10).split('-').map(Number);
  let years = ay - jy;
  let months = am - jm;
  let days = ad - jd;
  if (days < 0) {
    months -= 1;
    // Days in the month before `asOf` (JS Date day 0 = last day of previous month).
    days += new Date(Date.UTC(ay, am - 1, 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return '';
  return `${years}Y ${months}M ${days}D`;
}

function breakdownOf(line: PayrollLine): Record<string, unknown> {
  return line.breakdown && typeof line.breakdown === 'object' ? line.breakdown : {};
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function allowanceAmount(line: PayrollLine, typeId: string): number {
  const list = breakdownOf(line).allowances;
  if (!Array.isArray(list)) return 0;
  return list.reduce((sum, a) => {
    const row = a as { allowanceTypeId?: unknown; amountBdt?: unknown };
    return row.allowanceTypeId === typeId ? sum + num(row.amountBdt) : sum;
  }, 0);
}

function payItemAmount(line: PayrollLine, typeId: string): number {
  return (line.payItems ?? [])
    .filter((p) => p.typeId === typeId)
    .reduce((sum, p) => sum + p.amountBdt, 0);
}

type IncentiveDetail = {
  planName?: string;
  teamName?: string | null;
  actualValue?: number;
  matchedSlabLabel?: string | null;
};

function incentiveDetails(line: PayrollLine): IncentiveDetail[] {
  const raw = breakdownOf(line).incentiveDetails;
  return Array.isArray(raw) ? (raw as IncentiveDetail[]) : [];
}

/**
 * Columns follow the org's data: every allowance type and pay item gets its own
 * column, and optional columns appear only when some line uses them.
 */
function buildColumns(input: SalarySheetInput): Column[] {
  const { lines, employees, period } = input;
  const used = (pick: (l: PayrollLine) => number) => lines.some((l) => pick(l) !== 0);
  const periodEnd = period.periodTo ?? `${period.yearMonth}-28`;
  const emp = (l: PayrollLine) => employees.get(l.employeeId);
  const anyIncentiveDetail = lines.some((l) => incentiveDetails(l).length > 0);

  const cols: Column[] = [
    { group: 'employee', header: 'SL', width: 5, value: (_l, i) => i + 1 },
    { group: 'employee', header: 'Employee ID', width: 13, format: 'text', value: (l) => l.employeeCode ?? '' },
    { group: 'employee', header: 'Name', width: 24, format: 'text', value: (l) => l.employeeName },
    { group: 'employee', header: 'Designation', width: 20, format: 'text', value: (l) => emp(l)?.designation ?? '' },
    {
      group: 'employee',
      header: anyIncentiveDetail ? 'Team / Department' : 'Department',
      width: 18,
      format: 'text',
      value: (l) => incentiveDetails(l).find((d) => d.teamName)?.teamName ?? l.department ?? '',
    },
    { group: 'employee', header: 'Joining Date', width: 13, format: 'text', value: (l) => formatYmd(emp(l)?.joiningDate) },
    { group: 'employee', header: 'Job Duration', width: 14, format: 'text', value: (l) => jobDuration(emp(l)?.joiningDate ?? null, periodEnd) },

    { group: 'attendance', header: 'Working Days', width: 9, format: 'days', value: (l) => l.expectedWorkingDays },
    { group: 'attendance', header: 'Present', width: 9, format: 'days', value: (l) => num(breakdownOf(l).presentDays) },
    { group: 'attendance', header: 'Absent', width: 9, format: 'days', value: (l) => l.absentDays },
    { group: 'attendance', header: 'Leave', width: 9, format: 'days', value: (l) => num(breakdownOf(l).leaveDays) },
    { group: 'attendance', header: 'Unpaid Leave', width: 9, format: 'days', value: (l) => l.unpaidLeaveDays },
    { group: 'attendance', header: 'Half Day', width: 9, format: 'days', value: (l) => num(breakdownOf(l).halfDayAbsentDays) },
    { group: 'attendance', header: 'Late', width: 8, format: 'days', value: (l) => l.lateCount },
  ];
  if (used((l) => l.earlyLeaveCount)) {
    cols.push({ group: 'attendance', header: 'Early Leave', width: 9, format: 'days', value: (l) => l.earlyLeaveCount });
  }
  if (used((l) => l.notEmployedDays ?? 0)) {
    cols.push({ group: 'attendance', header: 'Not Employed Days', width: 10, format: 'days', value: (l) => l.notEmployedDays ?? 0 });
  }
  if (used((l) => l.overtimeMinutes ?? 0)) {
    cols.push({
      group: 'attendance',
      header: 'OT Hours',
      width: 9,
      format: 'days',
      value: (l) => Math.round(((l.overtimeMinutes ?? 0) / 60) * 100) / 100,
    });
  }
  if (anyIncentiveDetail) {
    cols.push({
      group: 'attendance',
      header: 'Target Achieved',
      width: 22,
      format: 'text',
      value: (l) =>
        incentiveDetails(l)
          .map((d) =>
            [d.planName, d.actualValue != null ? String(d.actualValue) : '', d.matchedSlabLabel ? `(${d.matchedSlabLabel})` : '']
              .filter(Boolean)
              .join(' '),
          )
          .join('; '),
    });
  }

  cols.push(
    { group: 'earnings', header: 'Gross (Monthly)', width: 13, format: 'money', total: true, value: (l) => l.basicBdt + l.allowancesBdt },
    { group: 'earnings', header: 'Basic', width: 12, format: 'money', total: true, value: (l) => l.basicBdt },
  );
  for (const t of input.allowanceTypes) {
    if (!t.isActive && !used((l) => allowanceAmount(l, t.id))) continue;
    cols.push({ group: 'earnings', header: t.name, width: 12, format: 'money', total: true, value: (l) => allowanceAmount(l, t.id) });
  }
  cols.push({ group: 'earnings', header: 'Incentive', width: 12, format: 'money', total: true, value: (l) => l.incentiveBdt });
  if (used((l) => l.attendanceBonusBdt)) {
    cols.push({ group: 'earnings', header: 'Attendance Bonus', width: 12, format: 'money', total: true, value: (l) => l.attendanceBonusBdt });
  }
  if (used((l) => l.specialBonusBdt)) {
    cols.push({ group: 'earnings', header: 'Bonus', width: 12, format: 'money', total: true, value: (l) => l.specialBonusBdt });
  }
  if (used((l) => l.overtimePayBdt ?? 0)) {
    cols.push({ group: 'earnings', header: 'OT', width: 12, format: 'money', total: true, value: (l) => l.overtimePayBdt ?? 0 });
  }
  for (const t of input.earningItemTypes) {
    if (!t.isActive && !used((l) => payItemAmount(l, t.id))) continue;
    cols.push({ group: 'earnings', header: t.name, width: 12, format: 'money', total: true, value: (l) => payItemAmount(l, t.id) });
  }
  cols.push({ group: 'earnings', header: 'Total Earnings', width: 14, format: 'money', total: true, value: (l) => l.grossBdt });

  cols.push(
    { group: 'deductions', header: 'Absent', width: 12, format: 'money', total: true, value: (l) => l.absentDeductionBdt },
    { group: 'deductions', header: 'Unpaid Leave', width: 12, format: 'money', total: true, value: (l) => l.unpaidLeaveDeductionBdt },
    { group: 'deductions', header: 'Late', width: 12, format: 'money', total: true, value: (l) => l.latePenaltyBdt },
  );
  if (used((l) => l.earlyLeaveDeductionBdt ?? 0)) {
    cols.push({ group: 'deductions', header: 'Early Leave', width: 12, format: 'money', total: true, value: (l) => l.earlyLeaveDeductionBdt ?? 0 });
  }
  if (used((l) => l.notEmployedDeductionBdt ?? 0)) {
    cols.push({ group: 'deductions', header: 'Not Employed', width: 12, format: 'money', total: true, value: (l) => l.notEmployedDeductionBdt ?? 0 });
  }
  cols.push({
    group: 'deductions',
    header: 'Product Price Collection',
    width: 13,
    format: 'money',
    total: true,
    value: (l) => l.productPurchaseDeductionBdt ?? 0,
  });
  for (const t of input.deductionItemTypes) {
    if (!t.isActive && !used((l) => payItemAmount(l, t.id))) continue;
    cols.push({ group: 'deductions', header: t.name, width: 12, format: 'money', total: true, value: (l) => payItemAmount(l, t.id) });
  }
  cols.push(
    { group: 'deductions', header: 'Total Deductions', width: 14, format: 'money', total: true, value: (l) => l.deductionsBdt },
    { group: 'net', header: 'Net Payable', width: 14, format: 'money', total: true, value: (l) => l.netBdt },
    { group: 'net', header: 'Bank Account', width: 20, format: 'text', value: (l) => emp(l)?.bankAccount ?? '' },
  );
  return cols;
}

const THIN = { style: 'thin' as const, color: { argb: 'FF9E9E9E' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

export async function buildSalarySheetXlsx(input: SalarySheetInput): Promise<Buffer> {
  const { period, lines } = input;
  const cols = buildColumns(input);
  const lastCol = cols.length;

  const wb = new ExcelJS.Workbook();
  wb.creator = input.organizationName;
  wb.created = new Date();
  const ws = wb.addWorksheet('Salary Sheet', {
    pageSetup: { orientation: 'landscape', paperSize: 5, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', xSplit: 3, ySplit: 6 }],
  });
  cols.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
  });

  const title = (row: number, text: string, size: number, bold = true) => {
    ws.mergeCells(row, 1, row, lastCol);
    const cell = ws.getCell(row, 1);
    cell.value = text;
    cell.font = { bold, size };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  };
  const range =
    period.periodFrom && period.periodTo
      ? `${formatYmd(period.periodFrom)} to ${formatYmd(period.periodTo)}`
      : monthLabel(period.yearMonth);
  title(1, input.organizationName, 16);
  title(2, `Salary Sheet: ${monthLabel(period.yearMonth)}`, 13);
  title(
    3,
    `Period ${range}  |  Status: ${period.status}  |  Employees: ${lines.length}  |  Total net payable: Tk ${Math.round(period.totalNetBdt).toLocaleString('en-US')}`,
    10,
    false,
  );

  const groupRow = 5;
  const headerRow = 6;
  let start = 0;
  while (start < cols.length) {
    const group = cols[start].group;
    let end = start;
    while (end + 1 < cols.length && cols[end + 1].group === group) end += 1;
    if (end > start) ws.mergeCells(groupRow, start + 1, groupRow, end + 1);
    const cell = ws.getCell(groupRow, start + 1);
    cell.value = GROUP_LABEL[group];
    for (let c = start; c <= end; c += 1) {
      const g = ws.getCell(groupRow, c + 1);
      g.font = { bold: true };
      g.alignment = { horizontal: 'center', vertical: 'middle' };
      g.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP_FILL[group] } };
      g.border = BORDER;
    }
    start = end + 1;
  }

  const header = ws.getRow(headerRow);
  header.height = 32;
  cols.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, size: 9 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GROUP_FILL[c.group] } };
    cell.border = BORDER;
  });

  const totals = cols.map(() => 0);
  lines.forEach((line, idx) => {
    const row = ws.getRow(headerRow + 1 + idx);
    cols.forEach((c, i) => {
      const raw = c.value(line, idx);
      const cell = row.getCell(i + 1);
      // Blank empty/zero cells — never show "-" for missing data.
      let v: string | number | null = raw === '' || raw == null ? null : raw;
      if (typeof v === 'number' && v === 0 && (c.format === 'days' || c.format === 'money')) {
        v = null;
      }
      cell.value = v;
      cell.border = BORDER;
      cell.font = { size: 9 };
      if (c.format === 'money' && v != null) {
        // Positive; negative red; zero section left empty (blank).
        cell.numFmt = '#,##0;[Red]-#,##0;';
      }
      if (c.format === 'days' && v != null) {
        // Whole numbers as "24" (no trailing dot); fractions only when needed.
        cell.numFmt = Number.isInteger(v) ? '0' : '#0.##';
      }
      if (c.format === 'text') cell.alignment = { vertical: 'middle' };
      if (c.total && typeof raw === 'number') totals[i] += raw;
    });
  });

  const totalRowNo = headerRow + 1 + lines.length;
  const totalRow = ws.getRow(totalRowNo);
  const nameColIdx = cols.findIndex((c) => c.header === 'Name');
  totalRow.getCell(nameColIdx + 1).value = 'Total';
  cols.forEach((c, i) => {
    const cell = totalRow.getCell(i + 1);
    if (c.total) {
      const sum = Math.round(totals[i] * 100) / 100;
      cell.value = sum === 0 ? null : sum;
      if (sum !== 0) cell.numFmt = '#,##0;[Red]-#,##0;';
    }
    cell.font = { bold: true, size: 9 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
    cell.border = BORDER;
  });

  const signatures = input.signatures.filter((s) => s.label.trim());
  if (signatures.length > 0) {
    const lineRow = totalRowNo + 5;
    const slot = Math.max(1, Math.floor(lastCol / signatures.length));
    signatures.forEach((s, i) => {
      const from = i * slot + 1;
      const to = i === signatures.length - 1 ? lastCol : from + slot - 1;
      const put = (offset: number, text: string, bold = false) => {
        if (to > from) ws.mergeCells(lineRow + offset, from, lineRow + offset, to);
        const cell = ws.getCell(lineRow + offset, from);
        cell.value = text;
        cell.font = { bold, size: 10 };
        cell.alignment = { horizontal: 'center' };
      };
      put(0, '______________________');
      put(1, s.label, true);
      if (s.name.trim()) put(2, s.name.trim());
      if (s.title.trim()) put(3, s.title.trim());
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}
