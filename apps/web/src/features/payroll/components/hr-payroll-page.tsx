'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceEmployee,
  EmployeeSalaryProfile,
  PayrollAllowanceType,
  PayrollLine,
  PayrollOrgSettings,
  PayrollPeriod,
  PayrollPeriodStatus,
} from '@laam/types';
import { PAYROLL_MAX_ALLOWANCE_TYPES } from '@laam/types';
import {
  Banknote,
  CheckCircle2,
  Plus,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { ExportMenu } from '@/components/export-menu';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  AttendanceMonthPicker,
  currentYearMonth,
} from '@/features/attendance/components/attendance-shared';
import {
  LeaveEmptyState,
  LeaveSegmentedControl,
} from '@/features/leave/components/leave-ui';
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
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { downloadCsvText, type TableExportFormat } from '@/lib/export-csv';
import { downloadBrandedPdfSections } from '@/lib/export-pdf';
import { cn } from '@/lib/utils';

type Tab = 'run' | 'salaries' | 'settings' | 'history';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

function StatusBadge({ status }: { status: PayrollPeriodStatus }) {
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

export function HrPayrollPage() {
  const { can } = usePermissions();
  const canManage =
    can('payroll.manage') || can('attendance.manage');
  const payrollBrand = useReportBrand('Payroll');
  const [tab, setTab] = React.useState<Tab>('run');
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [periods, setPeriods] = React.useState<PayrollPeriod[]>([]);
  const [period, setPeriod] = React.useState<PayrollPeriod | null>(null);
  const [profiles, setProfiles] = React.useState<EmployeeSalaryProfile[]>([]);
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [editEmployeeId, setEditEmployeeId] = React.useState('');
  const [basicBdt, setBasicBdt] = React.useState('5600');
  const [allowanceAmounts, setAllowanceAmounts] = React.useState<
    Record<string, string>
  >({});
  const [expectedWorkingDays, setExpectedWorkingDays] = React.useState('26');
  const [latePenaltyBdt, setLatePenaltyBdt] = React.useState('0');
  const [effectiveFrom, setEffectiveFrom] = React.useState(
    `${new Date().getUTCFullYear()}-01-01`,
  );
  const [selectedLine, setSelectedLine] = React.useState<PayrollLine | null>(
    null,
  );
  const [settings, setSettings] = React.useState<PayrollOrgSettings>({
    deductionBase: 'basic',
    workingDaysMode: 'fixed',
    fixedWorkingDays: 26,
    lateEveryDays: 3,
    lateDeductDays: 1,
  });
  const [allowanceTypes, setAllowanceTypes] = React.useState<
    PayrollAllowanceType[]
  >([]);
  const [newAllowanceName, setNewAllowanceName] = React.useState('');

  const activeAllowanceTypes = React.useMemo(
    () => allowanceTypes.filter((t) => t.isActive),
    [allowanceTypes],
  );

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [periodList, profileList, empList, orgSettings, types] =
        await Promise.all([
          payrollApi.listPeriods(),
          payrollApi.listProfiles(),
          attendanceApi.listEmployees(),
          payrollApi.getSettings(),
          payrollApi.listAllowanceTypes(),
        ]);
      setPeriods(periodList);
      setProfiles(profileList);
      setEmployees(empList.filter((e) => e.isActive));
      setSettings(orgSettings);
      setAllowanceTypes(types);
      try {
        const detail = await payrollApi.getPeriod(yearMonth);
        setPeriod(detail);
      } catch {
        setPeriod(null);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load payroll');
    } finally {
      setLoading(false);
    }
  }, [yearMonth]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const lines = React.useMemo(() => {
    const all = period?.lines ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (l) =>
        l.employeeName.toLowerCase().includes(q) ||
        (l.employeeCode ?? '').toLowerCase().includes(q) ||
        (l.department ?? '').toLowerCase().includes(q),
    );
  }, [period, query]);

  const profileByEmployee = React.useMemo(() => {
    const map = new Map<string, EmployeeSalaryProfile>();
    for (const p of profiles) {
      if (!map.has(p.employeeId)) map.set(p.employeeId, p);
    }
    return map;
  }, [profiles]);

  async function handleSaveSettings() {
    setBusy(true);
    try {
      const next = await payrollApi.updateSettings({
        deductionBase: settings.deductionBase,
        workingDaysMode: settings.workingDaysMode,
        fixedWorkingDays: settings.fixedWorkingDays,
        lateEveryDays: settings.lateEveryDays,
        lateDeductDays: settings.lateDeductDays,
      });
      setSettings(next);
      toast.success('Payroll rules saved — regenerate draft to apply');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate(force = false) {
    setBusy(true);
    try {
      const next = await payrollApi.generate({ yearMonth, force });
      setPeriod(next);
      toast.success(
        force ? `Regenerated ${yearMonth}` : `Generated ${yearMonth}`,
      );
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Generate failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    setBusy(true);
    try {
      const next = await payrollApi.approve(yearMonth);
      setPeriod(next);
      toast.success(`Approved ${yearMonth}`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setBusy(false);
    }
  }

  async function handlePaid() {
    setBusy(true);
    try {
      const next = await payrollApi.markPaid(yearMonth);
      setPeriod(next);
      toast.success(`Marked ${yearMonth} paid`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Mark paid failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSeed() {
    setBusy(true);
    try {
      const r = await payrollApi.seedFromTemplate();
      toast.success(
        r.created > 0
          ? `Seeded ${r.created} salary profile(s)`
          : 'All active employees already have profiles',
      );
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Seed failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfile() {
    if (!editEmployeeId) {
      toast.error('Select an employee');
      return;
    }
    setBusy(true);
    try {
      await payrollApi.upsertProfile({
        employeeId: editEmployeeId,
        basicBdt: Number(basicBdt) || 0,
        allowances: activeAllowanceTypes.map((t) => ({
          allowanceTypeId: t.id,
          amountBdt: Number(allowanceAmounts[t.id]) || 0,
        })),
        expectedWorkingDays: Number(expectedWorkingDays) || 26,
        latePenaltyBdt: Number(latePenaltyBdt) || 0,
        effectiveFrom,
      });
      toast.success('Salary profile saved');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  function loadProfileIntoForm(employeeId: string) {
    setEditEmployeeId(employeeId);
    const p = profileByEmployee.get(employeeId);
    const next: Record<string, string> = {};
    for (const t of activeAllowanceTypes) {
      const fromProfile = p?.allowances?.find(
        (a) => a.allowanceTypeId === t.id,
      );
      next[t.id] = String(fromProfile?.amountBdt ?? 0);
    }
    setAllowanceAmounts(next);
    if (!p) {
      setBasicBdt('5600');
      setExpectedWorkingDays('26');
      setLatePenaltyBdt('0');
      return;
    }
    setBasicBdt(String(p.basicBdt));
    setExpectedWorkingDays(String(p.expectedWorkingDays));
    setLatePenaltyBdt(String(p.latePenaltyBdt));
    setEffectiveFrom(p.effectiveFrom);
  }

  async function handleAddAllowanceType() {
    const name = newAllowanceName.trim();
    if (!name) {
      toast.error('Enter an allowance name');
      return;
    }
    if (activeAllowanceTypes.length >= PAYROLL_MAX_ALLOWANCE_TYPES) {
      toast.error(`Maximum ${PAYROLL_MAX_ALLOWANCE_TYPES} allowance types`);
      return;
    }
    setBusy(true);
    try {
      await payrollApi.createAllowanceType({ name });
      setNewAllowanceName('');
      toast.success(`Added “${name}”`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add allowance');
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameAllowanceType(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await payrollApi.updateAllowanceType(id, { name: trimmed });
      toast.success('Allowance renamed');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Rename failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivateAllowanceType(id: string, name: string) {
    if (
      !window.confirm(
        `Hide “${name}” from new salary forms? Existing payslips keep history.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await payrollApi.deactivateAllowanceType(id);
      toast.success('Allowance hidden');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not hide');
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="Payroll"
      description="Monthly salary runs from attendance, unpaid leave, and approved incentive."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/hr/my-payslip">My payslip</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || busy}
            onClick={() => void refresh()}
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
        </div>
      }
    >
      <div className={cn('flex flex-col', ORDER_PAGE_GAP)}>
        <LeaveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'run', label: 'Payroll run' },
            { value: 'salaries', label: 'Salaries' },
            { value: 'settings', label: 'Rules' },
            { value: 'history', label: 'History' },
          ]}
        />

        {tab === 'run' ? (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <AttendanceMonthPicker
                value={yearMonth}
                onChange={setYearMonth}
              />
              <Can permission={['payroll.manage', 'attendance.manage']}>
                <Button
                  size="sm"
                  disabled={busy || loading}
                  onClick={() => void handleGenerate(Boolean(period))}
                >
                  <Sparkles className="size-4" />
                  {period ? 'Regenerate draft' : 'Generate'}
                </Button>
                {period?.status === 'draft' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                  >
                    <CheckCircle2 className="size-4" />
                    Approve
                  </Button>
                ) : null}
                {period?.status === 'approved' ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void handlePaid()}
                  >
                    <Banknote className="size-4" />
                    Mark paid
                  </Button>
                ) : null}
              </Can>
              {period ? (
                <ExportMenu
                  filename={`payroll-${yearMonth}`}
                  title={`Payroll ${yearMonth}`}
                  disabled={busy}
                  headers={[]}
                  rows={[[]]}
                  onExport={(format) =>
                    void (async () => {
                      try {
                        if (format === 'pdf' && period?.lines) {
                          const payRows = period.lines.map((l) => [
                            l.employeeName,
                            l.basicBdt,
                            l.allowancesBdt,
                            l.incentiveBdt +
                              l.attendanceBonusBdt +
                              l.specialBonusBdt,
                            l.deductionsBdt,
                            l.netBdt,
                          ]);
                          const incentiveRows: Array<
                            Array<string | number>
                          > = [];
                          for (const l of period.lines) {
                            for (const d of parseIncentiveDetails(
                              l.breakdown ?? null,
                            )) {
                              incentiveRows.push([
                                l.employeeName,
                                d.planName,
                                d.teamName || '',
                                metricTypeLabel(d.metricType),
                                d.actualValue,
                                d.matchedSlabLabel || '',
                                d.incentiveBdt +
                                  d.specialBonusBdt +
                                  d.attendanceBonusBdt,
                              ]);
                            }
                          }
                          downloadBrandedPdfSections(
                            `payroll-${yearMonth}`,
                            [
                              {
                                heading: 'Payslips',
                                headers: [
                                  'Employee',
                                  'Basic',
                                  'Allowances',
                                  'Incentive',
                                  'Deductions',
                                  'Net',
                                ],
                                rows: payRows,
                              },
                              ...(incentiveRows.length
                                ? [
                                    {
                                      heading:
                                        'Incentive breakdown (approved KPI)',
                                      headers: [
                                        'Employee',
                                        'Plan / role',
                                        'Team',
                                        'Metric',
                                        'Score',
                                        'Slab',
                                        'Amount',
                                      ],
                                      rows: incentiveRows,
                                    },
                                  ]
                                : []),
                            ],
                            {
                              ...payrollBrand,
                              title: `Payroll ${yearMonth}`,
                              subtitle: period.status,
                            },
                          );
                          toast.success(
                            'Print dialog opened — choose Save as PDF',
                          );
                          return;
                        }
                        const csv = await payrollApi.fetchExportCsv(yearMonth);
                        downloadCsvText(
                          `payroll-${yearMonth}`,
                          csv,
                          format as TableExportFormat,
                          {
                            ...payrollBrand,
                            title: `Payroll ${yearMonth}`,
                            subtitle: period?.status,
                          },
                        );
                        toast.success(
                          `${String(format).toUpperCase()} exported`,
                        );
                      } catch (e) {
                        toast.error(
                          e instanceof Error ? e.message : 'Export failed',
                        );
                      }
                    })()
                  }
                />
              ) : null}
            </div>

            {period ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: 'Net payroll',
                    value: `৳${money(period.totalNetBdt)}`,
                    hint: period.status,
                    icon: Wallet,
                  },
                  {
                    label: 'Gross',
                    value: `৳${money(period.totalGrossBdt)}`,
                    hint: `${period.lineCount} employees`,
                    icon: Banknote,
                  },
                  {
                    label: 'Incentive imported',
                    value: `৳${money(period.totalIncentiveBdt)}`,
                    hint: 'From approved KPI run',
                    icon: Sparkles,
                  },
                  {
                    label: 'Deductions',
                    value: `৳${money(period.totalDeductionsBdt)}`,
                    hint: 'Absent / unpaid / late',
                    icon: CheckCircle2,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex min-h-[108px] flex-col justify-between rounded-xl bg-muted/40 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {item.label}
                      </p>
                      <item.icon className="size-4 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="text-2xl font-semibold tracking-tight tabular-nums">
                        {item.value}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusBadge status={period.status} />
                        <span className="text-xs text-muted-foreground">
                          {item.hint}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    Payslips — {yearMonth}
                  </CardTitle>
                  <Input
                    className="h-8 max-w-xs"
                    placeholder="Search employee…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {loading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : !period ? (
                  <LeaveEmptyState
                    title="No payroll for this month"
                    description={
                      canManage
                        ? 'Seed salaries if needed, then generate a draft run.'
                        : 'Ask HR to generate payroll for this month.'
                    }
                  />
                ) : lines.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No matching employees.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[880px] text-left text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Employee</th>
                          <th className="py-2 pr-3 font-medium">Basic</th>
                          <th className="py-2 pr-3 font-medium">Allow.</th>
                          <th className="py-2 pr-3 font-medium">Incentive</th>
                          <th className="py-2 pr-3 font-medium">Absent</th>
                          <th className="py-2 pr-3 font-medium">Deductions</th>
                          <th className="py-2 pr-3 font-medium">Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line) => (
                          <tr
                            key={line.id}
                            className="cursor-pointer border-b border-border/60 hover:bg-muted/40"
                            onClick={() => setSelectedLine(line)}
                          >
                            <td className="py-2.5 pr-3">
                              <div className="font-medium">
                                {line.employeeName}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {[line.employeeCode, line.department]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              ৳{money(line.basicBdt)}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              ৳{money(line.allowancesBdt)}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              ৳
                              {money(
                                line.incentiveBdt +
                                  line.attendanceBonusBdt +
                                  line.specialBonusBdt,
                              )}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              {line.absentDays}
                              {line.unpaidLeaveDays
                                ? ` +${line.unpaidLeaveDays} UL`
                                : ''}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-amber-800 dark:text-amber-300">
                              ৳{money(line.deductionsBdt)}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold tabular-nums">
                              ৳{money(line.netBdt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {selectedLine ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">
                      Breakdown — {selectedLine.employeeName}
                    </CardTitle>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const details = parseIncentiveDetails(
                            selectedLine.breakdown ?? null,
                          );
                          const allowanceRows = parseAllowanceLines(
                            selectedLine.breakdown ?? null,
                          );
                          downloadBrandedPdfSections(
                            `payslip-${yearMonth}-${selectedLine.employeeName}`,
                            [
                              {
                                heading: 'Payslip',
                                headers: ['Item', 'Amount (BDT)'],
                                rows: [
                                  ['Basic', selectedLine.basicBdt],
                                  ...(allowanceRows.length
                                    ? allowanceRows.map((a) => [
                                        a.name,
                                        a.amountBdt,
                                      ])
                                    : [
                                        [
                                          'Allowances',
                                          selectedLine.allowancesBdt,
                                        ],
                                      ]),
                                  [
                                    'KPI incentive',
                                    selectedLine.incentiveBdt,
                                  ],
                                  [
                                    'Attendance bonus',
                                    selectedLine.attendanceBonusBdt,
                                  ],
                                  [
                                    'Special bonus',
                                    selectedLine.specialBonusBdt,
                                  ],
                                  [
                                    'Absent deduction',
                                    selectedLine.absentDeductionBdt,
                                  ],
                                  [
                                    'Unpaid leave deduction',
                                    selectedLine.unpaidLeaveDeductionBdt,
                                  ],
                                  [
                                    'Late penalty',
                                    selectedLine.latePenaltyBdt,
                                  ],
                                  ['Gross', selectedLine.grossBdt],
                                  ['Net', selectedLine.netBdt],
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
                                        d.incentiveBdt +
                                          d.specialBonusBdt +
                                          d.attendanceBonusBdt,
                                      ]),
                                    },
                                  ]
                                : []),
                            ],
                            {
                              ...payrollBrand,
                              title: `Payslip · ${selectedLine.employeeName}`,
                              subtitle: yearMonth,
                            },
                          );
                          toast.success(
                            'Print dialog opened — choose Save as PDF',
                          );
                        }}
                      >
                        PDF payslip
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedLine(null)}
                      >
                        Close
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                    {[
                      ['Gross', selectedLine.grossBdt],
                      ['Net', selectedLine.netBdt],
                      ['Allowances', selectedLine.allowancesBdt],
                      ['KPI incentive', selectedLine.incentiveBdt],
                      ['Attendance bonus', selectedLine.attendanceBonusBdt],
                      ['Special bonus', selectedLine.specialBonusBdt],
                      ['Absent deduction', selectedLine.absentDeductionBdt],
                      [
                        'Unpaid leave deduction',
                        selectedLine.unpaidLeaveDeductionBdt,
                      ],
                      ['Late penalty', selectedLine.latePenaltyBdt],
                      ['Late count', selectedLine.lateCount],
                      ['Early leave', selectedLine.earlyLeaveCount],
                      ['Expected days', selectedLine.expectedWorkingDays],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="rounded-lg border border-border/60 px-3 py-2"
                      >
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-medium tabular-nums">
                          {typeof value === 'number' &&
                          String(label).toLowerCase().includes('count') ===
                            false &&
                          String(label) !== 'Expected days' &&
                          String(label) !== 'Early leave' &&
                          String(label) !== 'Late count'
                            ? `৳${money(value)}`
                            : value}
                        </p>
                      </div>
                    ))}
                  </div>
                  <PayrollAllowanceDetailsBlock line={selectedLine} />
                  <PayrollIncentiveDetailsBlock line={selectedLine} />
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : null}

        {tab === 'salaries' ? (
          <>
            <Can permission={['payroll.manage', 'attendance.manage']}>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void handleSeed()}
                >
                  Seed from incentive template
                </Button>
              </div>
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">
                    Edit employee salary
                  </CardTitle>
                </CardHeader>
                <CardContent
                  className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}
                >
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <FormField label="Employee">
                      <FormSelect
                        value={editEmployeeId}
                        onChange={(v) => loadProfileIntoForm(v)}
                        placeholder="Select employee"
                        options={employees.map((e) => ({
                          value: e.id,
                          label: e.name,
                        }))}
                      />
                    </FormField>
                    <FormField label="Effective from">
                      <Input
                        type="date"
                        value={effectiveFrom}
                        onChange={(e) => setEffectiveFrom(e.target.value)}
                      />
                    </FormField>
                    <FormField label="Expected working days">
                      <Input
                        type="number"
                        value={expectedWorkingDays}
                        onChange={(e) =>
                          setExpectedWorkingDays(e.target.value)
                        }
                      />
                    </FormField>
                    <FormField label="Basic (BDT)">
                      <Input
                        type="number"
                        value={basicBdt}
                        onChange={(e) => setBasicBdt(e.target.value)}
                      />
                    </FormField>
                    {activeAllowanceTypes.map((t) => (
                      <FormField key={t.id} label={t.name}>
                        <Input
                          type="number"
                          min={0}
                          value={allowanceAmounts[t.id] ?? '0'}
                          onChange={(e) =>
                            setAllowanceAmounts((prev) => ({
                              ...prev,
                              [t.id]: e.target.value,
                            }))
                          }
                        />
                      </FormField>
                    ))}
                    <FormField label="Late penalty / day (legacy)">
                      <Input
                        type="number"
                        value={latePenaltyBdt}
                        onChange={(e) => setLatePenaltyBdt(e.target.value)}
                      />
                    </FormField>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Allowance names come from Rules → Org allowances. Add Mobile,
                    House rent, etc. there (max {PAYROLL_MAX_ALLOWANCE_TYPES}).
                  </p>
                  <Button
                    size="sm"
                    disabled={busy || !editEmployeeId}
                    onClick={() => void handleSaveProfile()}
                  >
                    Save profile
                  </Button>
                </CardContent>
              </Card>
            </Can>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Salary profiles ({profiles.length})
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
                {profiles.length === 0 ? (
                  <LeaveEmptyState
                    title="No salary profiles"
                    description="Seed from the org incentive template or add per employee."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="border-b text-xs text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3 font-medium">Employee</th>
                          <th className="py-2 pr-3 font-medium">Basic</th>
                          <th className="py-2 pr-3 font-medium">Allowances</th>
                          <th className="py-2 pr-3 font-medium">Gross</th>
                          <th className="py-2 pr-3 font-medium">From</th>
                          <th className="py-2 font-medium" />
                        </tr>
                      </thead>
                      <tbody>
                        {profiles.map((p) => (
                          <tr
                            key={p.id}
                            className="border-b border-border/60"
                          >
                            <td className="py-2.5 pr-3">
                              <div className="font-medium">
                                {p.employeeName}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {p.employeeCode || '—'}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              ৳{money(p.basicBdt)}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              ৳{money(p.allowancesTotalBdt)}
                            </td>
                            <td className="py-2.5 pr-3 font-medium tabular-nums">
                              ৳{money(p.grossBdt)}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">
                              {p.effectiveFrom}
                            </td>
                            <td className="py-2.5">
                              {canManage ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setTab('salaries');
                                    loadProfileIntoForm(p.employeeId);
                                  }}
                                >
                                  Edit
                                </Button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        ) : null}

        {tab === 'settings' ? (
          <div className="space-y-4">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Org payroll rules (applies to everyone)
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
                <p className="text-sm text-muted-foreground">
                  Absent, unpaid leave, and half-day cuts use these rules. Gross =
                  basic + allowances (incentive is never cut). Late converts to
                  pay-days using the same day rate.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Cut from">
                    <FormSelect
                      value={settings.deductionBase}
                      onChange={(v) =>
                        setSettings((s) => ({
                          ...s,
                          deductionBase: v as 'basic' | 'gross',
                        }))
                      }
                      options={[
                        { value: 'basic', label: 'Basic only' },
                        {
                          value: 'gross',
                          label: 'Gross (basic + allowances)',
                        },
                      ]}
                      placeholder="Select base"
                    />
                  </FormField>
                  <FormField label="Working days for day-rate">
                    <FormSelect
                      value={settings.workingDaysMode}
                      onChange={(v) =>
                        setSettings((s) => ({
                          ...s,
                          workingDaysMode: v as 'fixed' | 'calendar',
                        }))
                      }
                      options={[
                        { value: 'fixed', label: 'Fixed number (set below)' },
                        {
                          value: 'calendar',
                          label: 'Days in that month (28–31)',
                        },
                      ]}
                      placeholder="Select mode"
                    />
                  </FormField>
                  {settings.workingDaysMode === 'fixed' ? (
                    <FormField label="Fixed working days (e.g. 22 or 26)">
                      <Input
                        type="number"
                        min={1}
                        max={31}
                        value={settings.fixedWorkingDays}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            fixedWorkingDays: Number(e.target.value) || 26,
                          }))
                        }
                      />
                    </FormField>
                  ) : null}
                  <FormField label="Late: every N late days">
                    <Input
                      type="number"
                      min={0}
                      max={31}
                      value={settings.lateEveryDays}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          lateEveryDays: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </FormField>
                  <FormField label="…cut this many pay-days">
                    <Input
                      type="number"
                      min={0}
                      max={31}
                      step="0.5"
                      value={settings.lateDeductDays}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          lateDeductDays: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </FormField>
                </div>
                <p className="text-xs text-muted-foreground">
                  Example: every <strong>{settings.lateEveryDays || '—'}</strong>{' '}
                  late → cut{' '}
                  <strong>{settings.lateDeductDays || 0}</strong> day(s) of{' '}
                  {settings.deductionBase}. 0 late-every = no late pay cut.
                </p>
                <Can permission={['payroll.manage', 'attendance.manage']}>
                  <Button
                    size="sm"
                    disabled={busy || loading}
                    onClick={() => void handleSaveSettings()}
                  >
                    Save rules
                  </Button>
                </Can>
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Org allowances ({activeAllowanceTypes.length}/
                  {PAYROLL_MAX_ALLOWANCE_TYPES})
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
                <p className="text-sm text-muted-foreground">
                  Define names your company uses — Mobile bill, House rent,
                  Medical, Conveyance… Amounts are set per employee under
                  Salaries.
                </p>
                <ul className="space-y-2">
                  {allowanceTypes.map((t) => (
                    <li
                      key={t.id}
                      className={cn(
                        'flex flex-wrap items-center gap-2 rounded-lg border border-border/60 px-3 py-2',
                        !t.isActive && 'opacity-50',
                      )}
                    >
                      <Input
                        className="max-w-xs"
                        defaultValue={t.name}
                        disabled={!canManage || !t.isActive || busy}
                        onBlur={(e) => {
                          if (
                            e.target.value.trim() &&
                            e.target.value.trim() !== t.name
                          ) {
                            void handleRenameAllowanceType(
                              t.id,
                              e.target.value,
                            );
                          }
                        }}
                      />
                      {!t.isActive ? (
                        <Badge variant="secondary">Hidden</Badge>
                      ) : null}
                      {canManage && t.isActive ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void handleDeactivateAllowanceType(t.id, t.name)
                          }
                        >
                          Hide
                        </Button>
                      ) : null}
                      {canManage && !t.isActive ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void payrollApi
                              .updateAllowanceType(t.id, { isActive: true })
                              .then(() => {
                                toast.success('Allowance restored');
                                return refresh();
                              })
                              .catch((e) =>
                                toast.error(
                                  e instanceof Error
                                    ? e.message
                                    : 'Restore failed',
                                ),
                              )
                          }
                        >
                          Restore
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <Can permission={['payroll.manage', 'attendance.manage']}>
                  <div className="flex flex-wrap items-end gap-2">
                    <FormField label="New allowance name" className="min-w-[200px] flex-1">
                      <Input
                        placeholder="e.g. Mobile bill"
                        value={newAllowanceName}
                        disabled={
                          busy ||
                          activeAllowanceTypes.length >=
                            PAYROLL_MAX_ALLOWANCE_TYPES
                        }
                        onChange={(e) => setNewAllowanceName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddAllowanceType();
                          }
                        }}
                      />
                    </FormField>
                    <Button
                      size="sm"
                      disabled={
                        busy ||
                        !newAllowanceName.trim() ||
                        activeAllowanceTypes.length >=
                          PAYROLL_MAX_ALLOWANCE_TYPES
                      }
                      onClick={() => void handleAddAllowanceType()}
                    >
                      <Plus className="size-4" />
                      Add
                    </Button>
                  </div>
                </Can>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {tab === 'history' ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <CardTitle className="text-sm">Past periods</CardTitle>
            </CardHeader>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
              {periods.length === 0 ? (
                <LeaveEmptyState
                  title="No payroll history"
                  description="Generated months will appear here."
                />
              ) : (
                periods.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5 text-left hover:bg-muted/40"
                    onClick={() => {
                      setYearMonth(p.yearMonth);
                      setTab('run');
                    }}
                  >
                    <div>
                      <p className="font-medium">{p.yearMonth}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.lineCount} employees · Net ৳{money(p.totalNetBdt)}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </PageShell>
  );
}
