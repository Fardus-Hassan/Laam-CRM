import ExcelJS from 'exceljs';
import type { PayrollPeriod } from '@laam/types';

export type BankAdviceRow = {
  employeeCode: string;
  employeeName: string;
  netBdt: number;
  paymentMethod: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankRoutingNumber: string | null;
  bankAccount: string | null;
};

type Method = 'bank' | 'bkash' | 'nagad' | 'rocket' | 'cash' | 'missing';

const METHOD_LABEL: Record<Method, string> = {
  bank: 'Bank transfer',
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  cash: 'Cash',
  missing: 'No payment method',
};

const WALLET = /^01[3-9]\d{8}$/;
const ROCKET = /^01[3-9]\d{8}\d?$/;

function methodOf(row: BankAdviceRow): Method {
  const m = row.paymentMethod;
  return m === 'bank' || m === 'bkash' || m === 'nagad' || m === 'rocket' || m === 'cash'
    ? m
    : 'missing';
}

/** What a payments officer must fix before sending; empty when the row is ready. */
export function bankAdviceProblem(row: BankAdviceRow): string {
  const method = methodOf(row);
  const account = row.bankAccount?.replace(/[\s-]/g, '') ?? '';
  switch (method) {
    case 'missing':
      return 'Set the payment method on the employee profile';
    case 'cash':
      return '';
    case 'bank': {
      const missing = [
        !row.bankName?.trim() && 'bank name',
        !account && 'account number',
        !/^\d{9}$/.test(row.bankRoutingNumber ?? '') && 'routing number',
      ].filter(Boolean);
      return missing.length ? `Missing ${missing.join(', ')}` : '';
    }
    case 'rocket':
      return ROCKET.test(account) ? '' : 'Rocket number should be 11–12 digits starting 01';
    default:
      return WALLET.test(account) ? '' : `${METHOD_LABEL[method]} number should be 11 digits starting 01`;
  }
}

const THIN = { style: 'thin' as const, color: { argb: 'FF9E9E9E' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const MONEY = '#,##0.00';

type Col = { header: string; width: number; text?: boolean; money?: boolean };

function addTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  cols: Col[],
  rows: Array<Array<string | number>>,
  totalLabelCol?: number,
): number {
  cols.forEach((c, i) => {
    ws.getColumn(i + 1).width = Math.max(ws.getColumn(i + 1).width ?? 0, c.width);
    const cell = ws.getRow(startRow).getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = BORDER;
  });
  rows.forEach((values, r) => {
    const row = ws.getRow(startRow + 1 + r);
    values.forEach((v, i) => {
      const cell = row.getCell(i + 1);
      cell.value = v;
      cell.border = BORDER;
      if (cols[i]?.text) cell.numFmt = '@';
      if (cols[i]?.money) cell.numFmt = MONEY;
    });
  });
  const totalRow = startRow + 1 + rows.length;
  const moneyIdx = cols.findIndex((c) => c.money);
  if (moneyIdx >= 0 && totalLabelCol != null) {
    const total = rows.reduce((s, r) => s + (Number(r[moneyIdx]) || 0), 0);
    const row = ws.getRow(totalRow);
    row.getCell(totalLabelCol + 1).value = 'Total';
    row.getCell(moneyIdx + 1).value = Math.round(total * 100) / 100;
    row.getCell(moneyIdx + 1).numFmt = MONEY;
    row.font = { bold: true };
  }
  return totalRow;
}

function heading(ws: ExcelJS.Worksheet, lines: string[], span: number) {
  lines.forEach((text, i) => {
    ws.mergeCells(i + 1, 1, i + 1, span);
    const cell = ws.getCell(i + 1, 1);
    cell.value = text;
    cell.font = { bold: i < 2, size: i === 0 ? 14 : 11 };
  });
}

export async function buildBankAdviceXlsx(input: {
  organizationName: string;
  period: PayrollPeriod;
  rows: BankAdviceRow[];
}): Promise<Buffer> {
  const { period } = input;
  const wb = new ExcelJS.Workbook();
  wb.creator = input.organizationName;
  wb.created = new Date();

  const groups = new Map<Method, BankAdviceRow[]>();
  for (const row of input.rows) {
    const m = methodOf(row);
    groups.set(m, [...(groups.get(m) ?? []), row]);
  }
  const order: Method[] = ['bank', 'bkash', 'nagad', 'rocket', 'cash', 'missing'];
  const problems = input.rows.filter((r) => bankAdviceProblem(r)).length;
  const title = [
    input.organizationName,
    `Salary payment advice: ${period.yearMonth}`,
    `Period ${period.periodFrom} to ${period.periodTo} · Status ${period.status}${
      period.approvedByName ? ` · Approved by ${period.approvedByName}` : ''
    }`,
  ];

  const summary = wb.addWorksheet('Summary');
  heading(summary, title, 4);
  const end = addTable(
    summary,
    5,
    [
      { header: 'Payment method', width: 22 },
      { header: 'Employees', width: 12 },
      { header: 'Amount (Tk)', width: 18, money: true },
      { header: 'Need fixing', width: 14 },
    ],
    order
      .filter((m) => groups.has(m))
      .map((m) => {
        const list = groups.get(m)!;
        return [
          METHOD_LABEL[m],
          list.length,
          list.reduce((s, r) => s + r.netBdt, 0),
          list.filter((r) => bankAdviceProblem(r)).length,
        ];
      }),
    0,
  );
  if (problems > 0) {
    const cell = summary.getCell(end + 2, 1);
    cell.value = `${problems} employee(s) have missing or wrong payment details. See the "Check" column on each sheet before sending.`;
    cell.font = { bold: true, color: { argb: 'FFC00000' } };
  }

  for (const method of order) {
    const list = groups.get(method);
    if (!list?.length) continue;
    const ws = wb.addWorksheet(METHOD_LABEL[method].slice(0, 31));
    const sorted = [...list].sort((a, b) => a.employeeName.localeCompare(b.employeeName));
    if (method === 'bank') {
      heading(ws, title, 9);
      addTable(
        ws,
        5,
        [
          { header: 'SL', width: 5 },
          { header: 'Employee ID', width: 14, text: true },
          { header: 'Account name', width: 26 },
          { header: 'Bank', width: 22 },
          { header: 'Branch', width: 18 },
          { header: 'Routing no.', width: 13, text: true },
          { header: 'Account no.', width: 22, text: true },
          { header: 'Amount (Tk)', width: 15, money: true },
          { header: 'Check', width: 34 },
        ],
        sorted.map((r, i) => [
          i + 1,
          r.employeeCode,
          r.employeeName,
          r.bankName ?? '',
          r.bankBranch ?? '',
          r.bankRoutingNumber ?? '',
          r.bankAccount ?? '',
          r.netBdt,
          bankAdviceProblem(r),
        ]),
        2,
      );
    } else if (method === 'cash' || method === 'missing') {
      heading(ws, title, 6);
      addTable(
        ws,
        5,
        [
          { header: 'SL', width: 5 },
          { header: 'Employee ID', width: 14, text: true },
          { header: 'Name', width: 26 },
          { header: 'Amount (Tk)', width: 15, money: true },
          { header: method === 'cash' ? 'Received (signature)' : 'Check', width: 34 },
        ],
        sorted.map((r, i) => [
          i + 1,
          r.employeeCode,
          r.employeeName,
          r.netBdt,
          method === 'cash' ? '' : bankAdviceProblem(r),
        ]),
        2,
      );
    } else {
      heading(ws, title, 6);
      addTable(
        ws,
        5,
        [
          { header: 'SL', width: 5 },
          { header: 'Employee ID', width: 14, text: true },
          { header: 'Name', width: 26 },
          { header: `${METHOD_LABEL[method]} number`, width: 16, text: true },
          { header: 'Amount (Tk)', width: 15, money: true },
          { header: 'Check', width: 34 },
        ],
        sorted.map((r, i) => [
          i + 1,
          r.employeeCode,
          r.employeeName,
          r.bankAccount ?? '',
          r.netBdt,
          bankAdviceProblem(r),
        ]),
        2,
      );
    }
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}
