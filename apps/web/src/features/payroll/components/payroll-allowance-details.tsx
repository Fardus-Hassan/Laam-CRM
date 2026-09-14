'use client';

import type { PayrollLine } from '@laam/types';

import { parseAllowanceLines } from '@/features/payroll/lib/allowance-details';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function PayrollAllowanceDetailsBlock({ line }: { line: PayrollLine }) {
  const details = parseAllowanceLines(line.breakdown ?? null);
  if (details.length === 0) {
    if (line.allowancesBdt <= 0) return null;
    return (
      <p className="text-xs text-muted-foreground">
        Allowances ৳{money(line.allowancesBdt)} (regenerate draft for named
        lines)
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Allowance lines
      </p>
      <ul className="space-y-1 text-sm">
        {details.map((d) => (
          <li
            key={d.allowanceTypeId || d.name}
            className="flex items-center justify-between gap-3 rounded-md border border-border/50 px-2.5 py-1.5"
          >
            <span>{d.name}</span>
            <span className="tabular-nums font-medium">৳{money(d.amountBdt)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
