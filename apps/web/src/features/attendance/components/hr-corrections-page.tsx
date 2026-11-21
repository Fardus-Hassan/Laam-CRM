'use client';

import * as React from 'react';
import type { AttendanceCorrectionRequest } from '@laam/types';
import type { DateRange } from 'react-day-picker';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import {
  buildVisibleExport,
  ReportColumnsMenu,
  type ExportColumnDef,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import {
  currentYearMonth,
  formatHmAmPm,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { HrCorrectionRequestsCard } from '@/features/attendance/components/attendance-correction-ui';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import {
  downloadTable,
  type ReportBrand,
  type TableExportFormat,
} from '@/lib/export-csv';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';

const CORRECTION_EXPORT_COLUMNS: ExportColumnDef<AttendanceCorrectionRequest>[] =
  [
    { id: 'date', label: 'Date', locked: true, value: (r) => r.date },
    {
      id: 'employee',
      label: 'Employee',
      locked: true,
      value: (r) => r.employeeName,
    },
    { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
    { id: 'status', label: 'Status', locked: true, value: (r) => r.status },
    {
      id: 'checkIn',
      label: 'Check-in',
      value: (r) => (r.checkInTime ? formatHmAmPm(r.checkInTime) : ''),
    },
    {
      id: 'checkOut',
      label: 'Check-out',
      value: (r) => (r.checkOutTime ? formatHmAmPm(r.checkOutTime) : ''),
    },
    { id: 'reason', label: 'Reason', value: (r) => r.reason },
    {
      id: 'reviewNote',
      label: 'Review note',
      value: (r) => r.reviewNote ?? '',
    },
    {
      id: 'createdAt',
      label: 'Requested at',
      value: (r) => r.createdAt,
    },
  ];

export function HrCorrectionsPage() {
  const { can } = usePermissions();
  const canReview = can('attendance.manage') || can('settings.manage');
  const defaults = React.useMemo(() => monthRange(currentYearMonth()), []);
  const [from, setFrom] = React.useState(defaults.from);
  const [to, setTo] = React.useState(defaults.to);
  const [requests, setRequests] = React.useState<AttendanceCorrectionRequest[]>(
    [],
  );
  const [total, setTotal] = React.useState(0);
  const [truncated, setTruncated] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [reviewingId, setReviewingId] = React.useState<string | null>(null);
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.corrections.hiddenColumns',
    ['reviewNote', 'createdAt'],
  );
  const correctionsBrand = useReportBrand('Correction requests');

  const dateRange = React.useMemo(() => rangeFromISO(from, to), [from, to]);

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    setFrom(iso.from);
    setTo(iso.to);
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const result = await attendanceApi.listAllCorrectionRequests({
        from,
        to,
      });
      setRequests(result.items);
      setTotal(result.total);
      setTruncated(result.truncated);
      if (result.truncated) {
        toast.message(
          `Loaded ${result.items.length} of ${result.total} — narrow the date range if needed`,
        );
      }
    } catch (error) {
      setRequests([]);
      setTotal(0);
      setTruncated(false);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to load correction requests',
      );
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleApprove(id: string) {
    setReviewingId(id);
    try {
      await attendanceApi.approveCorrectionRequest(id);
      toast.success('Correction approved — punches added');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Approve failed');
    } finally {
      setReviewingId(null);
    }
  }

  async function handleReject(id: string) {
    const note =
      window.prompt('Optional note for the employee (reject reason):') ??
      undefined;
    setReviewingId(id);
    try {
      await attendanceApi.rejectCorrectionRequest(id, {
        reviewNote: note?.trim() || null,
      });
      toast.success('Correction rejected');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reject failed');
    } finally {
      setReviewingId(null);
    }
  }

  async function handleExport(
    format: TableExportFormat,
    brand: ReportBrand = correctionsBrand,
  ) {
    const toastId = toast.loading('Preparing corrections export…');
    try {
      const result = await attendanceApi.listAllCorrectionRequests({
        from,
        to,
      });
      if (!result.items.length) {
        toast.error('Nothing to export for this range', { id: toastId });
        return;
      }
      const bundle = buildVisibleExport(
        CORRECTION_EXPORT_COLUMNS,
        hiddenColumns,
        result.items,
      );
      downloadTable(
        `corrections-${from}_${to}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        result.truncated
          ? `Exported ${result.items.length} of ${result.total} (narrow the range if needed)`
          : format === 'pdf'
            ? `PDF ready · ${result.items.length} request(s)`
            : `${format.toUpperCase()} · ${result.items.length} request(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Export failed',
        { id: toastId },
      );
    }
  }

  const pending = requests.filter((r) => r.status === 'pending').length;
  const columnChoices = React.useMemo(
    () =>
      CORRECTION_EXPORT_COLUMNS.map((c) => ({
        id: c.id,
        label: c.label,
        locked: c.locked,
      })),
    [],
  );

  return (
    <PageShell
      title="Corrections"
      description="Review employee punch correction requests — approve to add punches, or reject with a note."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Corrections' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
            disabled={loading}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <ReportColumnsMenu
              columns={columnChoices}
              hidden={hiddenColumns}
              onHiddenChange={setHiddenColumns}
            />
            <ExportMenu
              filename={`corrections-${from}_${to}`}
              title="Correction requests"
              subtitle={`${from} → ${to}`}
              disabled={loading || total === 0}
              headers={[]}
              rows={[[]]}
              onExport={(format, brand) => void handleExport(format, brand)}
            />
          </div>
        </div>
        {truncated ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Showing {requests.length} of {total} requests — narrow the date
            range to load the rest.
          </p>
        ) : total > 0 ? (
          <p className="text-xs text-muted-foreground">
            {total} request{total === 1 ? '' : 's'} in range
            {pending
              ? ` · ${pending} pending`
              : ''}
          </p>
        ) : null}
        {loading && !requests.length ? (
          <p className="text-sm text-muted-foreground">Loading requests…</p>
        ) : null}
        <HrCorrectionRequestsCard
          requests={requests}
          reviewingId={reviewingId}
          canReview={canReview}
          hiddenColumns={hiddenColumns}
          onApprove={handleApprove}
          onReject={handleReject}
          className="min-h-[28rem]"
        />
      </div>
    </PageShell>
  );
}
