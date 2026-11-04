import { ForbiddenException } from '@nestjs/common';
import { SALARY_PAYMENT_METHOD_LABEL, type SalaryPaymentMethod } from '@laam/types';

import { maskAccount } from './payroll-activity.service';

export type SalaryAccountRow = {
  paymentMethod: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankRoutingNumber: string | null;
  bankAccount: string | null;
};

type SalaryAccountPayload = {
  paymentMethod?: SalaryPaymentMethod | null;
  bankName?: string | null;
  bankBranch?: string | null;
  bankRoutingNumber?: string | null;
  bankAccount?: string | null;
};

const FIELDS = [
  'paymentMethod',
  'bankName',
  'bankBranch',
  'bankRoutingNumber',
  'bankAccount',
] as const;

const FIELD_LABEL: Record<(typeof FIELDS)[number], string> = {
  paymentMethod: 'Payment method',
  bankName: 'Bank',
  bankBranch: 'Branch',
  bankRoutingNumber: 'Routing number',
  bankAccount: 'Account number',
};

/**
 * Salary-account fields that actually change. A masked value sent back by a form
 * ("•••• 7890") means "unchanged". Changing anything needs payroll access.
 */
export function salaryAccountChanges(
  payload: SalaryAccountPayload,
  current: SalaryAccountRow | null,
  canEdit: boolean,
): Partial<SalaryAccountRow> {
  const out: Partial<SalaryAccountRow> = {};
  for (const field of FIELDS) {
    const raw = payload[field];
    if (raw === undefined) continue;
    const value = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') || null : raw;
    if (field === 'bankAccount' && value?.includes('•')) continue;
    if (value !== (current?.[field] ?? null)) out[field] = value;
  }
  if (Object.keys(out).length > 0 && !canEdit) {
    throw new ForbiddenException(
      'Only payroll staff can change salary account details (needs payroll access).',
    );
  }
  return out;
}

/** Audit text for a salary-account change. Account numbers stay masked. */
export function describeSalaryAccountChange(
  before: SalaryAccountRow | null,
  changes: Partial<SalaryAccountRow>,
): string {
  return (Object.keys(changes) as Array<keyof SalaryAccountRow>)
    .map((field) => {
      const show = (v: string | null | undefined) =>
        field === 'bankAccount'
          ? (maskAccount(v) ?? '—')
          : field === 'paymentMethod' && v
            ? (SALARY_PAYMENT_METHOD_LABEL[v as SalaryPaymentMethod] ?? v)
            : v || '—';
      return `${FIELD_LABEL[field]}: ${show(before?.[field])} → ${show(changes[field])}`;
    })
    .join('\n');
}

/** One line for sheets: "DBBL, Gulshan · 1234567" or "bKash · 01712…". */
export function formatSalaryAccount(row: SalaryAccountRow): string {
  const account = row.bankAccount?.trim() ?? '';
  switch (row.paymentMethod) {
    case 'cash':
      return 'Cash';
    case 'bkash':
    case 'nagad':
    case 'rocket': {
      const name = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket' }[row.paymentMethod];
      return account ? `${name} · ${account}` : name;
    }
    default: {
      const bank = [row.bankName, row.bankBranch].filter((v) => v?.trim()).join(', ');
      return [bank, account].filter(Boolean).join(' · ');
    }
  }
}
