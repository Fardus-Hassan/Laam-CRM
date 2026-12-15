'use client';

import * as React from 'react';
import type { AttendanceLateConsideration } from '@laam/types';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';

import {
  AttachmentPreviewList,
  type AttachmentItem,
} from '@/components/attachments/attachment-preview';
import {
  buildVisibleExport,
  ReportColumnsMenu,
  type ExportColumnDef,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Can } from '@/components/auth/can';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { recentDateRange } from '@/features/attendance/components/attendance-shared';
import { HrBulkAttendanceDialog } from '@/features/attendance/components/hr-bulk-attendance-dialog';
import { attendanceApi } from '@/features/settings/api/attendance-api';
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

function lateConsiderAttachments(
  row: AttendanceLateConsideration,
): AttachmentItem[] {
  const urls = row.attachmentUrls ?? [];
  const names = row.attachmentNames ?? [];
  return urls.map((url, index) => ({
    url,
    name: names[index] ?? `File ${index + 1}`,
  }));
}

const PAGE_SIZE = 10;

type ExportRow = {
  date: string;
  employeeName: string;
  devicePin: string;
  status: string;
  remark: string;
  reviewNote: string;
};

const EXPORT_COLUMNS: ExportColumnDef<ExportRow>[] = [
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
  { id: 'status', label: 'Status', locked: true, value: (r) => r.status },
  { id: 'remark', label: 'Reason', value: (r) => r.remark },
  { id: 'reviewNote', label: 'HR note', value: (r) => r.reviewNote },
];

export function HrLateConsiderationPanel() {
  const defaults = React.useMemo(() => recentDateRange(14), []);
  const [from, setFrom] = React.useState(defaults.from);
  const [to, setTo] = React.useState(defaults.to);
  const [pending, setPending] = React.useState<AttendanceLateConsideration[]>(
    [],
  );
  const [pendingTotal, setPendingTotal] = React.useState(0);
  const [pendingPage, setPendingPage] = React.useState(1);
  const [approved, setApproved] = React.useState<AttendanceLateConsideration[]>(
    [],
  );
  const [approvedTotal, setApprovedTotal] = React.useState(0);
  const [approvedPage, setApprovedPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.lateConsider.hiddenColumns',
  );

  const dateRange = React.useMemo(() => rangeFromISO(from, to), [from, to]);

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setFrom(iso.from);
    setTo(iso.to);
    setPendingPage(1);
    setApprovedPage(1);
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [mgr, hr, appr] = await Promise.all([
        attendanceApi.listLateConsiderations({
          from,
          to,
          status: 'pending_manager',
          page: pendingPage,
          pageSize: PAGE_SIZE,
        }),
        attendanceApi.listLateConsiderations({
          from,
          to,
          status: 'pending',
          page: pendingPage,
          pageSize: PAGE_SIZE,
        }),
        attendanceApi.listLateConsiderations({
          from,
          to,
          status: 'approved',
          page: approvedPage,
          pageSize: PAGE_SIZE,
        }),
      ]);
      const merged = [...mgr.items, ...hr.items].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      setPending(merged.slice(0, PAGE_SIZE));
      setPendingTotal(mgr.total + hr.total);
      setApproved(appr.items);
      setApprovedTotal(appr.total);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to load late-consider requests',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, pendingPage, approvedPage]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleApprove(id: string) {
    setBusyId(id);
    try {
      await attendanceApi.approveLateConsideration(id);
      toast.success('Late considered — salary cut waived');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Approve failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id: string) {
    const note =
      window.prompt('Optional note for the employee (reject reason):') ??
      undefined;
    setBusyId(id);
    try {
      await attendanceApi.rejectLateConsideration(id, {
        reviewNote: note?.trim() || null,
      });
      toast.success('Request rejected');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reject failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevoke(id: string) {
    setBusyId(id);
    try {
      await attendanceApi.revokeLateConsideration(id);
      toast.success('Late consideration revoked');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Revoke failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExport(format: TableExportFormat, brand: ReportBrand) {
    setExporting(true);
    const toastId = toast.loading('Preparing late-consider export…');
    try {
      const collect = async (
        status: 'pending_manager' | 'pending' | 'approved' | 'rejected',
      ) => {
        const items: AttendanceLateConsideration[] = [];
        let page = 1;
        let total = Number.POSITIVE_INFINITY;
        while (items.length < total) {
          const paged = await attendanceApi.listLateConsiderations({
            from,
            to,
            status,
            page,
            pageSize: 100,
          });
          total = paged.total;
          items.push(...paged.items);
          if (!paged.items.length) break;
          page += 1;
          if (page > 50) break;
        }
        return items;
      };
      const [pm, p, a, r] = await Promise.all([
        collect('pending_manager'),
        collect('pending'),
        collect('approved'),
        collect('rejected'),
      ]);
      const source: ExportRow[] = [...pm, ...p, ...a, ...r].map((row) => ({
        date: row.date,
        employeeName: row.employeeName,
        devicePin: row.devicePin,
        status: row.status,
        remark: row.remark,
        reviewNote: row.reviewNote ?? '',
      }));
      if (!source.length) {
        toast.error('Nothing to export for this range', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(EXPORT_COLUMNS, hiddenColumns, source);
      downloadTable(
        `late-consideration-${from}_${to}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(`Exported ${source.length} row(s)`, { id: toastId });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Export failed',
        { id: toastId },
      );
    } finally {
      setExporting(false);
    }
  }

  const columnChoices = React.useMemo(
    () =>
      EXPORT_COLUMNS.map((c) => ({
        id: c.id,
        label: c.label,
        locked: c.locked,
      })),
    [],
  );

  const pendingPages = Math.max(1, Math.ceil(pendingTotal / PAGE_SIZE));
  const approvedPages = Math.max(1, Math.ceil(approvedTotal / PAGE_SIZE));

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
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void refresh()}
          disabled={loading}
        >
          Refresh
        </Button>
        <Can permission={['attendance.manage', 'settings.manage']}>
          <Button
            type="button"
            size="sm"
            onClick={() => setBulkOpen(true)}
          >
            Bulk consider
          </Button>
        </Can>
        <ReportColumnsMenu
          columns={columnChoices}
          hidden={hiddenColumns}
          onHiddenChange={setHiddenColumns}
        />
        <ExportMenu
          filename={`late-consideration-${from}_${to}`}
          title="Late consideration"
          subtitle={`${formatDate(from)} → ${formatDate(to)}`}
          disabled={loading || exporting || pendingTotal + approvedTotal === 0}
          disabledHint={
            loading || exporting
              ? 'Loading…'
              : 'No late-consider requests in this range'
          }
          headers={[]}
          rows={[[]]}
          onExport={(format, brand) => void handleExport(format, brand)}
        />
        <p className="text-xs text-muted-foreground">
          Line manager reviews first, then HR final-approves to waive the late
          salary cut (check-in stays the same). No manager → goes straight to HR.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">
              Pending review ({pendingTotal})
            </CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading && !pending.length ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !pending.length ? (
              <p className="text-sm text-muted-foreground">
                No employee late-consider requests in this range.
              </p>
            ) : (
              <div className="space-y-2">
                {pending.map((row) => (
                  <div
                    key={row.id}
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
                        {formatDate(row.date)}
                      </p>
                      {!hiddenColumns.has('remark') && row.remark ? (
                        <p className="text-xs">
                          <span className="text-muted-foreground">Reason: </span>
                          {row.remark}
                        </p>
                      ) : null}
                      {lateConsiderAttachments(row).length ? (
                        <AttachmentPreviewList
                          className="pt-1.5"
                          items={lateConsiderAttachments(row)}
                        />
                      ) : null}
                    </div>
                    <Can
                      permission={[
                        'attendance.manage',
                        'attendance.view',
                        'settings.manage',
                        'leave.view',
                      ]}
                    >
                      <div className="flex flex-wrap gap-1">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === row.id}
                          onClick={() => void handleApprove(row.id)}
                        >
                          {row.status === 'pending_manager'
                            ? 'Send to HR'
                            : 'Approve'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === row.id}
                          onClick={() => void handleReject(row.id)}
                        >
                          Reject
                        </Button>
                      </div>
                    </Can>
                  </div>
                ))}
                {pendingTotal > PAGE_SIZE ? (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pendingPage <= 1 || loading}
                      onClick={() => setPendingPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Page {pendingPage} of {pendingPages} · {PAGE_SIZE}/page
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pendingPage >= pendingPages || loading}
                      onClick={() =>
                        setPendingPage((p) => Math.min(pendingPages, p + 1))
                      }
                    >
                      Next
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">
              Approved ({approvedTotal})
            </CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading && !approved.length ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !approved.length ? (
              <p className="text-sm text-muted-foreground">
                No approved late considerations yet.
              </p>
            ) : (
              <div className="space-y-2">
                {approved.map((row) => (
                  <div
                    key={row.id}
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
                        {formatDate(row.date)} · Considered
                      </p>
                      {!hiddenColumns.has('remark') && row.remark ? (
                        <p className="text-xs">
                          <span className="text-muted-foreground">Reason: </span>
                          {row.remark}
                        </p>
                      ) : null}
                      {lateConsiderAttachments(row).length ? (
                        <AttachmentPreviewList
                          className="pt-1.5"
                          items={lateConsiderAttachments(row)}
                        />
                      ) : null}
                    </div>
                    <Can permission={['attendance.manage', 'settings.manage']}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === row.id}
                        onClick={() => void handleRevoke(row.id)}
                      >
                        Revoke
                      </Button>
                    </Can>
                  </div>
                ))}
                {approvedTotal > PAGE_SIZE ? (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={approvedPage <= 1 || loading}
                      onClick={() => setApprovedPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Page {approvedPage} of {approvedPages} · {PAGE_SIZE}/page
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={approvedPage >= approvedPages || loading}
                      onClick={() =>
                        setApprovedPage((p) => Math.min(approvedPages, p + 1))
                      }
                    >
                      Next
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <HrBulkAttendanceDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        mode="late-consider"
        onDone={refresh}
      />
    </div>
  );
}
