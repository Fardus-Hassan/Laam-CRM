'use client';

import type { EmployeeSalaryProfile, PayrollLine } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Button } from '@/components/ui/button';

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

export function buildPayrollLineColumns(actions: {
  onSelect: (line: PayrollLine) => void;
}): CrmColumnDef<PayrollLine>[] {
  return [
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) => {
        const line = row.original;
        return (
          <button
            type="button"
            className="text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => actions.onSelect(line)}
          >
            <div className="font-medium">{line.employeeName}</div>
            <div className="text-xs text-muted-foreground">
              {[line.employeeCode, line.department].filter(Boolean).join(' · ') ||
                '—'}
            </div>
          </button>
        );
      },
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
}

export function buildSalaryProfileColumns(actions: {
  canManage: boolean;
  onEdit: (profile: EmployeeSalaryProfile) => void;
  onDelete?: (profile: EmployeeSalaryProfile) => void;
  deletingId?: string | null;
}): CrmColumnDef<EmployeeSalaryProfile>[] {
  return [
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.employeeName}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.employeeCode || '—'}
          </div>
        </div>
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
}
