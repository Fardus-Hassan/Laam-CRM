'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  EmployeeSalaryProfile,
  PayrollAllowanceType,
  PayrollLine,
  PayrollOrgSettings,
  PayrollPeriod,
  PayrollPeriodStatus,
  SalaryStructure,
} from '@laam/types';
import {
  applySalaryStructure,
  DEFAULT_LATE_SMS_MESSAGE,
  DEFAULT_SALARY_SHEET_SIGNATURES,
  PAYROLL_MAX_ALLOWANCE_TYPES,
  PAYROLL_MAX_CYCLE_START_DAY,
  payrollPeriodBounds,
  payrollYearMonthForDate,
} from '@laam/types';
import {
  Banknote,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Plus,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  buildVisibleExport,
  clampCrmPageSize,
  CrmDataTable,
  ReportColumnsMenu,
} from '@/components/data-table';
import { CRM_PAGE_SIZE_OPTIONS } from '@/components/data-table/page-size-options';
import { ExportMenu } from '@/components/export-menu';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import {
  AttendanceMonthPicker,
  currentYearMonth,
} from '@/features/attendance/components/attendance-shared';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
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
import { PayrollActivityCard } from '@/features/payroll/components/payroll-activity-card';
import { PayrollIncentiveDetailsBlock } from '@/features/payroll/components/payroll-incentive-details';
import { PayrollLoansCard } from '@/features/payroll/components/payroll-loans-card';
import { PayrollPayItemEntriesCard } from '@/features/payroll/components/payroll-pay-item-entries-card';
import { PayrollPayItemsCard } from '@/features/payroll/components/payroll-pay-items-card';
import { SalarySheetSignaturesEditor } from '@/features/payroll/components/salary-sheet-signatures-editor';
import {
  SalaryStructureCard,
  SalaryStructurePreview,
} from '@/features/payroll/components/salary-structure-card';
import {
  buildPayrollLineColumns,
  buildSalaryProfileColumns,
  PAYROLL_LINE_COLUMN_CHOICES,
  PAYROLL_LINE_EXPORT_COLUMNS,
  SALARY_PROFILE_EXPORT_COLUMNS,
} from '@/features/payroll/components/payroll-table-columns';
import { parseAllowanceLines } from '@/features/payroll/lib/allowance-details';
import {
  metricTypeLabel,
  parseIncentiveDetails,
} from '@/features/payroll/lib/incentive-details';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import type { CrmSortState } from '@/components/data-table';
import {
  downloadCsvText,
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { downloadBrandedPdfSections } from '@/lib/export-pdf';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';
import type {
  PayrollLineSortBy,
  PayrollProfileSortBy,
} from '@laam/types';

type Tab = 'run' | 'salaries' | 'loans' | 'settings' | 'history';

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
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const { user } = useAuth();
  const canManage =
    can('payroll.manage') || can('attendance.manage');
  const payrollBrand = useReportBrand('Payroll');
  const [tab, setTab] = React.useState<Tab>(
    (queryParam(searchParams, 'tab', 'run') as Tab) || 'run',
  );
  const [yearMonth, setYearMonth] = React.useState(
    queryParam(searchParams, 'month', currentYearMonth()),
  );
  /** Open on the pay period running today unless the link chose a month. */
  const monthPickedRef = React.useRef(Boolean(searchParams.get('month')));
  const [periods, setPeriods] = React.useState<PayrollPeriod[]>([]);
  const [period, setPeriod] = React.useState<PayrollPeriod | null>(null);
  const [lines, setLines] = React.useState<PayrollLine[]>([]);
  const [linesTotal, setLinesTotal] = React.useState(0);
  const [linesPage, setLinesPage] = React.useState(1);
  const [linesPageSize, setLinesPageSize] = React.useState(25);
  const [linesSort, setLinesSort] = React.useState<CrmSortState | null>(null);
  const [profiles, setProfiles] = React.useState<EmployeeSalaryProfile[]>([]);
  const [profilesTotal, setProfilesTotal] = React.useState(0);
  const [profilesPage, setProfilesPage] = React.useState(1);
  const [profilesPageSize, setProfilesPageSize] = React.useState(25);
  const [profilesSort, setProfilesSort] = React.useState<CrmSortState | null>(
    null,
  );
  const [profilesQuery, setProfilesQuery] = React.useState(queryParam(searchParams, 'pq'));
  const [debouncedProfilesQuery, setDebouncedProfilesQuery] = React.useState(
    queryParam(searchParams, 'pq'),
  );
  const [loading, setLoading] = React.useState(true);
  const [linesLoading, setLinesLoading] = React.useState(false);
  const [profilesLoading, setProfilesLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debouncedQuery, setDebouncedQuery] = React.useState(queryParam(searchParams, 'q'));
  usePersistQuery(
    [
      { key: 'tab', value: tab, omit: 'run' },
      { key: 'month', value: yearMonth, omit: currentYearMonth() },
      { key: 'q', value: debouncedQuery },
      { key: 'pq', value: debouncedProfilesQuery },
    ],
    (next) => {
      setTab((next.tab || 'run') as Tab);
      setYearMonth(next.month || currentYearMonth());
      setQuery(next.q || '');
      setDebouncedQuery(next.q || '');
      setProfilesQuery(next.pq || '');
      setDebouncedProfilesQuery(next.pq || '');
    },
  );
  const [editEmployeeId, setEditEmployeeId] = React.useState('');
  const [basicBdt, setBasicBdt] = React.useState('5600');
  const [grossBdt, setGrossBdt] = React.useState('0');
  const [basicPercent, setBasicPercent] = React.useState('');
  const [allowanceAmounts, setAllowanceAmounts] = React.useState<
    Record<string, string>
  >({});
  const [allowanceModes, setAllowanceModes] = React.useState<
    Record<string, 'fixed' | 'percent_basic' | 'percent_gross'>
  >({});
  const [allowancePercents, setAllowancePercents] = React.useState<
    Record<string, string>
  >({});
  const [expectedWorkingDays, setExpectedWorkingDays] = React.useState('');
  const [latePenaltyBdt, setLatePenaltyBdt] = React.useState('0');
  const [effectiveFrom, setEffectiveFrom] = React.useState(
    `${new Date().getUTCFullYear()}-01-01`,
  );
  const [selectedLine, setSelectedLine] = React.useState<PayrollLine | null>(
    null,
  );
  const [settings, setSettings] = React.useState<PayrollOrgSettings>({
    deductionBase: 'basic',
    lwpDeductionBase: 'basic',
    workingDaysMode: 'fixed',
    fixedWorkingDays: 26,
    lateEveryDays: 3,
    lateDeductDays: 1,
    earlyLeaveEveryDays: 0,
    earlyLeaveDeductDays: 1,
    overtimeEnabled: false,
    overtimeGraceMinutes: 15,
    overtimeHoursPerDay: 8,
    overtimeMultiplier: 1.5,
    ppcRequireSeparateApprover: true,
    payrollRequireSeparateApprover: true,
    lateSmsEnabled: false,
    lateSmsMessage: DEFAULT_LATE_SMS_MESSAGE,
    payCycleStartDay: 1,
    salarySheetSignatures: DEFAULT_SALARY_SHEET_SIGNATURES,
  });
  const [allowanceTypes, setAllowanceTypes] = React.useState<
    PayrollAllowanceType[]
  >([]);
  const [newAllowanceName, setNewAllowanceName] = React.useState('');
  const [salaryStructure, setSalaryStructure] =
    React.useState<SalaryStructure | null>(null);

  const activeAllowanceTypes = React.useMemo(
    () => allowanceTypes.filter((t) => t.isActive),
    [allowanceTypes],
  );

  const structureOn = Boolean(
    salaryStructure?.enabled && salaryStructure.remainderAllowanceTypeId,
  );
  const structurePreview = React.useMemo(() => {
    if (!salaryStructure?.enabled || !salaryStructure.remainderAllowanceTypeId) {
      return null;
    }
    const gross = Number(grossBdt) || 0;
    if (gross <= 0) return null;
    return applySalaryStructure(gross, {
      basicPercent: salaryStructure.basicPercent,
      items: salaryStructure.items,
      remainderAllowanceTypeId: salaryStructure.remainderAllowanceTypeId,
    });
  }, [salaryStructure, grossBdt]);
  const allowanceName = React.useCallback(
    (id: string) => allowanceTypes.find((t) => t.id === id)?.name ?? 'Allowance',
    [allowanceTypes],
  );

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    const t = window.setTimeout(
      () => setDebouncedProfilesQuery(profilesQuery.trim()),
      300,
    );
    return () => window.clearTimeout(t);
  }, [profilesQuery]);

  React.useEffect(() => {
    setLinesPage(1);
  }, [yearMonth, debouncedQuery]);

  React.useEffect(() => {
    setProfilesPage(1);
  }, [debouncedProfilesQuery]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [periodList, orgSettings, types, structure] = await Promise.all([
        payrollApi.listPeriods(),
        payrollApi.getSettings(),
        payrollApi.listAllowanceTypes(),
        payrollApi.getSalaryStructure(),
      ]);
      setPeriods(periodList);
      setSettings(orgSettings);
      if (!monthPickedRef.current) {
        monthPickedRef.current = true;
        const cycleMonth = payrollYearMonthForDate(
          todayInDhaka(),
          orgSettings.payCycleStartDay,
        );
        if (cycleMonth !== yearMonth) {
          setYearMonth(cycleMonth);
          return;
        }
      }
      setAllowanceTypes(types);
      setSalaryStructure(structure);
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

  const refreshLines = React.useCallback(async () => {
    // Wait until period matches the selected month (avoids stale-month races).
    if (!period || period.yearMonth !== yearMonth) {
      setLines([]);
      setLinesTotal(0);
      return;
    }
    setLinesLoading(true);
    try {
      const sortBy = linesSort?.id as PayrollLineSortBy | undefined;
      const paged = await payrollApi.listPeriodLinesPaged(yearMonth, {
        q: debouncedQuery || undefined,
        page: linesPage,
        pageSize: linesPageSize,
        ...(sortBy
          ? { sortBy, sortDesc: linesSort?.desc ?? false }
          : {}),
      });
      setLines(paged.items);
      setLinesTotal(paged.total);
    } catch (e) {
      setLines([]);
      setLinesTotal(0);
      toast.error(e instanceof Error ? e.message : 'Failed to load payslips');
    } finally {
      setLinesLoading(false);
    }
  }, [
    period,
    yearMonth,
    debouncedQuery,
    linesPage,
    linesPageSize,
    linesSort?.desc,
    linesSort?.id,
  ]);

  const refreshProfiles = React.useCallback(async () => {
    setProfilesLoading(true);
    try {
      const sortBy = profilesSort?.id as PayrollProfileSortBy | undefined;
      const paged = await payrollApi.listProfilesPaged({
        q: debouncedProfilesQuery || undefined,
        page: profilesPage,
        pageSize: profilesPageSize,
        ...(sortBy
          ? { sortBy, sortDesc: profilesSort?.desc ?? false }
          : {}),
      });
      setProfiles(paged.items);
      setProfilesTotal(paged.total);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load profiles');
    } finally {
      setProfilesLoading(false);
    }
  }, [
    debouncedProfilesQuery,
    profilesPage,
    profilesPageSize,
    profilesSort?.desc,
    profilesSort?.id,
  ]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    void refreshLines();
  }, [refreshLines]);

  React.useEffect(() => {
    if (tab === 'salaries') void refreshProfiles();
  }, [tab, refreshProfiles]);

  const profileByEmployee = React.useMemo(() => {
    const map = new Map<string, EmployeeSalaryProfile>();
    for (const p of profiles) {
      if (!map.has(p.employeeId)) map.set(p.employeeId, p);
    }
    return map;
  }, [profiles]);

  const loadProfileIntoForm = React.useCallback(
    async (employeeId: string, preferred?: EmployeeSalaryProfile) => {
      setEditEmployeeId(employeeId);
      let p = preferred ?? profileByEmployee.get(employeeId);
      if (!p && employeeId) {
        try {
          const result = await payrollApi.listProfilesPaged({
            employeeId,
            page: 1,
            pageSize: 5,
          });
          p = result.items.find((row) => row.employeeId === employeeId);
        } catch {
          // Form falls back to defaults below
        }
      }
      const next: Record<string, string> = {};
      const modes: Record<string, 'fixed' | 'percent_basic' | 'percent_gross'> =
        {};
      const percents: Record<string, string> = {};
      for (const t of activeAllowanceTypes) {
        const fromProfile = p?.allowances?.find(
          (a) => a.allowanceTypeId === t.id,
        );
        next[t.id] = String(fromProfile?.amountBdt ?? 0);
        modes[t.id] = fromProfile?.mode ?? 'fixed';
        percents[t.id] = String(fromProfile?.percent ?? 0);
      }
      setAllowanceAmounts(next);
      setAllowanceModes(modes);
      setAllowancePercents(percents);
      if (!p) {
        setBasicBdt('5600');
        setGrossBdt('0');
        setBasicPercent('');
        setExpectedWorkingDays('');
        setLatePenaltyBdt('0');
        return;
      }
      setBasicBdt(String(p.basicBdt));
      setGrossBdt(String(p.grossBdt ?? 0));
      setBasicPercent(
        p.basicPercent != null && p.basicPercent !== undefined
          ? String(p.basicPercent)
          : '',
      );
      setExpectedWorkingDays(
        p.expectedWorkingDays != null ? String(p.expectedWorkingDays) : '',
      );
      setLatePenaltyBdt(String(p.latePenaltyBdt));
      setEffectiveFrom(p.effectiveFrom);
    },
    [profileByEmployee, activeAllowanceTypes],
  );

  const [payslipHiddenColumns, setPayslipHiddenColumns] =
    usePersistedHiddenColumns('hr.payroll.payslips.hiddenColumns', [
      'elDed',
      'otPay',
      'ppc',
    ]);
  const [salaryHiddenColumns, setSalaryHiddenColumns] =
    usePersistedHiddenColumns('hr.payroll.salaries.hiddenColumns');

  const payrollLineColumns = React.useMemo(
    () =>
      buildPayrollLineColumns({
        onSelect: setSelectedLine,
        hiddenColumns: payslipHiddenColumns,
      }),
    [payslipHiddenColumns],
  );

  async function fetchAllPayslipLines() {
    const sortBy = linesSort?.id as PayrollLineSortBy | undefined;
    const pageSize = 200;
    const items: PayrollLine[] = [];
    let page = 1;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < total) {
      const paged = await payrollApi.listPeriodLinesPaged(yearMonth, {
        q: debouncedQuery || undefined,
        page,
        pageSize,
        ...(sortBy
          ? { sortBy, sortDesc: linesSort?.desc ?? false }
          : {}),
      });
      total = paged.total;
      items.push(...paged.items);
      if (!paged.items.length) break;
      page += 1;
      if (page > 250) break;
    }
    return { items, total, truncated: items.length < total };
  }

  async function fetchAllSalaryProfiles() {
    const sortBy = profilesSort?.id as PayrollProfileSortBy | undefined;
    const pageSize = 200;
    const items: EmployeeSalaryProfile[] = [];
    let page = 1;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < total) {
      const paged = await payrollApi.listProfilesPaged({
        q: debouncedProfilesQuery || undefined,
        page,
        pageSize,
        ...(sortBy
          ? { sortBy, sortDesc: profilesSort?.desc ?? false }
          : {}),
      });
      total = paged.total;
      items.push(...paged.items);
      if (!paged.items.length) break;
      page += 1;
      if (page > 250) break;
    }
    return { items, total, truncated: items.length < total };
  }

  async function handlePayslipExport(
    format: TableExportFormat,
    brand: ReportBrand = payrollBrand,
  ) {
    if (!period || period.yearMonth !== yearMonth) {
      toast.error('Generate payroll for this month first');
      return;
    }
    const toastId = toast.loading('Preparing payslips export…');
    try {
      const { items, total, truncated } = await fetchAllPayslipLines();
      if (!items.length) {
        toast.error('Nothing to export for current filters', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(
        PAYROLL_LINE_EXPORT_COLUMNS,
        payslipHiddenColumns,
        items,
      );
      downloadTable(
        `payslips-${yearMonth}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        truncated
          ? `Exported ${items.length} of ${total} (narrow search if needed)`
          : format === 'pdf'
            ? `PDF ready · ${items.length} row(s)`
            : `${format.toUpperCase()} · ${items.length} row(s)`,
        { id: toastId },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed', {
        id: toastId,
      });
    }
  }

  async function handleSalaryProfilesExport(
    format: TableExportFormat,
    brand: ReportBrand = payrollBrand,
  ) {
    const toastId = toast.loading('Preparing salary profiles export…');
    try {
      const { items, total, truncated } = await fetchAllSalaryProfiles();
      if (!items.length) {
        toast.error('Nothing to export for current filters', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(
        SALARY_PROFILE_EXPORT_COLUMNS,
        salaryHiddenColumns,
        items,
      );
      downloadTable(
        'salary-profiles',
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        truncated
          ? `Exported ${items.length} of ${total} (narrow search if needed)`
          : format === 'pdf'
            ? `PDF ready · ${items.length} row(s)`
            : `${format.toUpperCase()} · ${items.length} row(s)`,
        { id: toastId },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed', {
        id: toastId,
      });
    }
  }

  const [deletingProfileId, setDeletingProfileId] = React.useState<string | null>(
    null,
  );

  async function handleDeleteProfile(profile: EmployeeSalaryProfile) {
    const label = profile.employeeName || 'this employee';
    if (
      !window.confirm(
        `Delete salary profile for ${label} from ${profile.effectiveFrom}? This cannot be undone.`,
      )
    ) {
      return;
    }
    setDeletingProfileId(profile.id);
    try {
      await payrollApi.deleteProfile(profile.id);
      toast.success('Salary profile deleted');
      if (editEmployeeId === profile.employeeId) {
        setEditEmployeeId('');
      }
      await refreshProfiles();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeletingProfileId(null);
    }
  }

  const salaryProfileColumns = React.useMemo(
    () =>
      buildSalaryProfileColumns({
        canManage,
        deletingId: deletingProfileId,
        hiddenColumns: salaryHiddenColumns,
        onEdit: (profile) => {
          setTab('salaries');
          void loadProfileIntoForm(profile.employeeId, profile);
        },
        onDelete: (profile) => void handleDeleteProfile(profile),
      }),
    [canManage, deletingProfileId, loadProfileIntoForm, salaryHiddenColumns],
  );

  const ownDraft = Boolean(
    period?.status === 'draft' &&
      settings.payrollRequireSeparateApprover &&
      user?.id &&
      period.generatedByUserId === user.id,
  );

  const runRange =
    period && period.yearMonth === yearMonth
      ? { from: period.periodFrom, to: period.periodTo }
      : payrollPeriodBounds(yearMonth, settings.payCycleStartDay);

  async function handleSaveSettings() {
    setBusy(true);
    try {
      const next = await payrollApi.updateSettings({
        deductionBase: settings.deductionBase,
        workingDaysMode: settings.workingDaysMode,
        fixedWorkingDays: settings.fixedWorkingDays,
        lateEveryDays: settings.lateEveryDays,
        lateDeductDays: settings.lateDeductDays,
        earlyLeaveEveryDays: settings.earlyLeaveEveryDays,
        earlyLeaveDeductDays: settings.earlyLeaveDeductDays,
        overtimeEnabled: settings.overtimeEnabled,
        overtimeGraceMinutes: settings.overtimeGraceMinutes,
        overtimeHoursPerDay: settings.overtimeHoursPerDay,
        overtimeMultiplier: settings.overtimeMultiplier,
        ppcRequireSeparateApprover: settings.ppcRequireSeparateApprover,
        payrollRequireSeparateApprover: settings.payrollRequireSeparateApprover,
        lateSmsEnabled: settings.lateSmsEnabled,
        lateSmsMessage: settings.lateSmsMessage,
        payCycleStartDay: settings.payCycleStartDay,
        salarySheetSignatures: settings.salarySheetSignatures
          .map((s) => ({ label: s.label.trim(), name: s.name.trim(), title: s.title.trim() }))
          .filter((s) => s.label),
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
      await refreshLines();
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

  async function handleSaveProfile() {
    if (!editEmployeeId) {
      toast.error('Select an employee');
      return;
    }
    if (structurePreview && structurePreview.remainderBdt < 0) {
      toast.error(
        `Gross is too low for the salary structure${
          salaryStructure?.minGrossBdt
            ? ` — minimum ৳${money(salaryStructure.minGrossBdt)}`
            : ''
        }`,
      );
      return;
    }
    if (structureOn && !(Number(grossBdt) > 0)) {
      toast.error('Enter the gross salary');
      return;
    }
    setBusy(true);
    try {
      if (structureOn && structurePreview) {
        await payrollApi.upsertProfile({
          employeeId: editEmployeeId,
          grossBdt: structurePreview.grossBdt,
          basicBdt: structurePreview.basicBdt,
          basicPercent: null,
          expectedWorkingDays: profileDaysOverride(expectedWorkingDays),
          latePenaltyBdt: Number(latePenaltyBdt) || 0,
          effectiveFrom,
        });
        toast.success('Salary profile saved');
        await refreshProfiles();
        return;
      }
      const gross = Number(grossBdt) || 0;
      const pct =
        basicPercent.trim() === '' ? null : Number(basicPercent) || 0;
      await payrollApi.upsertProfile({
        employeeId: editEmployeeId,
        basicBdt: Number(basicBdt) || 0,
        grossBdt: gross,
        basicPercent: pct,
        allowances: activeAllowanceTypes.map((t) => {
          const mode = allowanceModes[t.id] ?? 'fixed';
          if (mode === 'percent_basic' || mode === 'percent_gross') {
            return {
              allowanceTypeId: t.id,
              amountBdt: 0,
              mode,
              percent: Number(allowancePercents[t.id]) || 0,
            };
          }
          return {
            allowanceTypeId: t.id,
            amountBdt: Number(allowanceAmounts[t.id]) || 0,
            mode: 'fixed' as const,
          };
        }),
        expectedWorkingDays: profileDaysOverride(expectedWorkingDays),
        latePenaltyBdt: Number(latePenaltyBdt) || 0,
        effectiveFrom,
      });
      toast.success('Salary profile saved');
      await refreshProfiles();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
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
      description="Monthly salary runs from attendance cuts, incentive, staff purchases (PPC), and OT when enabled."
    >
      <div className={cn('flex flex-col', ORDER_PAGE_GAP)}>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/hr/staff-purchases">Staff purchases</Link>
          </Button>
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
        <LeaveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'run', label: 'Payroll run' },
            { value: 'salaries', label: 'Salaries' },
            { value: 'loans', label: 'Loans' },
            { value: 'settings', label: 'Rules' },
            { value: 'history', label: 'History' },
          ]}
        />

        {tab === 'run' ? (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <AttendanceMonthPicker
                  value={yearMonth}
                  onChange={setYearMonth}
                />
                <p className="text-xs text-muted-foreground">
                  Covers {formatPeriodRange(runRange.from, runRange.to)}
                </p>
              </div>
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
                    disabled={busy || ownDraft}
                    title={
                      ownDraft
                        ? 'You generated this payroll. Someone else must approve it.'
                        : undefined
                    }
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
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void payrollApi
                      .downloadSalarySheet(yearMonth)
                      .then(() => toast.success('Salary sheet downloaded'))
                      .catch((e) =>
                        toast.error(
                          e instanceof Error ? e.message : 'Download failed',
                        ),
                      )
                  }
                >
                  <FileSpreadsheet className="size-4" />
                  Excel salary sheet
                </Button>
              ) : null}
              {canManage &&
              period &&
              (period.status === 'approved' || period.status === 'paid') ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  title="Bank (BEFTN) and bKash / Nagad / Rocket transfer list"
                  onClick={() =>
                    void payrollApi
                      .downloadPaymentAdvice(yearMonth)
                      .then(() => toast.success('Payment file downloaded'))
                      .catch((e) =>
                        toast.error(
                          e instanceof Error ? e.message : 'Download failed',
                        ),
                      )
                  }
                >
                  <Landmark className="size-4" />
                  Payment file
                </Button>
              ) : null}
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
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {period.generatedByName ? (
                  <span>Generated by {period.generatedByName}</span>
                ) : null}
                {period.approvedByName ? (
                  <span>Approved by {period.approvedByName}</span>
                ) : null}
                {ownDraft ? (
                  <span className="text-amber-700 dark:text-amber-400">
                    You generated this payroll, so another person must approve it
                    (Rules → Payroll approval).
                  </span>
                ) : null}
              </div>
            ) : null}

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

            <PayrollPayItemEntriesCard
              yearMonth={yearMonth}
              canManage={canManage}
              periodStatus={
                period && period.yearMonth === yearMonth ? period.status : null
              }
            />

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    Payslips — {yearMonth}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="h-8 max-w-xs"
                      placeholder="Search employee…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    <ReportColumnsMenu
                      columns={[...PAYROLL_LINE_COLUMN_CHOICES]}
                      hidden={payslipHiddenColumns}
                      onHiddenChange={setPayslipHiddenColumns}
                    />
                    <ExportMenu
                      filename={`payslips-${yearMonth}`}
                      title={`Payslips ${yearMonth}`}
                      subtitle={formatPeriodRange(runRange.from, runRange.to)}
                      disabled={linesTotal === 0}
                      disabledHint={
                        !period || period.yearMonth !== yearMonth
                          ? 'Generate payroll for this month first'
                          : debouncedQuery
                            ? 'No payslips match your search'
                            : 'No payslips to export'
                      }
                      headers={[]}
                      rows={[[]]}
                      onExport={(format, brand) =>
                        void handlePayslipExport(format, brand)
                      }
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {loading || linesLoading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : !period ? (
                  <LeaveEmptyState
                    title="No payroll for this month"
                    description={
                      canManage
                        ? 'Generate a draft payroll run for this month.'
                        : 'Ask HR to generate payroll for this month.'
                    }
                  />
                ) : (
                  <CrmDataTable
                    columns={payrollLineColumns}
                    data={lines}
                    getRowId={(row) => row.id}
                    emptyMessage="No matching employees."
                    isLoading={linesLoading}
                    minTableWidth={1040}
                    density="compact"
                    entityLabel="payslips"
                    enableRowSelection={false}
                    showToolbar={false}
                    sort={linesSort}
                    onSortChange={(next) => {
                      setLinesSort(next);
                      setLinesPage(1);
                    }}
                    page={linesPage}
                    pageSize={linesPageSize}
                    total={linesTotal}
                    pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                    onPageChange={setLinesPage}
                    onPageSizeChange={(size) => {
                      setLinesPageSize(clampCrmPageSize(size, 25));
                      setLinesPage(1);
                    }}
                    showPagination={linesTotal > 0}
                  />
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
                                  ...((selectedLine.notEmployedDeductionBdt ??
                                    0) > 0
                                    ? ([
                                        [
                                          `Not employed (${selectedLine.notEmployedDays ?? 0} days)`,
                                          selectedLine.notEmployedDeductionBdt ??
                                            0,
                                        ],
                                      ] as [string, number][])
                                    : []),
                                  [
                                    'Unpaid leave deduction',
                                    selectedLine.unpaidLeaveDeductionBdt,
                                  ],
                                  [
                                    'Late penalty',
                                    selectedLine.latePenaltyBdt,
                                  ],
                                  [
                                    'Early leave deduction',
                                    selectedLine.earlyLeaveDeductionBdt ?? 0,
                                  ],
                                  [
                                    'Overtime pay',
                                    selectedLine.overtimePayBdt ?? 0,
                                  ],
                                  [
                                    'PPC deduction',
                                    selectedLine.productPurchaseDeductionBdt ??
                                      0,
                                  ],
                                  ...(selectedLine.payItems ?? []).map(
                                    (p) =>
                                      [
                                        p.kind === 'deduction'
                                          ? `${p.name} (deduction)`
                                          : p.name,
                                        p.amountBdt,
                                      ] as [string, number],
                                  ),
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
                      ...((selectedLine.notEmployedDeductionBdt ?? 0) > 0
                        ? ([
                            [
                              `Not employed (${selectedLine.notEmployedDays ?? 0} days)`,
                              selectedLine.notEmployedDeductionBdt ?? 0,
                            ],
                          ] as [string, number][])
                        : []),
                      [
                        'Unpaid leave deduction',
                        selectedLine.unpaidLeaveDeductionBdt,
                      ],
                      ['Late penalty', selectedLine.latePenaltyBdt],
                      [
                        'Early leave deduction',
                        selectedLine.earlyLeaveDeductionBdt ?? 0,
                      ],
                      ['Overtime pay', selectedLine.overtimePayBdt ?? 0],
                      [
                        'PPC deduction',
                        selectedLine.productPurchaseDeductionBdt ?? 0,
                      ],
                      ['Late count', selectedLine.lateCount],
                      ['Early leave count', selectedLine.earlyLeaveCount],
                      ['Expected days', selectedLine.expectedWorkingDays],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="rounded-lg border border-border/60 px-3 py-2"
                      >
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-medium tabular-nums">
                          {typeof value === 'number' &&
                          String(label).toLowerCase().includes('count')
                            ? value
                            : typeof value === 'number' &&
                                String(label) !== 'Expected days'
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
                      <EmployeePicker
                        value={editEmployeeId}
                        onChange={(v) => void loadProfileIntoForm(v)}
                        placeholder="Select employee"
                      />
                    </FormField>
                    <FormField label="Effective from">
                      <Input
                        type="date"
                        value={effectiveFrom}
                        onChange={(e) => setEffectiveFrom(e.target.value)}
                      />
                    </FormField>
                    <FormField
                      label="Own working days (optional)"
                      hint={`Leave empty to follow Rules (${orgDaysLabel(settings)}). Fill only if this employee needs a different day-rate.`}
                    >
                      <Input
                        type="number"
                        min={1}
                        max={31}
                        placeholder="Follows Rules"
                        value={expectedWorkingDays}
                        onChange={(e) =>
                          setExpectedWorkingDays(e.target.value)
                        }
                      />
                    </FormField>
                    <FormField label="Gross (BDT)">
                      <Input
                        type="number"
                        value={grossBdt}
                        onChange={(e) => {
                          const nextGross = e.target.value;
                          setGrossBdt(nextGross);
                          if (
                            !structureOn &&
                            Number(nextGross) > 0 &&
                            basicPercent.trim() !== ''
                          ) {
                            const pct = Number(basicPercent) || 0;
                            setBasicBdt(
                              String(
                                Math.round(
                                  ((Number(nextGross) || 0) * pct) / 100,
                                ),
                              ),
                            );
                          }
                        }}
                      />
                    </FormField>
                    {structureOn ? null : (
                    <>
                    <FormField label="Basic % of gross">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="e.g. 50"
                        value={basicPercent}
                        onChange={(e) => {
                          const nextPct = e.target.value;
                          setBasicPercent(nextPct);
                          if (
                            Number(grossBdt) > 0 &&
                            nextPct.trim() !== ''
                          ) {
                            const pct = Number(nextPct) || 0;
                            setBasicBdt(
                              String(
                                Math.round(
                                  ((Number(grossBdt) || 0) * pct) / 100,
                                ),
                              ),
                            );
                          }
                        }}
                      />
                    </FormField>
                    <FormField label="Basic (BDT)">
                      <Input
                        type="number"
                        value={basicBdt}
                        onChange={(e) => setBasicBdt(e.target.value)}
                        disabled={
                          Number(grossBdt) > 0 && basicPercent.trim() !== ''
                        }
                      />
                    </FormField>
                    {activeAllowanceTypes.map((t) => {
                      const mode = allowanceModes[t.id] ?? 'fixed';
                      return (
                        <div key={t.id} className="space-y-2 sm:col-span-2 lg:col-span-1">
                          <FormField label={t.name}>
                            <FormSelect
                              value={mode}
                              onChange={(v) =>
                                setAllowanceModes((prev) => ({
                                  ...prev,
                                  [t.id]: v as
                                    | 'fixed'
                                    | 'percent_basic'
                                    | 'percent_gross',
                                }))
                              }
                              options={[
                                { value: 'fixed', label: 'Fixed ৳' },
                                {
                                  value: 'percent_basic',
                                  label: '% of basic',
                                },
                                {
                                  value: 'percent_gross',
                                  label: '% of gross',
                                },
                              ]}
                            />
                          </FormField>
                          {mode === 'fixed' ? (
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
                          ) : (
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              placeholder="Percent"
                              value={allowancePercents[t.id] ?? '0'}
                              onChange={(e) =>
                                setAllowancePercents((prev) => ({
                                  ...prev,
                                  [t.id]: e.target.value,
                                }))
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                    </>
                    )}
                    <FormField label="Late flat penalty per late day (BDT)">
                      <Input
                        type="number"
                        value={latePenaltyBdt}
                        onChange={(e) => setLatePenaltyBdt(e.target.value)}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        If &gt; 0, overrides org late chunk rule for this
                        employee.
                      </p>
                    </FormField>
                  </div>
                  {structureOn ? (
                    <div className="space-y-2 rounded-lg bg-muted/40 p-3">
                      <p className="text-xs text-muted-foreground">
                        Salary structure is on — enter gross only. Basic and
                        allowances follow Rules → Salary structure.
                      </p>
                      {structurePreview ? (
                        <SalaryStructurePreview
                          breakdown={structurePreview}
                          typeName={allowanceName}
                        />
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Set gross + basic % to derive basic automatically.
                      Allowances can be fixed ৳ or % of basic/gross. Names come
                      from Rules → Org allowances (max{' '}
                      {PAYROLL_MAX_ALLOWANCE_TYPES}). Turn on Rules → Salary
                      structure to split everyone&apos;s gross automatically.
                    </p>
                  )}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">
                    Salary profiles ({profilesTotal})
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="h-8 max-w-xs"
                      placeholder="Search employee…"
                      value={profilesQuery}
                      onChange={(e) => setProfilesQuery(e.target.value)}
                    />
                    <ReportColumnsMenu
                      columns={[
                        { id: 'employee', label: 'Employee', locked: true },
                        { id: 'code', label: 'Code' },
                        { id: 'basic', label: 'Basic' },
                        { id: 'allowances', label: 'Allowances' },
                        { id: 'gross', label: 'Gross', locked: true },
                        { id: 'from', label: 'From' },
                      ]}
                      hidden={salaryHiddenColumns}
                      onHiddenChange={setSalaryHiddenColumns}
                    />
                    <ExportMenu
                      filename={`salary-profiles`}
                      title="Salary profiles"
                      disabled={profilesTotal === 0}
                      disabledHint={
                        debouncedProfilesQuery
                          ? 'No profiles match your search'
                          : 'Add a salary profile first'
                      }
                      headers={[]}
                      rows={[[]]}
                      onExport={(format, brand) =>
                        void handleSalaryProfilesExport(format, brand)
                      }
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
                {profilesLoading ? (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                ) : !profilesLoading &&
                  profilesTotal === 0 &&
                  !debouncedProfilesQuery ? (
                  <LeaveEmptyState
                    title="No salary profiles"
                    description="Add a salary profile per employee above."
                  />
                ) : !profilesLoading && profilesTotal === 0 ? (
                  <LeaveEmptyState
                    title="No matches"
                    description="Try clearing search."
                  />
                ) : (
                  <CrmDataTable
                    columns={salaryProfileColumns}
                    data={profiles}
                    getRowId={(row) => row.id}
                    emptyMessage="No salary profiles."
                    minTableWidth={720}
                    density="compact"
                    entityLabel="profiles"
                    enableRowSelection={false}
                    showToolbar={false}
                    isLoading={profilesLoading}
                    sort={profilesSort}
                    onSortChange={(next) => {
                      setProfilesSort(next);
                      setProfilesPage(1);
                    }}
                    page={profilesPage}
                    pageSize={profilesPageSize}
                    total={profilesTotal}
                    pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                    onPageChange={setProfilesPage}
                    onPageSizeChange={(size) => {
                      setProfilesPageSize(clampCrmPageSize(size, 25));
                      setProfilesPage(1);
                    }}
                    showPagination={profilesTotal > 0}
                  />
                )}
              </CardContent>
            </Card>
          </>
        ) : null}

        {tab === 'settings' ? (
          <div className="space-y-4">
            <SalaryStructureCard
              structure={salaryStructure}
              allowanceTypes={activeAllowanceTypes}
              canManage={canManage}
              onSaved={setSalaryStructure}
            />
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Org payroll rules (applies to everyone)
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
                <p className="text-sm text-muted-foreground">
                  Absent, unpaid leave, and half-day cuts use these rules. Gross =
                  basic + allowances (incentive is never cut). Late, early leave,
                  overtime pay, and staff purchase (PPC) rules apply on regenerate.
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
                  <FormField
                    label="Pay period starts on day (1–28)"
                    hint={payCycleHint(settings.payCycleStartDay)}
                  >
                    <Input
                      type="number"
                      min={1}
                      max={PAYROLL_MAX_CYCLE_START_DAY}
                      value={settings.payCycleStartDay}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          payCycleStartDay: Math.min(
                            PAYROLL_MAX_CYCLE_START_DAY,
                            Math.max(1, Math.trunc(Number(e.target.value)) || 1),
                          ),
                        }))
                      }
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
                          label: 'Days in the pay period (28–31)',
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
                  A flat late penalty on the employee replaces this rule.
                  Payroll uses this same rule when the month is generated.
                  The SMS only tells the employee that amount. It does not cut twice.
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={settings.lateSmsEnabled}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        lateSmsEnabled: e.target.checked,
                      }))
                    }
                  />
                  SMS the employee when they are late
                </label>
                <FormField
                  label="Late SMS"
                  hint="Write this in Bangla or English. Tokens: {employee_name} {employee_id} {date} {late_minutes} {late_count} {policy_line} {deducted_amount} {this_deduction}. One text per late day. Needs Settings → SMS turned on, and a mobile on the employee."
                >
                  <FormTextarea
                    rows={4}
                    maxLength={500}
                    value={settings.lateSmsMessage}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        lateSmsMessage: e.target.value,
                      }))
                    }
                  />
                </FormField>
                <p className="text-xs text-muted-foreground">
                  Preview: {previewLateSms(settings)}
                </p>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <p className="text-sm font-medium">Early leave deduct</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Every N early-leave days">
                      <Input
                        type="number"
                        min={0}
                        max={31}
                        value={settings.earlyLeaveEveryDays}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            earlyLeaveEveryDays: Number(e.target.value) || 0,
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
                        value={settings.earlyLeaveDeductDays}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            earlyLeaveDeductDays: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </FormField>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Same pattern as late: every{' '}
                    <strong>{settings.earlyLeaveEveryDays || '—'}</strong>{' '}
                    early leave → cut{' '}
                    <strong>{settings.earlyLeaveDeductDays || 0}</strong>{' '}
                    day(s) of {settings.deductionBase}. 0 every = disabled.
                  </p>
                </div>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <p className="text-sm font-medium">Overtime pay</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Overtime enabled">
                      <FormSelect
                        value={settings.overtimeEnabled ? 'yes' : 'no'}
                        onChange={(v) =>
                          setSettings((s) => ({
                            ...s,
                            overtimeEnabled: v === 'yes',
                          }))
                        }
                        options={[
                          { value: 'no', label: 'Disabled' },
                          { value: 'yes', label: 'Enabled' },
                        ]}
                        placeholder="Select"
                        searchable={false}
                      />
                    </FormField>
                    <FormField label="Grace minutes after shift end">
                      <Input
                        type="number"
                        min={0}
                        max={240}
                        value={settings.overtimeGraceMinutes}
                        disabled={!settings.overtimeEnabled}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            overtimeGraceMinutes: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </FormField>
                    <FormField label="Hours per day (for OT rate)">
                      <Input
                        type="number"
                        min={1}
                        max={24}
                        step="0.5"
                        value={settings.overtimeHoursPerDay}
                        disabled={!settings.overtimeEnabled}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            overtimeHoursPerDay: Number(e.target.value) || 8,
                          }))
                        }
                      />
                    </FormField>
                    <FormField label="OT multiplier">
                      <Input
                        type="number"
                        min={1}
                        max={5}
                        step="0.1"
                        value={settings.overtimeMultiplier}
                        disabled={!settings.overtimeEnabled}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            overtimeMultiplier: Number(e.target.value) || 1.5,
                          }))
                        }
                      />
                    </FormField>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    OT pay = minutes past shift end (after grace) × (day rate ÷
                    hours per day) × multiplier. Day rate uses the same base as
                    absence cuts ({settings.deductionBase}).
                  </p>
                </div>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <p className="text-sm font-medium">Payroll approval</p>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="payroll-separate-approver"
                      checked={settings.payrollRequireSeparateApprover}
                      onCheckedChange={(checked) =>
                        setSettings((s) => ({
                          ...s,
                          payrollRequireSeparateApprover: checked === true,
                        }))
                      }
                    />
                    <Label
                      htmlFor="payroll-separate-approver"
                      className="cursor-pointer text-sm font-normal leading-snug"
                    >
                      Payroll needs a second approver
                    </Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Recommended. The person who generates a month&apos;s payroll
                    cannot approve it, so every salary run is checked by two
                    people. Turn off only if one person runs payroll alone.
                  </p>
                </div>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <p className="text-sm font-medium">Staff purchases</p>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="ppc-separate-approver"
                      checked={settings.ppcRequireSeparateApprover}
                      onCheckedChange={(checked) =>
                        setSettings((s) => ({
                          ...s,
                          ppcRequireSeparateApprover: checked === true,
                        }))
                      }
                    />
                    <Label
                      htmlFor="ppc-separate-approver"
                      className="cursor-pointer text-sm font-normal leading-snug"
                    >
                      Require different approver than creator
                    </Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    When enabled, the person who created a staff purchase cannot
                    approve it. Approval cuts stock and adds a PPC deduction on
                    payroll generate.
                  </p>
                </div>

                <div className="space-y-3 border-t border-border/60 pt-4">
                  <p className="text-sm font-medium">Salary sheet sign-off</p>
                  <p className="text-xs text-muted-foreground">
                    Boxes printed under the Excel salary sheet, left to right.
                  </p>
                  <SalarySheetSignaturesEditor
                    value={settings.salarySheetSignatures}
                    disabled={!canManage || busy}
                    onChange={(next) =>
                      setSettings((s) => ({ ...s, salarySheetSignatures: next }))
                    }
                  />
                </div>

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

            <PayrollPayItemsCard canManage={canManage} />
          </div>
        ) : null}

        {tab === 'loans' ? <PayrollLoansCard canManage={canManage} /> : null}

        {tab === 'history' ? (
          <>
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
          <PayrollActivityCard />
          </>
        ) : null}
      </div>
    </PageShell>
  );
}

function profileDaysOverride(value: string): number | null {
  const n = Math.trunc(Number(value));
  return value.trim() !== '' && n >= 1 && n <= 31 ? n : null;
}

function orgDaysLabel(settings: PayrollOrgSettings): string {
  return settings.workingDaysMode === 'calendar'
    ? 'days in the pay period'
    : `${settings.fixedWorkingDays || 26} days`;
}

function todayInDhaka(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatPeriodRange(from: string, to: string): string {
  const fmt = (ymd: string) =>
    new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return `${fmt(from)} – ${fmt(to)}`;
}

function payCycleHint(startDay: number): string {
  if (startDay <= 1) return 'Day 1 = calendar month (1st to last day).';
  return `Example: October payroll = ${startDay} Sep – ${startDay - 1} Oct. Each pay month is named after the month it ends in.`;
}

function previewLateSms(settings: PayrollOrgSettings): string {
  const policyLine =
    settings.lateEveryDays > 0 && settings.lateDeductDays > 0
      ? `Every ${settings.lateEveryDays} late days, ${settings.lateDeductDays} day(s) of ${settings.deductionBase} salary is cut.`
      : 'Late days do not cut salary under the current policy.';
  const sample: Record<string, string> = {
    employee_name: 'Rina',
    employee_id: 'EMP-1007',
    date: '2026-10-24',
    late_minutes: '25',
    late_count: '3',
    policy_line: policyLine,
    deducted_amount: '1000',
    this_deduction: '1000',
  };
  let text = settings.lateSmsMessage.trim() || DEFAULT_LATE_SMS_MESSAGE;
  for (const [key, value] of Object.entries(sample)) {
    text = text.replaceAll(`{${key}}`, value);
  }
  return text;
}
