'use client';

import type { AttendanceEmployee } from '@laam/types';
import {
  Eye,
  MoreHorizontal,
  Pencil,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';

import type { CrmColumnDef, ExportColumnDef } from '@/components/data-table';
import { DataTableEmptyValue } from '@/components/data-table/cells';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export const EMPLOYEE_EXPORT_COLUMNS: ExportColumnDef<AttendanceEmployee>[] = [
  { id: 'employee', label: 'Name', locked: true, value: (r) => r.name },
  {
    id: 'employeeId',
    label: 'Code',
    value: (r) => r.employeeCode ?? '',
  },
  { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
  { id: 'email', label: 'Email', value: (r) => r.email ?? '' },
  { id: 'phone', label: 'Phone', value: (r) => r.phone ?? '' },
  {
    id: 'designation',
    label: 'Designation',
    value: (r) => r.designation ?? '',
  },
  {
    id: 'department',
    label: 'Department',
    value: (r) => r.department ?? '',
  },
  {
    id: 'joiningDate',
    label: 'Joined',
    value: (r) => (r.joiningDate ? formatDate(r.joiningDate) : ''),
  },
  {
    id: 'tenure',
    label: 'Tenure',
    value: (r) => formatJobDuration(r.joiningDate),
  },
  {
    id: 'manager',
    label: 'Manager',
    value: (r) => r.managerName ?? '',
  },
  {
    id: 'status',
    label: 'Status',
    locked: true,
    value: (r) => (r.isActive ? 'active' : 'inactive'),
  },
  {
    id: 'crm',
    label: 'CRM access',
    value: (r) =>
      r.userId
        ? r.userStatus === 'invited'
          ? 'crm_invited'
          : r.userStatus === 'suspended'
            ? 'crm_suspended'
            : 'crm_active'
        : 'hr_only',
  },
];

export const EMPLOYEE_COLUMN_CHOICES = [
  { id: 'employeeId', label: 'Employee ID' },
  { id: 'employee', label: 'Employee', locked: true },
  { id: 'pin', label: 'PIN' },
  { id: 'designation', label: 'Designation' },
  { id: 'department', label: 'Department' },
  { id: 'phone', label: 'Phone' },
  { id: 'email', label: 'Email' },
  { id: 'joiningDate', label: 'Joined' },
  { id: 'tenure', label: 'Tenure' },
  { id: 'manager', label: 'Manager' },
  { id: 'status', label: 'Status', locked: true },
  { id: 'crm', label: 'CRM access' },
] as const;

const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
};

function employeeInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export type EmployeeTableActions = {
  canManage: boolean;
  busy?: boolean;
  onView: (row: AttendanceEmployee) => void;
  onEdit: (row: AttendanceEmployee) => void;
  onDeactivate: (row: AttendanceEmployee) => void;
  onReactivate: (row: AttendanceEmployee) => void;
  onDelete: (row: AttendanceEmployee) => void;
};

function CrmAccessBadge({ emp }: { emp: AttendanceEmployee }) {
  if (!emp.userId) {
    return (
      <Badge
        variant="outline"
        className="h-5 shrink-0 px-1.5 text-[10px] font-normal text-muted-foreground"
      >
        HR only
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className={cn(
        'h-5 shrink-0 px-1.5 text-[10px] font-normal capitalize',
        emp.userStatus === 'invited' &&
          'border-amber-500/40 text-amber-700 dark:text-amber-300',
        emp.userStatus === 'suspended' && 'text-muted-foreground',
        emp.userStatus === 'active' &&
          'border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
      )}
    >
      {emp.userStatus === 'invited'
        ? 'CRM invited'
        : emp.userStatus === 'suspended'
          ? 'CRM suspended'
          : 'CRM active'}
    </Badge>
  );
}

export function EmployeeIdentityCell({
  emp,
  onView,
  hidePin,
  hideCrm,
  hideEmail,
}: {
  emp: AttendanceEmployee;
  onView: (row: AttendanceEmployee) => void;
  hidePin?: boolean;
  hideCrm?: boolean;
  hideEmail?: boolean;
}) {
  const profileIncomplete = !emp.department?.trim() || !emp.designation?.trim();

  return (
    <div className="flex min-w-[260px] items-start gap-3 py-0.5">
      <Avatar className="size-11 shrink-0 rounded-md ring-1 ring-border">
        {emp.imageUrl ? (
          <AvatarImage
            src={emp.imageUrl}
            alt=""
            className="rounded-md object-cover"
          />
        ) : null}
        <AvatarFallback className="rounded-md text-xs font-medium">
          {employeeInitials(emp.name)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 space-y-1">
        <button
          type="button"
          className="block max-w-full break-words rounded-sm text-left text-sm font-medium leading-snug text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => onView(emp)}
          title={`Open profile · ${emp.name}`}
        >
          {emp.name}
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          {!hidePin ? (
            <span className="text-xs text-muted-foreground">
              {[emp.employeeCode, `PIN ${emp.devicePin}`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : emp.employeeCode ? (
            <span className="text-xs text-muted-foreground">
              {emp.employeeCode}
            </span>
          ) : null}
          {!hideCrm ? <CrmAccessBadge emp={emp} /> : null}
        </div>
        {!hideEmail && emp.email ? (
          <div
            className="break-all text-[11px] leading-snug text-muted-foreground"
            title={emp.email}
          >
            {emp.email}
          </div>
        ) : emp.employmentType ? (
          <div className="text-[11px] text-muted-foreground">
            {EMPLOYMENT_LABEL[emp.employmentType] ?? emp.employmentType}
          </div>
        ) : null}
        {profileIncomplete ? (
          <p className="text-[10px] text-amber-700 dark:text-amber-300">
            Add department & designation
          </p>
        ) : null}
      </div>
    </div>
  );
}

function EmployeeActionsMenu({
  emp,
  actions,
}: {
  emp: AttendanceEmployee;
  actions: EmployeeTableActions;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="size-8"
          disabled={actions.busy}
          aria-label={`Actions for ${emp.name}`}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={() => actions.onView(emp)}>
          <Eye className="size-4" />
          View
        </DropdownMenuItem>
        {actions.canManage ? (
          <>
            <DropdownMenuItem onClick={() => actions.onEdit(emp)}>
              <Pencil className="size-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {emp.isActive ? (
              <DropdownMenuItem
                onClick={() => actions.onDeactivate(emp)}
              >
                <UserMinus className="size-4" />
                Deactivate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => actions.onReactivate(emp)}>
                <UserPlus className="size-4" />
                Reactivate
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => actions.onDelete(emp)}
            >
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function buildEmployeeTableColumns(
  actions: EmployeeTableActions,
  hiddenColumns?: Set<string>,
): CrmColumnDef<AttendanceEmployee>[] {
  const hide = hiddenColumns ?? new Set<string>();
  const cols: CrmColumnDef<AttendanceEmployee>[] = [
    {
      id: 'employeeId',
      accessorFn: (row) => row.employeeCode ?? '',
      header: 'Employee ID',
      enableSorting: true,
      size: 120,
      meta: { priority: 'secondary', label: 'Employee ID' },
      cell: ({ row }) =>
        row.original.employeeCode?.trim() ? (
          <span className="font-mono text-sm">{row.original.employeeCode}</span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'employee',
      accessorKey: 'name',
      header: 'Employee',
      enableSorting: true,
      size: 320,
      minSize: 280,
      meta: {
        priority: 'primary',
        label: 'Employee',
        headerClassName: 'min-w-[280px]',
        cellClassName: 'min-w-[280px] max-w-[420px]',
      },
      cell: ({ row }) => (
        <EmployeeIdentityCell
          emp={row.original}
          onView={actions.onView}
          hidePin={hide.has('pin')}
          hideCrm={hide.has('crm')}
          hideEmail={hide.has('email')}
        />
      ),
    },
    {
      id: 'designation',
      accessorKey: 'designation',
      header: 'Designation',
      enableSorting: true,
      meta: { priority: 'secondary', label: 'Designation' },
      cell: ({ row }) =>
        row.original.designation ? (
          <span className="text-sm">{row.original.designation}</span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'department',
      accessorKey: 'department',
      header: 'Department',
      enableSorting: true,
      meta: { priority: 'secondary', label: 'Department' },
      cell: ({ row }) =>
        row.original.department ? (
          <span className="text-sm">{row.original.department}</span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'phone',
      accessorKey: 'phone',
      header: 'Phone',
      enableSorting: false,
      meta: { priority: 'hidden-mobile', label: 'Phone' },
      cell: ({ row }) =>
        row.original.phone ? (
          <span className="tabular-nums text-sm">{row.original.phone}</span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'joiningDate',
      accessorKey: 'joiningDate',
      header: 'Joined',
      enableSorting: true,
      size: 88,
      minSize: 80,
      maxSize: 100,
      meta: {
        priority: 'hidden-mobile',
        label: 'Joined',
        headerClassName: 'w-[88px] px-2',
        cellClassName: 'w-[88px] px-2',
      },
      cell: ({ row }) =>
        row.original.joiningDate ? (
          <span className="tabular-nums text-xs text-muted-foreground">
            {formatDate(row.original.joiningDate)}
          </span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'tenure',
      header: 'Tenure',
      enableSorting: true,
      size: 72,
      minSize: 64,
      maxSize: 88,
      meta: {
        priority: 'hidden-mobile',
        label: 'Tenure',
        headerClassName: 'w-[72px] px-2',
        cellClassName: 'w-[72px] px-2',
      },
      cell: ({ row }) => (
        <span className="tabular-nums text-xs text-muted-foreground">
          {formatJobDuration(row.original.joiningDate)}
        </span>
      ),
    },
    {
      id: 'manager',
      accessorKey: 'managerName',
      header: 'Manager',
      enableSorting: false,
      meta: { priority: 'hidden-mobile', label: 'Manager' },
      cell: ({ row }) =>
        row.original.managerName ? (
          <span className="text-sm">{row.original.managerName}</span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'status',
      accessorKey: 'isActive',
      header: 'Status',
      enableSorting: true,
      size: 84,
      minSize: 76,
      maxSize: 96,
      meta: {
        priority: 'primary',
        label: 'Status',
        headerClassName: 'w-[84px] px-2',
        cellClassName: 'w-[84px] px-2',
      },
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={cn(
            'px-1.5 text-[10px] capitalize',
            row.original.isActive
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {row.original.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      size: 56,
      minSize: 48,
      maxSize: 64,
      meta: {
        priority: 'primary',
        label: 'Actions',
        align: 'middle',
        headerClassName: 'w-14 px-1',
        cellClassName: 'w-14 px-1',
      },
      cell: ({ row }) => (
        <div className="flex justify-end">
          <EmployeeActionsMenu emp={row.original} actions={actions} />
        </div>
      ),
    },
  ];
  return cols.filter((col) => {
    if (!col.id || col.id === 'actions') return true;
    if (col.id === 'pin' || col.id === 'email' || col.id === 'crm') return false;
    return !hide.has(col.id);
  });
}
