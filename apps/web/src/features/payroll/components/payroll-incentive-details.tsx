'use client';

import type { PayrollLine } from '@laam/types';

import {
  metricTypeLabel,
  parseIncentiveDetails,
} from '@/features/payroll/lib/incentive-details';
import { cn } from '@/lib/utils';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function PayrollIncentiveDetailsBlock({
  line,
  className,
}: {
  line: PayrollLine;
  className?: string;
}) {
  const details = parseIncentiveDetails(line.breakdown ?? null);
  if (!details.length) return null;

  return (
    <div className={cn('space-y-2', className)}>
      <p className="text-sm font-medium">Incentive breakdown</p>
      <p className="text-xs text-muted-foreground">
        Why this employee earned incentive (from approved KPI run).
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 font-medium">Plan / role</th>
              <th className="py-2 pr-3 font-medium">Metric</th>
              <th className="py-2 pr-3 font-medium">Score</th>
              <th className="py-2 pr-3 font-medium">Slab</th>
              <th className="py-2 pr-3 font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {details.map((d, i) => {
              const amount =
                d.incentiveBdt + d.specialBonusBdt + d.attendanceBonusBdt;
              return (
                <tr key={`${d.planName}-${i}`} className="border-b border-border/60">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{d.planName}</div>
                    {d.teamName ? (
                      <div className="text-xs text-muted-foreground">
                        {d.teamName}
                      </div>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    {metricTypeLabel(d.metricType)}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{d.actualValue}</td>
                  <td className="py-2 pr-3 text-muted-foreground">
                    {d.matchedSlabLabel || '—'}
                  </td>
                  <td className="py-2 pr-3 font-medium tabular-nums">
                    ৳{money(amount)}
                    {(d.specialBonusBdt > 0 || d.attendanceBonusBdt > 0) && (
                      <div className="text-[11px] font-normal text-muted-foreground">
                        {d.incentiveBdt > 0
                          ? `KPI ৳${money(d.incentiveBdt)}`
                          : null}
                        {d.specialBonusBdt > 0
                          ? ` · Special ৳${money(d.specialBonusBdt)}`
                          : null}
                        {d.attendanceBonusBdt > 0
                          ? ` · Attendance ৳${money(d.attendanceBonusBdt)}`
                          : null}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
