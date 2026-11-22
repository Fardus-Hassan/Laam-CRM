'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendanceLateConsideration,
} from '@laam/types';
import { toast } from 'sonner';

import {
  buildVisibleExport,
  ReportColumnsMenu,
  type ExportColumnDef,
} from '@/components/data-table';
import { ExportMenu } from '@/components/export-menu';
import {
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { FormField } from '@/components/form/form-field';
import { FormTextarea } from '@/components/form/form-textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  formatAttendanceDateTime,
  recentDateRange,
  toApiAttendanceDailyStatus,
} from '@/features/attendance/components/attendance-shared';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import type { DateRange } from 'react-day-picker';
import { Can } from '@/components/auth/can';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { FormSelect } from '@/components/form/form-select';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';

type LateExportRow = {
  date: string;
  employeeName: string;
  devicePin: string;
  lateMinutes: number | '';
  checkIn: string;
  status: string;
  remark: string;
};

const LATE_EXPORT_COLUMNS: ExportColumnDef<LateExportRow>[] = [
  { id: 'date', label: 'Date', locked: true, value: (r) => r.date },
  {
    id: 'employee',
    label: 'Employee',
    locked: true,
    value: (r) => r.employeeName,
  },
  { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
  { id: 'late', label: 'Late (min)', value: (r) => r.lateMinutes },
  { id: 'checkIn', label: 'Check-in', value: (r) => r.checkIn },
  { id: 'status', label: 'Status', locked: true, value: (r) => r.status },
  { id: 'remark', label: 'Remark', value: (r) => r.remark },
];

const LATE_PAGE_SIZE = 50;

function defaultRange() {
  return recentDateRange(14);
}

export function HrLateConsiderationPanel() {
  const defaults = React.useMemo(() => defaultRange(), []);
  const [from, setFrom] = React.useState(defaults.from);
  const [to, setTo] = React.useState(defaults.to);
  const [lateRows, setLateRows] = React.useState<AttendanceDailyRow[]>([]);
  const [lateTotal, setLateTotal] = React.useState(0);
  const [latePage, setLatePage] = React.useState(1);
  const [considered, setConsidered] = React.useState<
    AttendanceLateConsideration[]
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [dialogRow, setDialogRow] = React.useState<AttendanceDailyRow | null>(
    null,
  );
  const [remark, setRemark] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [sortMode, setSortMode] = React.useState<'name:asc' | 'name:desc' | 'id:asc' | 'id:desc'>(
    'name:asc',
  );
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.lateConsider.hiddenColumns',
  );

  const dateRange = React.useMemo(() => rangeFromISO(from, to), [from, to]);

  const sortRows = React.useCallback(
    <T extends { employeeName: string; devicePin: string }>(list: T[]) => {
      const [field, dir] = sortMode.split(':') as ['name' | 'id', 'asc' | 'desc'];
      const sign = dir === 'asc' ? 1 : -1;
      return list.slice().sort((a, b) => {
        if (field === 'id') {
          return (
            sign *
            a.devicePin.localeCompare(b.devicePin, undefined, { numeric: true })
          );
        }
        return (
          sign *
          a.employeeName.localeCompare(b.employeeName, undefined, {
            sensitivity: 'base',
            numeric: true,
          })
        );
      });
    },
    [sortMode],
  );

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setFrom(iso.from);
    setTo(iso.to);
  }

  const loadLatePage = React.useCallback(
    async (page: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const [paged, list] = await Promise.all([
          attendanceApi.listDailyPaged({
            from,
            to,
            status: toApiAttendanceDailyStatus('late'),
            page,
            pageSize: LATE_PAGE_SIZE,
            sortDir: 'desc',
          }),
          append
            ? Promise.resolve(null)
            : attendanceApi.listLateConsiderations({ from, to }),
        ]);
        setLateTotal(paged.total);
        setLatePage(page);
        setLateRows((prev) =>
          append ? [...prev, ...paged.items] : paged.items,
        );
        if (list) setConsidered(list);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Failed to load late considerations',
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [from, to],
  );

  React.useEffect(() => {
    void loadLatePage(1, false);
  }, [loadLatePage]);

  async function handleConsider() {
    if (!dialogRow) return;
    if (remark.trim().length < 3) {
      toast.error('Add a short remark (why this late is considered)');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.createLateConsideration({
        employeeId: dialogRow.employeeId,
        date: dialogRow.date,
        remark: remark.trim(),
      });
      toast.success('Late considered — salary cut waived; check-in unchanged');
      setDialogRow(null);
      setRemark('');
      await loadLatePage(1, false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not consider late',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke(id: string) {
    setBusyId(id);
    try {
      await attendanceApi.revokeLateConsideration(id);
      toast.success('Late consideration revoked');
      await loadLatePage(1, false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Revoke failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExportAll(
    format: TableExportFormat,
    brand: ReportBrand,
  ) {
    setExporting(true);
    const toastId = toast.loading('Preparing late export…');
    try {
      const items: AttendanceDailyRow[] = [];
      let page = 1;
      let total = Number.POSITIVE_INFINITY;
      while (items.length < total) {
        const paged = await attendanceApi.listDailyPaged({
          from,
          to,
          status: toApiAttendanceDailyStatus('late'),
          page,
          pageSize: 200,
          sortDir: 'desc',
        });
        total = paged.total;
        items.push(...paged.items);
        if (!paged.items.length) break;
        page += 1;
        if (page > 100) break;
      }
      const list =
        considered.length > 0
          ? considered
          : await attendanceApi.listLateConsiderations({ from, to });
      const open = items.filter((r) => r.isLate && !r.lateConsidered);
      const doneRows = items.filter((r) => r.isLate && r.lateConsidered);
      const source: LateExportRow[] = [
        ...open.map((r) => ({
          date: r.date,
          employeeName: r.employeeName,
          devicePin: r.devicePin,
          lateMinutes: r.lateMinutes,
          checkIn: formatAttendanceDateTime(r.checkInAt),
          status: 'open',
          remark: '',
        })),
        ...(doneRows.length
          ? doneRows.map((r) => ({
              date: r.date,
              employeeName: r.employeeName,
              devicePin: r.devicePin,
              lateMinutes: r.lateMinutes,
              checkIn: formatAttendanceDateTime(r.checkInAt),
              status: 'considered',
              remark: r.lateConsiderationRemark ?? '',
            }))
          : list.map((c) => ({
              date: c.date,
              employeeName: c.employeeName,
              devicePin: c.devicePin,
              lateMinutes: '' as const,
              checkIn: '',
              status: 'considered',
              remark: c.remark,
            }))),
      ];
      if (!source.length) {
        toast.error('Nothing to export for this range', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(
        LATE_EXPORT_COLUMNS,
        hiddenColumns,
        source,
      );
      downloadTable(
        `late-consideration-${from}_${to}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        items.length < total
          ? `Exported ${source.length} rows (${items.length} of ${total} late days)`
          : `Exported ${source.length} row(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Export failed',
        { id: toastId },
      );
    } finally {
      setExporting(false);
    }
  }

  const openLates = sortRows(
    lateRows.filter((r) => r.isLate && !r.lateConsidered),
  );
  const hasMoreLates = lateRows.length < lateTotal;

  const columnChoices = React.useMemo(
    () =>
      LATE_EXPORT_COLUMNS.map((c) => ({
        id: c.id,
        label: c.label,
        locked: c.locked,
      })),
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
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
        <FormField label="Sort" className="w-[150px]">
          <FormSelect
            value={sortMode}
            onChange={(v) =>
              setSortMode(v as 'name:asc' | 'name:desc' | 'id:asc' | 'id:desc')
            }
            searchable={false}
            options={[
              { value: 'name:asc', label: 'Name · A–Z' },
              { value: 'name:desc', label: 'Name · Z–A' },
              { value: 'id:asc', label: 'PIN · A–Z' },
              { value: 'id:desc', label: 'PIN · Z–A' },
            ]}
            portal
          />
        </FormField>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void loadLatePage(1, false)}
          disabled={loading}
        >
          Refresh
        </Button>
        <ReportColumnsMenu
          columns={columnChoices}
          hidden={hiddenColumns}
          onHiddenChange={setHiddenColumns}
        />
        <ExportMenu
          filename={`late-consideration-${from}_${to}`}
          title="Late consideration"
          subtitle={`${from} → ${to}`}
          disabled={loading || exporting || (lateTotal === 0 && !considered.length)}
          disabledHint={
            loading || exporting
              ? 'Loading…'
              : 'No late rows in this date range'
          }
          headers={[]}
          rows={[[]]}
          onExport={(format, brand) => void handleExportAll(format, brand)}
        />
        <p className="text-xs text-muted-foreground">
          Defaults to last 14 days for speed. Real check-in stays visible;
          considered days skip salary late cut / late SMS.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">
              Late days to review ({openLates.length}
              {hasMoreLates ? ` of ${lateTotal}` : ''})
            </CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading && !lateRows.length ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !openLates.length ? (
              <p className="text-sm text-muted-foreground">
                No open late days in this range.
              </p>
            ) : (
              <div className="space-y-2">
                {openLates.map((row) => (
                  <div
                    key={`${row.employeeId}-${row.date}`}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium">
                        <EmployeeNameLink
                          employeeId={row.employeeId}
                          name={row.employeeName}
                        />{' '}
                        {!hiddenColumns.has('pin') ? (
                          <span className="font-normal text-muted-foreground">
                            PIN {row.devicePin}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.date}
                        {!hiddenColumns.has('checkIn')
                          ? ` · ${formatAttendanceDateTime(row.checkInAt)}`
                          : ''}
                        {!hiddenColumns.has('late')
                          ? ` · ${row.lateMinutes}m late`
                          : ''}
                      </p>
                    </div>
                    <Can permission={['attendance.manage', 'settings.manage']}>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setRemark('');
                          setDialogRow(row);
                        }}
                      >
                        Consider
                      </Button>
                    </Can>
                  </div>
                ))}
                {hasMoreLates ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={loadingMore}
                    onClick={() => void loadLatePage(latePage + 1, true)}
                  >
                    {loadingMore
                      ? 'Loading…'
                      : `Load more (${lateRows.length} of ${lateTotal})`}
                  </Button>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">
              Considered ({considered.length})
            </CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {!considered.length ? (
              <p className="text-sm text-muted-foreground">
                No considered late days yet.
              </p>
            ) : (
              <div className="space-y-2">
                {sortRows(considered).map((c) => {
                  const item = {
                    id: c.id,
                    employeeId: c.employeeId,
                    employeeName: c.employeeName,
                    devicePin: c.devicePin,
                    date: c.date,
                    checkInLabel: undefined as string | undefined,
                    lateMinutes: undefined as number | undefined,
                    remark: c.remark,
                  };
                  return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium">
                        <EmployeeNameLink
                          employeeId={item.employeeId}
                          name={item.employeeName}
                        />{' '}
                        {!hiddenColumns.has('pin') ? (
                          <span className="font-normal text-muted-foreground">
                            PIN {item.devicePin}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.date}
                        {!hiddenColumns.has('checkIn') && item.checkInLabel
                          ? ` · ${item.checkInLabel}`
                          : ''}
                        {!hiddenColumns.has('late') && item.lateMinutes != null
                          ? ` · ${item.lateMinutes}m late`
                          : ''}{' '}
                        · Considered
                      </p>
                      {!hiddenColumns.has('remark') && item.remark ? (
                        <p className="text-xs">{item.remark}</p>
                      ) : null}
                    </div>
                    <Can permission={['attendance.manage', 'settings.manage']}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === item.id}
                        onClick={() => void handleRevoke(item.id)}
                      >
                        Revoke
                      </Button>
                    </Can>
                  </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={Boolean(dialogRow)}
        onOpenChange={(open) => {
          if (!open) setDialogRow(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Consider late</DialogTitle>
          </DialogHeader>
          {dialogRow ? (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-medium">{dialogRow.employeeName}</span>
                {' · '}
                {dialogRow.date}
                {' · '}
                {formatAttendanceDateTime(dialogRow.checkInAt)}
                {` (${dialogRow.lateMinutes}m late)`}
              </p>
              <p className="text-xs text-muted-foreground">
                Check-in time will stay the same. Payroll will not count this
                day toward late salary cut.
              </p>
              <FormField label="Remark" required>
                <FormTextarea
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  rows={3}
                  placeholder="e.g. Traffic / manager approved / half-day Saturday…"
                />
              </FormField>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setDialogRow(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleConsider()}
            >
              {saving ? 'Saving…' : 'Consider late'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
