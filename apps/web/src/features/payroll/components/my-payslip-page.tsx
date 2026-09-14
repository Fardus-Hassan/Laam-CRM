'use client';

import * as React from 'react';
import Link from 'next/link';
import type { PayrollLine } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { LeaveEmptyState } from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { PayrollAllowanceDetailsBlock } from '@/features/payroll/components/payroll-allowance-details';
import { PayrollIncentiveDetailsBlock } from '@/features/payroll/components/payroll-incentive-details';
import { parseAllowanceLines } from '@/features/payroll/lib/allowance-details';
import {
  metricTypeLabel,
  parseIncentiveDetails,
} from '@/features/payroll/lib/incentive-details';
import { downloadBrandedPdfSections } from '@/lib/export-pdf';
import { cn } from '@/lib/utils';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function MyPayslipPage() {
  const brand = useReportBrand('My payslip');
  const [lines, setLines] = React.useState<PayrollLine[]>([]);
  const [loading, setLoading] = React.useState(true);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      setLines(await payrollApi.myPayslips());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load payslips');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function printPayslip(line: PayrollLine) {
    const ym =
      typeof line.breakdown?.yearMonth === 'string'
        ? line.breakdown.yearMonth
        : 'payslip';
    const details = parseIncentiveDetails(line.breakdown ?? null);
    const allowanceRows = parseAllowanceLines(line.breakdown ?? null);
    downloadBrandedPdfSections(
      `my-payslip-${ym}`,
      [
        {
          heading: 'Payslip',
          headers: ['Item', 'Amount (BDT)'],
          rows: [
            ['Basic', line.basicBdt],
            ...(allowanceRows.length
              ? allowanceRows.map((a) => [a.name, a.amountBdt])
              : [['Allowances', line.allowancesBdt]]),
            ['KPI incentive', line.incentiveBdt],
            ['Attendance bonus', line.attendanceBonusBdt],
            ['Special bonus', line.specialBonusBdt],
            ['Deductions', line.deductionsBdt],
            ['Gross', line.grossBdt],
            ['Net', line.netBdt],
          ],
        },
        ...(details.length
          ? [
              {
                heading: 'Incentive breakdown',
                headers: [
                  'Plan / role',
                  'Team',
                  'Metric',
                  'Score',
                  'Slab',
                  'Amount',
                ],
                rows: details.map((d) => [
                  d.planName,
                  d.teamName || '',
                  metricTypeLabel(d.metricType),
                  d.actualValue,
                  d.matchedSlabLabel || '',
                  d.incentiveBdt + d.specialBonusBdt + d.attendanceBonusBdt,
                ]),
              },
            ]
          : []),
      ],
      { ...brand, title: `My payslip · ${ym}`, subtitle: line.employeeName },
    );
    toast.success('Print dialog opened — choose Save as PDF');
  }

  return (
    <PageShell
      title="My payslip"
      description="Approved and paid salary slips linked to your attendance profile."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/hr/payroll">HR payroll</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
        </div>
      }
    >
      <div className={cn('flex flex-col', ORDER_PAGE_GAP)}>
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Payslips</CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : lines.length === 0 ? (
              <LeaveEmptyState
                title="No payslips yet"
                description="You’ll see slips here after HR approves a payroll month."
              />
            ) : (
              lines.map((line) => {
                const ym =
                  typeof line.breakdown?.yearMonth === 'string'
                    ? line.breakdown.yearMonth
                    : '—';
                const status =
                  typeof line.breakdown?.periodStatus === 'string'
                    ? line.breakdown.periodStatus
                    : 'approved';
                return (
                  <div
                    key={line.id}
                    className="rounded-xl border border-border/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-lg font-semibold tabular-nums">
                          {ym}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Net pay
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-semibold tabular-nums">
                          ৳{money(line.netBdt)}
                        </p>
                        <Badge
                          variant="secondary"
                          className="mt-1 capitalize"
                        >
                          {status}
                        </Badge>
                      </div>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Gross</p>
                        <p className="font-medium tabular-nums">
                          ৳{money(line.grossBdt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Incentive
                        </p>
                        <p className="font-medium tabular-nums">
                          ৳
                          {money(
                            line.incentiveBdt +
                              line.attendanceBonusBdt +
                              line.specialBonusBdt,
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          Deductions
                        </p>
                        <p className="font-medium tabular-nums">
                          ৳{money(line.deductionsBdt)}
                        </p>
                      </div>
                    </div>
                    <PayrollAllowanceDetailsBlock line={line} />
                    <PayrollIncentiveDetailsBlock line={line} />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => printPayslip(line)}
                    >
                      PDF payslip
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
