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

import type { CrmRowContext } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  EmployeeIdentityCell,
  type EmployeeTableActions,
} from '@/features/employees/components/employee-table-columns';
import { formatJobDuration } from '@/features/employees/lib/job-duration';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type EmployeeTableMobileCardProps = EmployeeTableActions & {
  row: AttendanceEmployee;
  ctx: CrmRowContext<AttendanceEmployee>;
};

export function EmployeeTableMobileCard({
  row,
  ctx,
  canManage,
  busy,
  onView,
  onEdit,
  onDeactivate,
  onReactivate,
  onDelete,
}: EmployeeTableMobileCardProps) {
  return (
    <div className="divide-y divide-border/60">
      <header className="flex items-start gap-3 p-4">
        <Checkbox
          checked={ctx.isSelected}
          onCheckedChange={(value) => ctx.toggleSelected(Boolean(value))}
          aria-label={`Select ${row.name}`}
          className="mt-1"
        />
        <div className="min-w-0 flex-1">
          <EmployeeIdentityCell emp={row} onView={onView} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="size-8 shrink-0"
              disabled={busy}
              aria-label={`Actions for ${row.name}`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => onView(row)}>
              <Eye className="size-4" />
              View
            </DropdownMenuItem>
            {canManage ? (
              <>
                <DropdownMenuItem onClick={() => onEdit(row)}>
                  <Pencil className="size-4" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {row.isActive ? (
                  <DropdownMenuItem onClick={() => onDeactivate(row)}>
                    <UserMinus className="size-4" />
                    Deactivate
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => onReactivate(row)}>
                    <UserPlus className="size-4" />
                    Reactivate
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => onDelete(row)}
                >
                  <Trash2 className="size-4" />
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div className="grid grid-cols-2 gap-3 p-4 text-xs">
        <div>
          <p className="text-muted-foreground">Designation</p>
          <p className="font-medium">{row.designation || '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Department</p>
          <p className="font-medium">{row.department || '—'}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Joined</p>
          <p className="font-medium tabular-nums">
            {row.joiningDate ? formatDate(row.joiningDate) : '—'}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Tenure</p>
          <p className="font-medium tabular-nums">
            {formatJobDuration(row.joiningDate)}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Status</p>
          <Badge
            variant="secondary"
            className={cn(
              'mt-0.5 px-1.5 text-[10px] capitalize',
              row.isActive
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {row.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>
        <div>
          <p className="text-muted-foreground">Manager</p>
          <p className="font-medium">{row.managerName || '—'}</p>
        </div>
      </div>
    </div>
  );
}
