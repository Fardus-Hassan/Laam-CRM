'use client';

import * as React from 'react';
import type { AttendancePunch } from '@laam/types';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  CrmDataTable,
  useClientPagedRows,
  type CrmColumnDef,
} from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAttendanceDateTime } from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function buildManualPunchColumns(actions: {
  deletingId: string | null;
  onEdit: (punch: AttendancePunch) => void;
  onDelete: (id: string) => void;
}): CrmColumnDef<AttendancePunch>[] {
  return [
    {
      id: 'when',
      accessorKey: 'punchedAt',
      header: 'When',
      meta: { priority: 'primary', label: 'When' },
      cell: ({ row }) => formatAttendanceDateTime(row.original.punchedAt),
    },
    {
      id: 'pin',
      accessorKey: 'devicePin',
      header: 'PIN',
      meta: { priority: 'primary', label: 'PIN' },
      cell: ({ row }) => (
        <span className="font-mono">{row.original.devicePin}</span>
      ),
    },
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) => row.original.employeeName ?? '—',
    },
    {
      id: 'source',
      header: 'Source',
      meta: { priority: 'secondary', label: 'Source' },
      cell: () => (
        <Badge variant="secondary" className="text-[10px]">
          Manual
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { priority: 'primary', label: 'Actions', align: 'middle' },
      size: 72,
      cell: ({ row }) => (
        <Can permission={['attendance.manage', 'settings.manage']}>
          <div className="flex justify-end gap-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => actions.onEdit(row.original)}
              aria-label="Edit manual punch"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={actions.deletingId === row.original.id}
              onClick={() => void actions.onDelete(row.original.id)}
              aria-label="Undo manual punch"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </Can>
      ),
    },
  ];
}

/** Recent MANUAL punches with undo (soft-delete) for HR. */
export function HrManualPunchesCard({
  punches,
  deletingId,
  onEdit,
  onDelete,
  className,
}: {
  punches: AttendancePunch[];
  deletingId: string | null;
  onEdit: (punch: AttendancePunch) => void;
  onDelete: (id: string) => void | Promise<void>;
  className?: string;
}) {
  const {
    page,
    pageSize,
    pageRows,
    total,
    pageSizeOptions,
    setPage,
    setPageSize,
    showPagination,
  } = useClientPagedRows(punches, {
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 25],
  });

  const columns = React.useMemo(
    () =>
      buildManualPunchColumns({
        deletingId,
        onEdit,
        onDelete: (id) => void onDelete(id),
      }),
    [deletingId, onDelete, onEdit],
  );

  return (
    <Card className={cn(ORDER_CARD_CLASS, 'flex min-h-0 min-w-0 flex-col', className)}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Recent manual punches</CardTitle>
      </CardHeader>
      <CardContent
        className={cn(ORDER_SECTION_BODY_CLASS, 'flex min-h-0 flex-1 flex-col')}
      >
        <p className="mb-2 text-xs text-muted-foreground">
          Undo a wrong correction here. Device punches are never removed.
        </p>
        <CrmDataTable
          columns={columns}
          data={pageRows}
          getRowId={(row) => row.id}
          emptyMessage="No manual punches yet. Use Add punch or approve a correction request."
          minTableWidth={420}
          density="compact"
          entityLabel="punches"
          enableRowSelection={false}
          showToolbar={false}
          page={page}
          pageSize={pageSize}
          total={total}
          pageSizeOptions={
            pageSizeOptions.length ? pageSizeOptions : [5, 10, 25]
          }
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          showPagination={showPagination}
        />
      </CardContent>
    </Card>
  );
}

export async function deleteManualPunchSafe(id: string): Promise<boolean> {
  try {
    await attendanceApi.deletePunch(id);
    toast.success('Manual punch undone');
    return true;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Undo failed');
    return false;
  }
}
