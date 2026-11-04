import { ForbiddenException } from '@nestjs/common';

import {
  formatSalaryAccount,
  salaryAccountChanges,
  type SalaryAccountRow,
} from './employee-salary-account.util';
import { describeChanges, maskAccount } from './payroll-activity.service';
import { bankAdviceProblem, type BankAdviceRow } from './payroll-bank-file.util';
import { PayrollLoanService } from './payroll-loan.service';
import { parseAmount } from './payroll-pay-item-import.service';

const account: SalaryAccountRow = {
  paymentMethod: 'bank',
  bankName: 'DBBL',
  bankBranch: 'Gulshan',
  bankRoutingNumber: '090261234',
  bankAccount: '1234567890',
};

describe('maskAccount', () => {
  it('keeps only the last 4 characters', () => {
    expect(maskAccount('1234567890')).toBe('•••• 7890');
    expect(maskAccount('123')).toBe('••••');
    expect(maskAccount(null)).toBeNull();
    expect(maskAccount('')).toBeNull();
  });
});

describe('describeChanges', () => {
  it('lists only changed fields with labels', () => {
    const text = describeChanges(
      { a: 1, b: 'x' },
      { a: 2, b: 'x' },
      { a: 'Alpha', b: 'Beta' },
    );
    expect(text).toContain('Alpha');
    expect(text).not.toContain('Beta');
  });
});

describe('salaryAccountChanges', () => {
  it('returns only changed, trimmed fields', () => {
    expect(
      salaryAccountChanges({ bankName: '  DBBL ', bankBranch: 'Banani' }, account, true),
    ).toEqual({ bankBranch: 'Banani' });
  });

  it('treats a masked account sent back by the form as unchanged', () => {
    expect(salaryAccountChanges({ bankAccount: '•••• 7890' }, account, false)).toEqual({});
  });

  it('blocks changes without payroll access', () => {
    expect(() => salaryAccountChanges({ bankAccount: '999' }, account, false)).toThrow(
      ForbiddenException,
    );
  });

  it('allows a no-op save without payroll access', () => {
    expect(salaryAccountChanges({ bankName: 'DBBL' }, account, false)).toEqual({});
  });

  it('clears a field with an empty string', () => {
    expect(salaryAccountChanges({ bankBranch: ' ' }, account, true)).toEqual({
      bankBranch: null,
    });
  });
});

describe('formatSalaryAccount', () => {
  it('formats bank, wallet and cash', () => {
    expect(formatSalaryAccount(account)).toBe('DBBL, Gulshan · 1234567890');
    expect(
      formatSalaryAccount({ ...account, paymentMethod: 'bkash', bankAccount: '01712345678' }),
    ).toBe('bKash · 01712345678');
    expect(formatSalaryAccount({ ...account, paymentMethod: 'cash' })).toBe('Cash');
  });
});

describe('bankAdviceProblem', () => {
  const row: BankAdviceRow = {
    employeeCode: 'E1',
    employeeName: 'A',
    netBdt: 1000,
    ...account,
  };

  it('accepts a complete bank row', () => {
    expect(bankAdviceProblem(row)).toBe('');
  });

  it('flags missing bank details and bad routing', () => {
    expect(bankAdviceProblem({ ...row, bankName: null, bankRoutingNumber: '123' })).toBe(
      'Missing bank name, routing number',
    );
  });

  it('checks wallet numbers', () => {
    expect(bankAdviceProblem({ ...row, paymentMethod: 'bkash', bankAccount: '01712-345678' })).toBe(
      '',
    );
    expect(bankAdviceProblem({ ...row, paymentMethod: 'nagad', bankAccount: '0171234' })).toMatch(
      /11 digits/,
    );
    expect(
      bankAdviceProblem({ ...row, paymentMethod: 'rocket', bankAccount: '017123456789' }),
    ).toBe('');
  });

  it('needs a payment method; cash is always ready', () => {
    expect(bankAdviceProblem({ ...row, paymentMethod: null })).toMatch(/payment method/);
    expect(bankAdviceProblem({ ...row, paymentMethod: 'cash', bankAccount: null })).toBe('');
  });
});

describe('parseAmount', () => {
  it('reads blanks, commas, taka signs and formulas', () => {
    expect(parseAmount(null)).toBe(0);
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('1,500')).toBe(1500);
    expect(parseAmount('৳ 250.5')).toBe(250.5);
    expect(parseAmount('Tk 300')).toBe(300);
    expect(parseAmount(1200)).toBe(1200);
    expect(parseAmount({ formula: 'A1*2', result: 40 } as never)).toBe(40);
  });

  it('rejects text and negatives', () => {
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount(-5)).toBeNull();
  });
});

describe('PayrollLoanService.instalmentsForMonth', () => {
  function service(loans: unknown[]) {
    const prisma = { employeeLoan: { findMany: jest.fn().mockResolvedValue(loans) } };
    return new PayrollLoanService(prisma as never, {} as never);
  }

  it('takes the instalment, or what is left when less', async () => {
    const map = await service([
      {
        id: 'l1',
        employeeId: 'e1',
        kind: 'loan',
        principalBdt: 10000,
        instalmentBdt: 3000,
        repayments: [
          { amountBdt: 3000, yearMonth: '2026-08', source: 'payroll' },
          { amountBdt: 3000, yearMonth: '2026-09', source: 'payroll' },
          { amountBdt: 3000, yearMonth: '2026-09', source: 'cash' },
        ],
      },
      {
        id: 'l2',
        employeeId: 'e1',
        kind: 'advance',
        principalBdt: 2000,
        instalmentBdt: 2000,
        repayments: [],
      },
    ]).instalmentsForMonth('org', '2026-10');
    expect(map.get('e1')).toEqual([
      { loanId: 'l1', kind: 'loan', amountBdt: 1000 },
      { loanId: 'l2', kind: 'advance', amountBdt: 2000 },
    ]);
  });

  it("ignores this month's own payroll repayment so a draft can be regenerated", async () => {
    const map = await service([
      {
        id: 'l1',
        employeeId: 'e1',
        kind: 'loan',
        principalBdt: 3000,
        instalmentBdt: 3000,
        repayments: [{ amountBdt: 3000, yearMonth: '2026-10', source: 'payroll' }],
      },
    ]).instalmentsForMonth('org', '2026-10');
    expect(map.get('e1')?.[0]?.amountBdt).toBe(3000);
  });

  it('skips fully repaid loans', async () => {
    const map = await service([
      {
        id: 'l1',
        employeeId: 'e1',
        kind: 'loan',
        principalBdt: 1000,
        instalmentBdt: 500,
        repayments: [{ amountBdt: 1000, yearMonth: '2026-09', source: 'cash' }],
      },
    ]).instalmentsForMonth('org', '2026-10');
    expect(map.size).toBe(0);
  });
});
