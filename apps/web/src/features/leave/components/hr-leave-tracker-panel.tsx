'use client';

import * as React from 'react';
import type { LeaveRequest, LeaveType } from '@laam/types';
import type { DateRange } from 'react-day-picker';
import { Search } from 'lucide-react';
import { toast } from 'sonner';

import {
  buildVisibleExport,
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  CrmDataTable,
  ReportColumnsMenu,
  useClientPagedRows,
  type CrmColumnDef,
  type ExportColumnDef,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { leaveApi } from '@/features/leave/api/leave-api';
import {
  eachDateInclusive,
  leaveDayCredit,
} from '@/features/leave/lib/leave-dates';
import { paidLeaveDays } from '@/features/leave/lib/leave-charge';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import {
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type LeaveTrackerRow = {
  id: string;
  date: string;
  employeeId: string;
  employeeName: string;
  devicePin: string;
  leaveType: string;
  leaveTypeCode: string;
  dayPart: string;
  dayCredit: number;
  withoutPayDays: number;
  paidDays: number;
  requestDays: number;
  leaveRequestId: string;
  status: string;
};

const TRACKER_EXPORT_COLUMNS: ExportColumnDef<LeaveTrackerRow>[] = [
  {
    id: 'date',
    label: 'Date',
    locked: true,
    value: (r) => formatDate(r.date),
  },
  {
    id: 'employee',
    label: 'Employee',
    locked: true,
    value: (r) => r.employeeName,
  },
  { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
  { id: 'type', label: 'Leave type', value: (r) => r.leaveType },
  { id: 'code', label: 'Type code', value: (r) => r.leaveTypeCode },
  { id: 'dayPart', label: 'Day part', value: (r) => r.dayPart },
  { id: 'credit', label: 'Day credit', value: (r) => r.dayCredit },
  { id: 'paid', label: 'Request paid days', value: (r) => r.paidDays },
  { id: 'lwp', label: 'Request LWP', value: (r) => r.withoutPayDays },
  { id: 'status', label: 'Status', value: (r) => r.status },
  {
    id: 'requestId',
    label: 'Request ID',
    value: (r) => r.leaveRequestId,
  },
];

function expandApprovedRequests(
  requests: LeaveRequest[],
  rangeFrom: string,
  rangeTo: string,
): LeaveTrackerRow[] {
  const rows: LeaveTrackerRow[] = [];
  for (const r of requests) {
    if (r.status !== 'approved') continue;
    const clipFrom = r.fromDate < rangeFrom ? rangeFrom : r.fromDate;
    const clipTo = r.toDate > rangeTo ? rangeTo : r.toDate;
    const credit = leaveDayCredit(r.dayPart);
    const unpaid = r.withoutPayDays ?? 0;
    const paid = r.paidDays ?? paidLeaveDays(r.days, unpaid);
    for (const date of eachDateInclusive(clipFrom, clipTo)) {
      rows.push({
        id: `${r.id}-${date}`,
        date,
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        devicePin: r.devicePin,
        leaveType: r.leaveTypeName,
        leaveTypeCode: r.leaveTypeCode,
        dayPart: r.dayPart && r.dayPart !== 'full' ? r.dayPart : 'full',
        dayCredit: credit,
        withoutPayDays: unpaid,
        paidDays: paid,
        requestDays: r.days,
        leaveRequestId: r.id,
        status: r.status,
      });
    }
  }
  return rows;
}

/**
 * Leave day log (like attendance Entry/Out list): custom date range,
 * per-day rows, column toggles shared with PDF/CSV export.
 */
export function HrLeaveTrackerPanel({
  types,
  /** Sync with Leave page month picker when it changes. */
  syncYearMonth,
  className,
}: {
  types: LeaveType[];
  syncYearMonth?: string;
  className?: string;
}) {
  const monthDefaults = React.useMemo(
    () => monthRange(syncYearMonth || currentYearMonth()),
    // intentionally recompute when syncYearMonth changes via effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [from, setFrom] = React.useState(monthDefaults.from);
  const [to, setTo] = React.useState(monthDefaults.to);
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [employeeId, setEmployeeId] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [rows, setRows] = React.useState<LeaveTrackerRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [truncated, setTruncated] = React.useState(false);
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.leave.tracker.hiddenColumns',
    ['code', 'requestId', 'paid', 'lwp'],
  );
  const [sortMode, setSortMode] = React.useState<
    'date:desc' | 'date:asc' | 'name:asc' | 'name:desc'
  >('date:desc');

  const dateRange = React.useMemo(() => rangeFromISO(from, to), [from, to]);

  React.useEffect(() => {
    if (!syncYearMonth) return;
    const next = monthRange(syncYearMonth);
    setFrom(next.from);
    setTo(next.to);
  }, [syncYearMonth]);

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setFrom(iso.from);
    setTo(iso.to);
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      // Screen load: one page only (fast). Export still pulls the full set.
      const paged = await leaveApi.listRequestsPaged({
        status: 'approved',
        from,
        to,
        employeeId: employeeId || undefined,
        page: 1,
        pageSize: 100,
      });
      const cut = paged.total > paged.items.length;
      setTruncated(cut);
      const scoped = leaveTypeId
        ? paged.items.filter((r) => r.leaveTypeId === leaveTypeId)
        : paged.items;
      setRows(expandApprovedRequests(scoped, from, to));
      if (cut) {
        toast.message(
          `Showing ${paged.items.length} of ${paged.total} approved requests — narrow the date range or use export for the full set`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load leave tracker',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, employeeId, leaveTypeId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows;
    if (q) {
      list = list.filter(
        (r) =>
          r.employeeName.toLowerCase().includes(q) ||
          r.devicePin.toLowerCase().includes(q) ||
          r.leaveType.toLowerCase().includes(q) ||
          r.leaveTypeCode.toLowerCase().includes(q),
      );
    }
    const [field, dir] = sortMode.split(':') as [
      'date' | 'name',
      'asc' | 'desc',
    ];
    const sign = dir === 'asc' ? 1 : -1;
    return list.slice().sort((a, b) => {
      if (field === 'name') {
        const byName =
          sign *
          a.employeeName.localeCompare(b.employeeName, undefined, {
            sensitivity: 'base',
            numeric: true,
          });
        if (byName !== 0) return byName;
        return b.date.localeCompare(a.date);
      }
      const byDate = sign * a.date.localeCompare(b.date);
      if (byDate !== 0) return byDate;
      return a.employeeName.localeCompare(b.employeeName, undefined, {
        sensitivity: 'base',
        numeric: true,
      });
    });
  }, [rows, search, sortMode]);

  const uniqueEmployees = React.useMemo(() => {
    const ids = new Set(filtered.map((r) => r.employeeId));
    return ids.size;
  }, [filtered]);

  const totalCredit = React.useMemo(
    () =>
      Math.round(
        filtered.reduce((sum, r) => sum + r.dayCredit, 0) * 2,
      ) / 2,
    [filtered],
  );

  const {
    page,
    pageSize,
    pageRows,
    total,
    setPage,
    setPageSize,
    showPagination,
  } = useClientPagedRows(filtered, {
    initialPageSize: 25,
    pageSizeOptions: [...CRM_PAGE_SIZE_OPTIONS],
    resetKey: `${from}|${to}|${leaveTypeId}|${employeeId}|${search}|${sortMode}`,
  });

  const columnChoices = React.useMemo(
    () =>
      TRACKER_EXPORT_COLUMNS.map((c) => ({
        id: c.id,
        label: c.label,
        locked: c.locked,
      })),
    [],
  );

  const columns = React.useMemo((): CrmColumnDef<LeaveTrackerRow>[] => {
    const defs: CrmColumnDef<LeaveTrackerRow>[] = [
      {
        id: 'date',
        accessorKey: 'date',
        header: 'Date',
        meta: { priority: 'primary', label: 'Date' },
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-medium">
            {formatDate(row.original.date)}
          </span>
        ),
      },
      {
        id: 'employee',
        accessorKey: 'employeeName',
        header: 'Employee',
        meta: { priority: 'primary', label: 'Employee' },
        cell: ({ row }) => (
          <div>
            <EmployeeNameLink
              employeeId={row.original.employeeId}
              name={row.original.employeeName}
              className="text-sm"
            />
            {!hiddenColumns.has('pin') ? (
              <div className="text-[11px] text-muted-foreground">
                PIN {row.original.devicePin}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        id: 'type',
        accessorKey: 'leaveType',
        header: 'Leave type',
        meta: { priority: 'secondary', label: 'Leave type' },
        cell: ({ row }) => row.original.leaveType,
      },
      {
        id: 'code',
        accessorKey: 'leaveTypeCode',
        header: 'Code',
        meta: { priority: 'hidden-mobile', label: 'Code' },
        cell: ({ row }) => row.original.leaveTypeCode || '—',
      },
      {
        id: 'dayPart',
        header: 'Part',
        meta: { priority: 'secondary', label: 'Day part' },
        cell: ({ row }) =>
          row.original.dayPart === 'full'
            ? 'Full'
            : row.original.dayPart.toUpperCase(),
      },
      {
        id: 'credit',
        header: 'Credit',
        meta: { priority: 'secondary', label: 'Day credit' },
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.dayCredit}</span>
        ),
      },
      {
        id: 'paid',
        header: 'Paid',
        meta: { priority: 'hidden-mobile', label: 'Paid days' },
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.paidDays}</span>
        ),
      },
      {
        id: 'lwp',
        header: 'LWP',
        meta: { priority: 'hidden-mobile', label: 'LWP' },
        cell: ({ row }) =>
          row.original.withoutPayDays > 0 ? (
            <span className="tabular-nums">{row.original.withoutPayDays}</span>
          ) : (
            '—'
          ),
      },
      {
        id: 'status',
        header: 'Status',
        meta: { priority: 'hidden-mobile', label: 'Status' },
        cell: ({ row }) => row.original.status,
      },
      {
        id: 'requestId',
        accessorKey: 'leaveRequestId',
        header: 'Request',
        meta: { priority: 'hidden-mobile', label: 'Request' },
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.original.leaveRequestId.slice(0, 8)}
          </span>
        ),
      },
    ];
    return defs.filter((col) => {
      if (!col.id) return true;
      if (col.id === 'pin') return false; // nested under employee
      return !hiddenColumns.has(col.id);
    });
  }, [hiddenColumns]);

  const exportBundle = React.useMemo(
    () => buildVisibleExport(TRACKER_EXPORT_COLUMNS, hiddenColumns, filtered),
    [hiddenColumns, filtered],
  );

  async function handleExport(format: TableExportFormat, brand: ReportBrand) {
    const toastId = toast.loading('Preparing leave tracker export…');
    try {
      const { items, truncated: cut } = await leaveApi.listAllRequests({
        status: 'approved',
        from,
        to,
        employeeId: employeeId || undefined,
      });
      const scoped = leaveTypeId
        ? items.filter((r) => r.leaveTypeId === leaveTypeId)
        : items;
      const dayRows = expandApprovedRequests(scoped, from, to);
      if (!dayRows.length) {
        toast.error('Nothing to export for this range', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(
        TRACKER_EXPORT_COLUMNS,
        hiddenColumns,
        dayRows,
      );
      downloadTable(
        `leave-tracker-${from}_${to}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        cut
          ? `Exported ${dayRows.length} day rows (source truncated — narrow range if needed)`
          : `Exported ${dayRows.length} day row(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Export failed',
        { id: toastId },
      );
    }
  }

  return (
    <Card className={cn(ORDER_CARD_CLASS, className)}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Leave tracker</CardTitle>
        <p className="text-xs text-muted-foreground">
          Approved leave by day — pick a custom range (synced with the month
          control) to see who took leave and when. Columns apply to screen and
          PDF.
        </p>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Date range" className="w-auto min-w-[220px]">
            <DateRangePicker
              value={dateRange}
              onChange={applyRange}
              allowAllTime={false}
              disableFuture
              placeholder="Select range"
              align="start"
            />
          </FormField>
          <FormField label="Employee" className="min-w-[200px] w-[220px]">
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              allowEmpty
              emptyLabel="All employees"
              portal
            />
          </FormField>
          <FormField label="Leave type" className="w-[160px]">
            <FormSelect
              value={leaveTypeId || '__all__'}
              onChange={(v) => setLeaveTypeId(v === '__all__' ? '' : v)}
              searchable={false}
              options={[
                { value: '__all__', label: 'All types' },
                ...types
                  .filter((t) => t.isActive)
                  .map((t) => ({ value: t.id, label: t.name })),
              ]}
              portal
            />
          </FormField>
          <FormField label="Search" className="min-w-[160px] flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, PIN or type…"
                className="pl-8"
              />
            </div>
          </FormField>
          <FormField label="Sort" className="w-[140px]">
            <FormSelect
              value={sortMode}
              onChange={(v) =>
                setSortMode(
                  v as 'date:desc' | 'date:asc' | 'name:asc' | 'name:desc',
                )
              }
              searchable={false}
              options={[
                { value: 'date:desc', label: 'Date · newest' },
                { value: 'date:asc', label: 'Date · oldest' },
                { value: 'name:asc', label: 'Name · A–Z' },
                { value: 'name:desc', label: 'Name · Z–A' },
              ]}
              portal
            />
          </FormField>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
            disabled={loading}
          >
            Refresh
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              {totalCredit} day{totalCredit === 1 ? '' : 's'} credit ·{' '}
              {filtered.length} row{filtered.length === 1 ? '' : 's'} ·{' '}
              {uniqueEmployees} employee
              {uniqueEmployees === 1 ? '' : 's'}
              {truncated ? ' · truncated' : ''}
            </p>
            <ReportColumnsMenu
              columns={columnChoices}
              hidden={hiddenColumns}
              onHiddenChange={setHiddenColumns}
            />
            <ExportMenu
              filename={`leave-tracker-${from}_${to}`}
              title="Leave tracker"
              subtitle={`${formatDate(from)} → ${formatDate(to)}`}
              disabled={loading || (!filtered.length && !truncated)}
              disabledHint={
                loading ? 'Loading…' : 'No approved leave in this date range'
              }
              headers={exportBundle.headers}
              rows={exportBundle.rows}
              onExport={(format, brand) => void handleExport(format, brand)}
            />
          </div>
        </div>

        {!total && !loading ? (
          <p className="text-sm text-muted-foreground">
            No approved leave days in this range.
          </p>
        ) : (
          <CrmDataTable
            columns={columns}
            data={pageRows}
            getRowId={(row) => row.id}
            density="compact"
            entityLabel="leave days"
            enableRowSelection={false}
            showToolbar={false}
            minTableWidth={800}
            isLoading={loading}
            page={page}
            pageSize={pageSize}
            total={total}
            pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
            onPageChange={setPage}
            onPageSizeChange={(size) =>
              setPageSize(clampCrmPageSize(size, 25))
            }
            showPagination={showPagination}
          />
        )}
      </CardContent>
    </Card>
  );
}
