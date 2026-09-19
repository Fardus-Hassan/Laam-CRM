'use client';

import type { AttendanceEmployee } from '@laam/types';
import { Eye, Pencil, UserMinus, UserPlus } from 'lucide-react';

import type { CrmColumnDef } from '@/components/data-table';
import { DataTableEmptyValue } from '@/components/data-table/cells';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { cn } from '@/lib/utils';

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
};

export function buildEmployeeTableColumns(
  actions: EmployeeTableActions,
): CrmColumnDef<AttendanceEmployee>[] {
  return [
    {
      id: 'employee',
      accessorKey: 'name',
      header: 'Employee',
      size: 320,
      minSize: 280,
      meta: {
        priority: 'primary',
        label: 'Employee',
        headerClassName: 'min-w-[280px]',
        cellClassName: 'min-w-[280px] max-w-[420px]',
      },
      cell: ({ row }) => {
        const emp = row.original;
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
                className="block max-w-full break-words rounded-sm text-left text-sm font-medium leading-snug hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => actions.onView(emp)}
              >
                {emp.name}
              </button>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">
                  {[emp.employeeCode, `PIN ${emp.devicePin}`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {emp.userId ? (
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
                ) : (
                  <Badge
                    variant="outline"
                    className="h-5 shrink-0 px-1.5 text-[10px] font-normal text-muted-foreground"
                  >
                    HR only
                  </Badge>
                )}
              </div>
              {emp.email ? (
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
            </div>
          </div>
        );
      },
    },
    {
      id: 'designation',
      accessorKey: 'designation',
      header: 'Designation',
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
            {row.original.joiningDate}
          </span>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'tenure',
      header: 'Tenure',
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
      size: 280,
      minSize: 260,
      meta: {
        priority: 'primary',
        label: 'Actions',
        align: 'middle',
        headerClassName: 'min-w-[260px]',
        cellClassName: 'min-w-[260px] whitespace-nowrap',
      },
      cell: ({ row }) => {
        const emp = row.original;
        return (
          <div className="flex flex-nowrap items-center justify-end gap-0.5">
            <Button
              size="sm"
              variant="ghost"
              disabled={actions.busy}
              onClick={() => actions.onView(emp)}
            >
              <Eye className="size-3.5" />
              View
            </Button>
            {actions.canManage ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={actions.busy}
                  onClick={() => actions.onEdit(emp)}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
                {emp.isActive ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={actions.busy}
                    onClick={() => actions.onDeactivate(emp)}
                  >
                    <UserMinus className="size-3.5" />
                    Deactivate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={actions.busy}
                    onClick={() => actions.onReactivate(emp)}
                  >
                    <UserPlus className="size-3.5" />
                    Reactivate
                  </Button>
                )}
              </>
            ) : null}
          </div>
        );
      },
    },
  ];
}
