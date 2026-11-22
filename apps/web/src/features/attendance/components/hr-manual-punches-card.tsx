'use client';

import * as React from 'react';
import type { AttendancePunch } from '@laam/types';
import type { DateRange } from 'react-day-picker';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  buildVisibleExport,
  CrmDataTable,
  ReportColumnsMenu,
  useClientPagedRows,
  type CrmColumnDef,
  type ExportColumnDef,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatAttendanceDateTime,
  recentDateRange,
} from '@/features/attendance/components/attendance-shared';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { cn } from '@/lib/utils';

const PUNCH_EXPORT_COLUMNS: ExportColumnDef<AttendancePunch>[] = [
  {
    id: 'when',
    label: 'When',
    locked: true,
    value: (r) => formatAttendanceDateTime(r.punchedAt),
  },
  {
    id: 'employee',
    label: 'Employee',
    locked: true,
    value: (r) => r.employeeName ?? '',
  },
  { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
  {
    id: 'source',
    label: 'Source',
    value: (r) => (r.serialNumber === 'MANUAL' ? 'Manual' : r.serialNumber),
  },
  {
    id: 'device',
    label: 'Device',
    value: (r) => r.deviceName ?? '',
  },
];

function buildManualPunchColumns(opts: {
  deletingId: string | null;
  hidden: Set<string>;
  onEdit: (punch: AttendancePunch) => void;
  onDelete: (id: string) => void;
}): CrmColumnDef<AttendancePunch>[] {
  const cols: CrmColumnDef<AttendancePunch>[] = [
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
      enableSorting: true,
      meta: { priority: 'primary', label: 'PIN' },
      cell: ({ row }) => (
        <span className="font-mono">{row.original.devicePin}</span>
      ),
    },
    {
      id: 'employee',
      accessorKey: 'employeeName',
      header: 'Employee',
      enableSorting: true,
      meta: { priority: 'primary', label: 'Employee' },
      cell: ({ row }) =>
        row.original.employeeId && row.original.employeeName ? (
          <EmployeeNameLink
            employeeId={row.original.employeeId}
            name={row.original.employeeName}
          />
        ) : (
          (row.original.employeeName ?? '—')
        ),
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
      id: 'device',
      header: 'Device',
      meta: { priority: 'hidden-mobile', label: 'Device' },
      cell: ({ row }) => row.original.deviceName ?? '—',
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
              onClick={() => opts.onEdit(row.original)}
              aria-label="Edit manual punch"
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={opts.deletingId === row.original.id}
              onClick={() => void opts.onDelete(row.original.id)}
              aria-label="Undo manual punch"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </Can>
      ),
    },
  ];
  return cols.filter((col) => !col.id || !opts.hidden.has(col.id));
}

/** MANUAL punches with date range, column toggles, and PDF/CSV export. */
export function HrManualPunchesCard({
  punches: punchesProp,
  deletingId,
  onEdit,
  onDelete,
  className,
  /** When true, card loads punches itself for the selected range. */
  selfFetch = false,
  refreshKey,
}: {
  punches?: AttendancePunch[];
  deletingId: string | null;
  onEdit: (punch: AttendancePunch) => void;
  onDelete: (id: string) => void | Promise<void>;
  className?: string;
  selfFetch?: boolean;
  /** Bump after add/edit/undo so self-fetch refreshes. */
  refreshKey?: number | string;
}) {
  const defaults = React.useMemo(() => recentDateRange(14), []);
  const [from, setFrom] = React.useState(defaults.from);
  const [to, setTo] = React.useState(defaults.to);
  const [fetched, setFetched] = React.useState<AttendancePunch[]>([]);
  const [loading, setLoading] = React.useState(selfFetch);
  const [hitLimit, setHitLimit] = React.useState(false);
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.manualPunches.hiddenColumns',
    ['device'],
  );

  const dateRange = React.useMemo(() => rangeFromISO(from, to), [from, to]);
  const MANUAL_PUNCH_LIMIT = 500;

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setFrom(iso.from);
    setTo(iso.to);
  }

  React.useEffect(() => {
    if (!selfFetch) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const rows = await attendanceApi.listPunches({
          manualOnly: true,
          from,
          to,
          limit: MANUAL_PUNCH_LIMIT,
        });
        if (cancelled) return;
        setFetched(rows);
        const capped = rows.length >= MANUAL_PUNCH_LIMIT;
        setHitLimit(capped);
        if (capped) {
          toast.message(
            `Showing latest ${MANUAL_PUNCH_LIMIT} manual punches — narrow the date range to see older ones`,
          );
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Failed to load manual punches',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selfFetch, from, to, refreshKey]);

  const punches = selfFetch ? fetched : (punchesProp ?? []);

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
    resetKey: `${from}|${to}|${punches.length}`,
  });

  const columns = React.useMemo(
    () =>
      buildManualPunchColumns({
        deletingId,
        hidden: hiddenColumns,
        onEdit,
        onDelete: (id) => void onDelete(id),
      }),
    [deletingId, hiddenColumns, onDelete, onEdit],
  );

  const exportBundle = React.useMemo(
    () => buildVisibleExport(PUNCH_EXPORT_COLUMNS, hiddenColumns, punches),
    [hiddenColumns, punches],
  );

  const columnChoices = React.useMemo(
    () =>
      PUNCH_EXPORT_COLUMNS.map((c) => ({
        id: c.id,
        label: c.label,
        locked: c.locked,
      })),
    [],
  );

  return (
    <Card
      className={cn(ORDER_CARD_CLASS, 'flex min-h-0 min-w-0 flex-col', className)}
    >
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-2',
        )}
      >
        <CardTitle className="text-sm">Manual punches</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <ReportColumnsMenu
            columns={columnChoices}
            hidden={hiddenColumns}
            onHiddenChange={setHiddenColumns}
          />
          <ExportMenu
            filename={`manual-punches-${from}_${to}`}
            title="Manual punches"
            subtitle={`${from} → ${to}`}
            disabled={!punches.length}
            headers={exportBundle.headers}
            rows={exportBundle.rows}
          />
        </div>
      </CardHeader>
      <CardContent
        className={cn(ORDER_SECTION_BODY_CLASS, 'flex min-h-0 flex-1 flex-col')}
      >
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <FormField label="Date range" className="w-auto min-w-[200px]">
            <DateRangePicker
              value={dateRange}
              onChange={applyRange}
              allowAllTime={false}
              disableFuture
              placeholder="Select range"
              align="start"
            />
          </FormField>
          <p className="pb-2 text-xs text-muted-foreground">
            Defaults to last 14 days. Undo a wrong correction here — device
            punches stay.
            {loading
              ? ' · Loading…'
              : ` · ${punches.length} row(s)${hitLimit ? ` (capped at ${MANUAL_PUNCH_LIMIT})` : ''}`}
          </p>
        </div>
        <CrmDataTable
          columns={columns}
          data={pageRows}
          getRowId={(row) => row.id}
          emptyMessage="No manual punches in this range."
          minTableWidth={420}
          density="compact"
          entityLabel="punches"
          enableRowSelection={false}
          showToolbar={false}
          isLoading={loading}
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
