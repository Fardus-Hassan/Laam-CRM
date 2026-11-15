import type { PayrollLine, PayrollPeriod } from '@laam/types';
import ExcelJS from 'exceljs';

import {
  calcPayItems,
  withPayItems,
  type PayItemRule,
  type PayrollLineCalcResult,
} from './payroll-line-calc.util';
import { buildSalarySheetXlsx, jobDuration } from './payroll-salary-sheet.util';

const rule = (r: Partial<PayItemRule> & Pick<PayItemRule, 'typeId' | 'kind'>): PayItemRule => ({
  name: r.typeId,
  calcMode: 'manual',
  value: 0,
  minEarningsBdt: 0,
  ...r,
});

describe('pay items', () => {
  it('uses manual amounts, percent of basic/gross and fixed amounts', () => {
    const items = calcPayItems({
      rules: [
        rule({ typeId: 'mobile', kind: 'earning' }),
        rule({ typeId: 'tax', kind: 'deduction' }),
        rule({ typeId: 'pf', kind: 'deduction', calcMode: 'percent_basic', value: 5 }),
        rule({ typeId: 'welfare', kind: 'deduction', calcMode: 'percent_gross', value: 1 }),
        rule({ typeId: 'stamp', kind: 'deduction', calcMode: 'fixed', value: 10, minEarningsBdt: 400 }),
      ],
      manualBdt: { mobile: 500, tax: 0 },
      basicBdt: 10_000,
      allowancesBdt: 5_000,
      earningsBeforeItemsBdt: 15_000,
    });
    expect(items).toEqual([
      { typeId: 'mobile', name: 'mobile', kind: 'earning', amountBdt: 500 },
      { typeId: 'pf', name: 'pf', kind: 'deduction', amountBdt: 500 },
      { typeId: 'welfare', name: 'welfare', kind: 'deduction', amountBdt: 150 },
      { typeId: 'stamp', name: 'stamp', kind: 'deduction', amountBdt: 10 },
    ]);
  });

  it('gates a fixed deduction on earnings including earning items', () => {
    const rules = [
      rule({ typeId: 'arrear', kind: 'earning' }),
      rule({ typeId: 'stamp', kind: 'deduction', calcMode: 'fixed', value: 10, minEarningsBdt: 400 }),
    ];
    const base = { rules, basicBdt: 0, allowancesBdt: 0, earningsBeforeItemsBdt: 300 };
    expect(calcPayItems({ ...base, manualBdt: {} })).toEqual([]);
    expect(calcPayItems({ ...base, manualBdt: { arrear: 150 } }).map((i) => i.typeId)).toEqual([
      'arrear',
      'stamp',
    ]);
  });

  it('folds items into gross, deductions and net', () => {
    const base = { grossBdt: 20_000, deductionsBdt: 1_000, netBdt: 19_000 } as PayrollLineCalcResult;
    const out = withPayItems(base, [
      { typeId: 'a', name: 'TA/DA', kind: 'earning', amountBdt: 700 },
      { typeId: 'b', name: 'Loan', kind: 'deduction', amountBdt: 2_000 },
    ]);
    expect(out).toMatchObject({
      otherEarningsBdt: 700,
      otherDeductionsBdt: 2_000,
      grossBdt: 20_700,
      deductionsBdt: 3_000,
      netBdt: 17_700,
    });
  });
});

describe('salary sheet', () => {
  it('works out job duration as of period end', () => {
    expect(jobDuration('2025-07-26', '2026-10-25')).toBe('1Y 2M 29D');
    expect(jobDuration('2026-01-01', '2026-10-15')).toBe('0Y 9M 14D');
    expect(jobDuration('2026-10-20', '2026-10-25')).toBe('0Y 0M 5D');
    expect(jobDuration(null, '2026-10-25')).toBe('');
  });

  it('adds a column per allowance and pay item, skipping unused inactive ones', async () => {
    const line = {
      id: 'l1',
      employeeId: 'e1',
      employeeName: 'Rahim',
      employeeCode: 'EMP-1',
      department: 'Sales',
      basicBdt: 10_000,
      allowancesBdt: 5_000,
      incentiveBdt: 0,
      attendanceBonusBdt: 0,
      specialBonusBdt: 0,
      absentDays: 1,
      unpaidLeaveDays: 0,
      lateCount: 0,
      earlyLeaveCount: 0,
      expectedWorkingDays: 26,
      absentDeductionBdt: 385,
      unpaidLeaveDeductionBdt: 0,
      latePenaltyBdt: 0,
      payItems: [{ typeId: 'tada', name: 'TA/DA', kind: 'earning', amountBdt: 600 }],
      grossBdt: 15_600,
      deductionsBdt: 385,
      netBdt: 15_215,
      breakdown: { allowances: [{ allowanceTypeId: 'house', amountBdt: 5_000 }] },
    } as PayrollLine;
    const buffer = await buildSalarySheetXlsx({
      organizationName: 'Laam',
      period: {
        yearMonth: '2026-10',
        periodFrom: '2026-09-26',
        periodTo: '2026-10-25',
        status: 'draft',
        totalNetBdt: 15_215,
      } as PayrollPeriod,
      lines: [line],
      employees: new Map([['e1', { designation: 'Executive', joiningDate: '2025-01-01', bankAccount: '123' }]]),
      allowanceTypes: [
        { id: 'house', name: 'House Rent', isActive: true },
        { id: 'old', name: 'Old Allowance', isActive: false },
      ],
      earningItemTypes: [{ id: 'tada', name: 'TA/DA', isActive: true }],
      deductionItemTypes: [{ id: 'loan', name: 'Loan', isActive: true }],
      signatures: [{ label: 'Prepared By', name: 'HR', title: 'Officer' }],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as never);
    const ws = wb.getWorksheet('Salary Sheet')!;
    const headers = (ws.getRow(6).values as unknown[]).filter(Boolean);
    expect(headers).toEqual(expect.arrayContaining(['House Rent', 'TA/DA', 'Loan', 'Net Payable', 'Bank Account']));
    expect(headers).not.toContain('Old Allowance');
    const col = (name: string) => headers.indexOf(name) + 1;
    expect(ws.getRow(7).getCell(col('TA/DA')).value).toBe(600);
    expect(ws.getRow(7).getCell(col('Net Payable')).value).toBe(15_215);
    expect(ws.getRow(8).getCell(col('Net Payable')).value).toBe(15_215);
  });
});
