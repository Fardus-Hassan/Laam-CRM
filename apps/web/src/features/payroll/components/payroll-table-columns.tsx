'use client';

import type { EmployeeSalaryProfile, PayrollLine } from '@laam/types';

import type { CrmColumnDef, ExportColumnDef } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export const PAYROLL_LINE_EXPORT_COLUMNS: ExportColumnDef<PayrollLine>[] = [
  {
    id: 'employee',
    label: 'Employee',
    locked: true,
    value: (r) => r.employeeName,
  },
  { id: 'code', label: 'Code', value: (r) => r.employeeCode ?? '' },
  { id: 'department', label: 'Department', value: (r) => r.department ?? '' },
  { id: 'basic', label: 'Basic', value: (r) => r.basicBdt },
  { id: 'allowances', label: 'Allowances', value: (r) => r.allowancesBdt },
  {
    id: 'incentive',
    label: 'Incentive',
    value: (r) =>
      r.incentiveBdt + r.attendanceBonusBdt + r.specialBonusBdt,
  },
  { id: 'absent', label: 'Absent days', value: (r) => r.absentDays },
  { id: 'deductions', label: 'Deductions', value: (r) => r.deductionsBdt },
  {
    id: 'elDed',
    label: 'EL deduction',
    value: (r) => r.earlyLeaveDeductionBdt ?? 0,
  },
  { id: 'otPay', label: 'OT pay', value: (r) => r.overtimePayBdt ?? 0 },
  {
    id: 'ppc',
    label: 'PPC',
    value: (r) => r.productPurchaseDeductionBdt ?? 0,
  },
  { id: 'net', label: 'Net', locked: true, value: (r) => r.netBdt },
];

export const PAYROLL_LINE_COLUMN_CHOICES = [
  { id: 'employee', label: 'Employee', locked: true },
  { id: 'code', label: 'Code' },
  { id: 'department', label: 'Department' },
  { id: 'basic', label: 'Basic' },
  { id: 'allowances', label: 'Allowances' },
  { id: 'incentive', label: 'Incentive' },
  { id: 'absent', label: 'Absent' },
  { id: 'deductions', label: 'Deductions' },
  { id: 'elDed', label: 'EL' },
  { id: 'otPay', label: 'OT' },
  { id: 'ppc', label: 'PPC' },
  { id: 'net', label: 'Net', locked: true },
] as const;

export const SALARY_PROFILE_EXPORT_COLUMNS: ExportColumnDef<EmployeeSalaryProfile>[] =
  [
    {
      id: 'employee',
      label: 'Employee',
      locked: true,
      value: (r) => r.employeeName,
    },
    { id: 'code', label: 'Code', value: (r) => r.employeeCode ?? '' },
    { id: 'basic', label: 'Basic', value: (r) => r.basicBdt },
    {
      id: 'allowances',
      label: 'Allowances',
      value: (r) => r.allowancesTotalBdt,
    },
    { id: 'gross', label: 'Gross', locked: true, value: (r) => r.grossBdt },
    { id: 'from', label: 'From', value: (r) => r.effectiveFrom },
  ];

export function buildPayrollLineColumns(actions: {
  onSelect: (line: PayrollLine) => void;
  hiddenColumns?: Set<string>;
}): CrmColumnDef<PayrollLine>[] {
  const hide = actions.hiddenColumns ?? new Set<string>();
  const cols: CrmColumnDef<PayrollLine>[] = [
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      meta: { priority: 'primary', label: 'Employee' },
      enableSorting: true,
      cell: ({ row }) => {
        const line = row.original;
        return (
          <div>
            <EmployeeNameLink
              employeeId={line.employeeId}
              name={line.employeeName}
            />
            <button
              type="button"
              className="mt-0.5 text-[11px] text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => actions.onSelect(line)}
            >
              Payslip details
            </button>
          </div>
        );
      },
    },
    {
      id: 'code',
      accessorKey: 'employeeCode',
      header: 'Code',
      meta: { priority: 'secondary', label: 'Code', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {row.original.employeeCode || '—'}
        </span>
      ),
    },
    {
      id: 'department',
      accessorKey: 'department',
      header: 'Dept',
      meta: { priority: 'hidden-mobile', label: 'Department', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.department || '—'}
        </span>
      ),
    },
    {
      id: 'basic',
      accessorKey: 'basicBdt',
      header: 'Basic',
      meta: { priority: 'secondary', label: 'Basic', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums">৳{money(row.original.basicBdt)}</span>
      ),
    },
    {
      id: 'allowances',
      accessorKey: 'allowancesBdt',
      header: 'Allow.',
      meta: { priority: 'secondary', label: 'Allowances', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums">
          ৳{money(row.original.allowancesBdt)}
        </span>
      ),
    },
    {
      id: 'incentive',
      header: 'Incentive',
      meta: { priority: 'secondary', label: 'Incentive', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => {
        const line = row.original;
        return (
          <span className="tabular-nums">
            ৳
            {money(
              line.incentiveBdt +
                line.attendanceBonusBdt +
                line.specialBonusBdt,
            )}
          </span>
        );
      },
    },
    {
      id: 'absent',
      header: 'Absent',
      meta: { priority: 'hidden-mobile', label: 'Absent', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => {
        const line = row.original;
        return (
          <span className="tabular-nums">
            {line.absentDays}
            {line.unpaidLeaveDays ? ` +${line.unpaidLeaveDays} UL` : ''}
          </span>
        );
      },
    },
    {
      id: 'deductions',
      accessorKey: 'deductionsBdt',
      header: 'Deductions',
      meta: { priority: 'secondary', label: 'Deductions', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums text-amber-800 dark:text-amber-300">
          ৳{money(row.original.deductionsBdt)}
        </span>
      ),
    },
    {
      id: 'elDed',
      header: 'EL',
      meta: {
        priority: 'hidden-mobile',
        label: 'Early leave deduction',
        align: 'middle',
      },
      enableSorting: false,
      cell: ({ row }) => {
        const n = row.original.earlyLeaveDeductionBdt ?? 0;
        if (!n) return <span className="text-muted-foreground">—</span>;
        return (
          <span className="tabular-nums text-amber-800 dark:text-amber-300">
            ৳{money(n)}
          </span>
        );
      },
    },
    {
      id: 'otPay',
      header: 'OT',
      meta: { priority: 'hidden-mobile', label: 'Overtime pay', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => {
        const n = row.original.overtimePayBdt ?? 0;
        if (!n) return <span className="text-muted-foreground">—</span>;
        return (
          <span className="tabular-nums text-emerald-800 dark:text-emerald-300">
            ৳{money(n)}
          </span>
        );
      },
    },
    {
      id: 'ppc',
      header: 'PPC',
      meta: { priority: 'hidden-mobile', label: 'PPC', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => {
        const n = row.original.productPurchaseDeductionBdt ?? 0;
        if (!n) return <span className="text-muted-foreground">—</span>;
        return (
          <span className="tabular-nums text-amber-800 dark:text-amber-300">
            ৳{money(n)}
          </span>
        );
      },
    },
    {
      id: 'net',
      accessorKey: 'netBdt',
      header: 'Net',
      meta: { priority: 'primary', label: 'Net', align: 'middle' },
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          ৳{money(row.original.netBdt)}
        </span>
      ),
    },
  ];
  return cols.filter((col) => {
    if (!col.id) return true;
    return !hide.has(col.id);
  });
}

export function buildSalaryProfileColumns(actions: {
  canManage: boolean;
  onEdit: (profile: EmployeeSalaryProfile) => void;
  onDelete?: (profile: EmployeeSalaryProfile) => void;
  deletingId?: string | null;
  hiddenColumns?: Set<string>;
}): CrmColumnDef<EmployeeSalaryProfile>[] {
  const hide = actions.hiddenColumns ?? new Set<string>();
  const cols: CrmColumnDef<EmployeeSalaryProfile>[] = [
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      enableSorting: true,
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) => (
        <EmployeeNameLink
          employeeId={row.original.employeeId}
          name={row.original.employeeName}
        />
      ),
    },
    {
      id: 'code',
      accessorKey: 'employeeCode',
      header: 'Code',
      meta: { priority: 'secondary', label: 'Code', align: 'middle' },
      enableSorting: false,
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {row.original.employeeCode || '—'}
        </span>
      ),
    },
    {
      id: 'basic',
      accessorKey: 'basicBdt',
      header: 'Basic',
      meta: { priority: 'secondary', label: 'Basic', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums">৳{money(row.original.basicBdt)}</span>
      ),
    },
    {
      id: 'allowances',
      accessorKey: 'allowancesTotalBdt',
      header: 'Allowances',
      meta: { priority: 'secondary', label: 'Allowances', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums">
          ৳{money(row.original.allowancesTotalBdt)}
        </span>
      ),
    },
    {
      id: 'gross',
      accessorKey: 'grossBdt',
      header: 'Gross',
      meta: { priority: 'primary', label: 'Gross', align: 'middle' },
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          ৳{money(row.original.grossBdt)}
        </span>
      ),
    },
    {
      id: 'from',
      accessorKey: 'effectiveFrom',
      header: 'From',
      meta: { priority: 'secondary', label: 'From', align: 'middle' },
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {row.original.effectiveFrom}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { priority: 'primary', label: 'Actions', align: 'middle' },
      size: 140,
      cell: ({ row }) =>
        actions.canManage ? (
          <div className="flex items-center justify-end gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => actions.onEdit(row.original)}
            >
              Edit
            </Button>
            {actions.onDelete ? (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={actions.deletingId === row.original.id}
                onClick={() => actions.onDelete?.(row.original)}
              >
                Delete
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];
  return cols.filter((col) => {
    if (!col.id || col.id === 'actions') return true;
    return !hide.has(col.id);
  });
}
