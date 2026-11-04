'use client';

import * as React from 'react';
import Link from 'next/link';
import type { PayrollLine } from '@laam/types';
import {
  Banknote,
  Eye,
  RefreshCw,
  Wallet,
} from 'lucide-react';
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

function yearMonthLabel(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return ym;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const idx = Number(m[2]) - 1;
  return `${months[idx] ?? m[2]} ${m[1]}`;
}

/** Layout-only sample slips — never treated as live payroll. */
const SAMPLE_PAYSLIPS: PayrollLine[] = [
  {
    id: 'sample-2026-08',
    employeeId: 'sample',
    employeeName: 'Fardus Hassan',
    employeeCode: 'EMP-1007',
    department: 'Operations',
    basicBdt: 28000,
    allowancesBdt: 6500,
    incentiveBdt: 4200,
    attendanceBonusBdt: 500,
    specialBonusBdt: 0,
    absentDays: 1,
    unpaidLeaveDays: 0,
    lateCount: 2,
    earlyLeaveCount: 1,
    expectedWorkingDays: 26,
    earlyLeaveDeductionBdt: 350,
    overtimeMinutes: 180,
    overtimePayBdt: 1200,
    productPurchaseDeductionBdt: 800,
    otherEarningsBdt: 0,
    otherDeductionsBdt: 0,
    payItems: [],
    absentDeductionBdt: 1077,
    notEmployedDays: 0,
    notEmployedDeductionBdt: 0,
    unpaidLeaveDeductionBdt: 0,
    latePenaltyBdt: 200,
    grossBdt: 40400,
    deductionsBdt: 2427,
    netBdt: 37973,
    breakdown: {
      yearMonth: '2026-08',
      periodStatus: 'paid',
      allowances: [
        { name: 'House rent', amountBdt: 4000 },
        { name: 'Medical', amountBdt: 1500 },
        { name: 'Conveyance', amountBdt: 1000 },
      ],
    },
  },
  {
    id: 'sample-2026-07',
    employeeId: 'sample',
    employeeName: 'Fardus Hassan',
    employeeCode: 'EMP-1007',
    department: 'Operations',
    basicBdt: 28000,
    allowancesBdt: 6500,
    incentiveBdt: 3100,
    attendanceBonusBdt: 500,
    specialBonusBdt: 1000,
    absentDays: 0,
    unpaidLeaveDays: 0.5,
    lateCount: 0,
    earlyLeaveCount: 0,
    expectedWorkingDays: 26,
    earlyLeaveDeductionBdt: 0,
    overtimeMinutes: 0,
    overtimePayBdt: 0,
    productPurchaseDeductionBdt: 0,
    otherEarningsBdt: 0,
    otherDeductionsBdt: 0,
    payItems: [],
    absentDeductionBdt: 0,
    notEmployedDays: 0,
    notEmployedDeductionBdt: 0,
    unpaidLeaveDeductionBdt: 538,
    latePenaltyBdt: 0,
    grossBdt: 39100,
    deductionsBdt: 538,
    netBdt: 38562,
    breakdown: {
      yearMonth: '2026-07',
      periodStatus: 'approved',
      allowances: [
        { name: 'House rent', amountBdt: 4000 },
        { name: 'Medical', amountBdt: 1500 },
        { name: 'Conveyance', amountBdt: 1000 },
      ],
    },
  },
];

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === 'paid'
      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
      : status === 'approved'
        ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
        : 'bg-amber-500/15 text-amber-900 dark:text-amber-300';
  return (
    <Badge variant="secondary" className={cn('capitalize', tone)}>
      {status}
    </Badge>
  );
}

function PayslipCard({
  line,
  onPrint,
}: {
  line: PayrollLine;
  onPrint: (line: PayrollLine) => void;
}) {
  const ym =
    typeof line.breakdown?.yearMonth === 'string'
      ? line.breakdown.yearMonth
      : '—';
  const status =
    typeof line.breakdown?.periodStatus === 'string'
      ? line.breakdown.periodStatus
      : 'approved';
  const incentiveTotal =
    line.incentiveBdt + line.attendanceBonusBdt + line.specialBonusBdt;

  const chips: Array<{ label: string; value: string; tone?: string }> = [
    { label: 'Basic', value: `৳${money(line.basicBdt)}` },
    { label: 'Allowances', value: `৳${money(line.allowancesBdt)}` },
    { label: 'Incentive', value: `৳${money(incentiveTotal)}` },
    {
      label: 'OT pay',
      value: `৳${money(line.overtimePayBdt ?? 0)}`,
      tone: 'text-emerald-700 dark:text-emerald-300',
    },
    { label: 'Deductions', value: `৳${money(line.deductionsBdt)}` },
    {
      label: 'PPC',
      value: `৳${money(line.productPurchaseDeductionBdt ?? 0)}`,
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 bg-muted/20 px-4 py-3 sm:px-5">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Payslip
          </p>
          <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
            {yearMonthLabel(ym)}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {ym}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {line.employeeName}
            {line.employeeCode ? ` · ${line.employeeCode}` : ''}
            {line.department ? ` · ${line.department}` : ''}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-muted-foreground">Net pay</p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums text-[var(--brand-primary,#127a3b)]">
            ৳{money(line.netBdt)}
          </p>
          <div className="mt-1 flex justify-end">
            <StatusBadge status={status} />
          </div>
        </div>
      </div>

      <div className="space-y-3 px-4 py-4 sm:px-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {chips.map((c) => (
            <div
              key={c.label}
              className="rounded-lg border border-border/60 bg-muted/15 px-2.5 py-2"
            >
              <p className="text-[10px] text-muted-foreground">{c.label}</p>
              <p
                className={cn(
                  'mt-0.5 text-sm font-semibold tabular-nums',
                  c.tone,
                )}
              >
                {c.value}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span>
            Absent{' '}
            <strong className="text-foreground tabular-nums">
              {line.absentDays}
            </strong>
          </span>
          <span>
            Late{' '}
            <strong className="text-foreground tabular-nums">
              {line.lateCount}
            </strong>
          </span>
          <span>
            Early leave{' '}
            <strong className="text-foreground tabular-nums">
              {line.earlyLeaveCount}
            </strong>
          </span>
          <span>
            Unpaid leave{' '}
            <strong className="text-foreground tabular-nums">
              {line.unpaidLeaveDays}
            </strong>
          </span>
        </div>

        <PayrollAllowanceDetailsBlock line={line} />
        <PayrollIncentiveDetailsBlock line={line} />

        <Button size="sm" variant="outline" onClick={() => onPrint(line)}>
          PDF payslip
        </Button>
      </div>
    </div>
  );
}

export function MyPayslipPage() {
  const brand = useReportBrand('My payslip');
  const [lines, setLines] = React.useState<PayrollLine[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [showSample, setShowSample] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const next = await payrollApi.myPayslips();
      setLines(next);
      if (next.length > 0) setShowSample(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load payslips');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const displayLines = lines.length > 0 ? lines : showSample ? SAMPLE_PAYSLIPS : [];
  const isSample = lines.length === 0 && showSample;

  const latest = displayLines[0];
  const totalNet = displayLines.reduce((s, l) => s + l.netBdt, 0);

  function printPayslip(line: PayrollLine) {
    if (isSample) {
      toast.message('Sample layout only — PDF uses real slips after payroll approve');
      return;
    }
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
              ? allowanceRows.map((a) => [a.name, a.amountBdt] as [string, number])
              : ([['Allowances', line.allowancesBdt]] as [string, number][])),
            ['KPI incentive', line.incentiveBdt],
            ['Attendance bonus', line.attendanceBonusBdt],
            ['Special bonus', line.specialBonusBdt],
            ['Absent deduction', line.absentDeductionBdt],
            ...((line.notEmployedDeductionBdt ?? 0) > 0
              ? ([
                  [
                    `Not employed (${line.notEmployedDays ?? 0} days)`,
                    line.notEmployedDeductionBdt ?? 0,
                  ],
                ] as [string, number][])
              : []),
            ['Unpaid leave deduction', line.unpaidLeaveDeductionBdt],
            ['Late penalty', line.latePenaltyBdt],
            ['Early leave deduction', line.earlyLeaveDeductionBdt ?? 0],
            ['Overtime pay', line.overtimePayBdt ?? 0],
            ['PPC deduction', line.productPurchaseDeductionBdt ?? 0],
            ...(line.payItems ?? []).map(
              (p) =>
                [
                  p.kind === 'deduction' ? `${p.name} (deduction)` : p.name,
                  p.amountBdt,
                ] as [string, number],
            ),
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
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/payroll' },
        { label: 'My payslip' },
      ]}
    >
      <div className={cn('flex flex-col', ORDER_PAGE_GAP)}>
        <Card className={ORDER_CARD_CLASS}>
          <CardContent
            className={cn(
              ORDER_SECTION_BODY_CLASS,
              'flex flex-wrap items-center justify-end gap-2 py-3',
            )}
          >
            <Button variant="ghost" size="sm" asChild>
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
          </CardContent>
        </Card>

        {isSample ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <span>
              <strong>Sample layout</strong> — not real payroll. Generate &amp;
              approve a month in HR payroll for live slips.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7"
              onClick={() => setShowSample(false)}
            >
              Hide sample
            </Button>
          </div>
        ) : null}

        {!loading && displayLines.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-border/80 bg-muted/20 px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Slips
                </p>
                <Wallet className="size-3.5 text-muted-foreground" />
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">
                {displayLines.length}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {isSample ? 'Sample months' : 'Approved / paid'}
              </p>
            </div>
            <div className="rounded-xl border border-border/80 bg-muted/20 px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Latest net
                </p>
                <Banknote className="size-3.5 text-[var(--brand-primary,#127a3b)]" />
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--brand-primary,#127a3b)]">
                ৳{money(latest?.netBdt ?? 0)}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {latest && typeof latest.breakdown?.yearMonth === 'string'
                  ? yearMonthLabel(String(latest.breakdown.yearMonth))
                  : '—'}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-border/80 bg-muted/20 px-3 py-3 sm:col-span-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                Listed net total
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">
                ৳{money(totalNet)}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Sum of slips on this page
              </p>
            </div>
          </div>
        ) : null}

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Payslips</CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : displayLines.length === 0 ? (
              <div className="space-y-3">
                <LeaveEmptyState
                  title="No payslips yet"
                  description="You’ll see slips here after HR generates and approves a payroll month."
                />
                <div className="flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => setShowSample(true)}
                  >
                    <Eye className="size-3.5" />
                    Preview sample layout
                  </Button>
                </div>
              </div>
            ) : (
              displayLines.map((line) => (
                <PayslipCard
                  key={line.id}
                  line={line}
                  onPrint={printPayslip}
                />
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
