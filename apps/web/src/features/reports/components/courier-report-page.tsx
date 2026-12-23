'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { CourierReport, CourierReportCell } from '@laam/types';
import { format, isSameDay } from 'date-fns';
import { Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { CollapsibleSection } from '@/components/form/collapsible-section';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import {
  buildCourierReportPdf,
  courierReportPdfName,
  courierReportShareText,
  downloadPdfBlob,
} from '@/features/reports/lib/cancelled-orders-pdf';
import { apiRequest } from '@/lib/api/client';
import {
  rangeFromISO,
  resolvePresetToRange,
  toISODateRange,
} from '@/lib/date-range';

function todayRange() {
  return resolvePresetToRange('today')!;
}

function formatReportPeriod(range: { from: Date; to?: Date }) {
  const to = range.to ?? range.from;
  const fromLabel = format(range.from, 'dd/MM/yyyy');
  if (isSameDay(range.from, to)) return fromLabel;
  return `${fromLabel} - ${format(to, 'dd/MM/yyyy')}`;
}

function formatPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

function formatCell(cell: CourierReportCell | undefined) {
  const count = cell?.count ?? 0;
  const percentage = cell?.percentage ?? 0;
  return `${count} (${formatPercent(percentage)})`;
}

function sameStatuses(left: string[], right: string[]) {
  return left.length === right.length && left.every((slug) => right.includes(slug));
}

export function CourierReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const brand = useBrand();
  const { can } = usePermissions();
  const canSave = can('settings.manage');
  const fromParam = searchParams.get('from') ?? undefined;
  const toParam = searchParams.get('to') ?? undefined;
  const range = React.useMemo(
    () => rangeFromISO(fromParam, toParam) ?? todayRange(),
    [fromParam, toParam],
  );
  const iso = toISODateRange(range)!;
  const periodLabel = range.from
    ? formatReportPeriod({ from: range.from, to: range.to })
    : '';

  const [report, setReport] = React.useState<CourierReport | null>(null);
  const [draft, setDraft] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    if (fromParam && toParam) return;
    const params = new URLSearchParams();
    params.set('view', 'courier');
    params.set('from', iso.from);
    params.set('to', iso.to);
    router.replace(`/dashboard/reports?${params.toString()}`, { scroll: false });
  }, [fromParam, toParam, iso.from, iso.to, router]);

  React.useEffect(() => {
    let cancelled = false;
    setReport(null);
    setError(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const params = new URLSearchParams({ from: iso.from, to: iso.to });
    if (tz) params.set('tz', tz);
    void apiRequest<CourierReport>(`/crm/reports/courier?${params}`)
      .then((data) => {
        if (cancelled) return;
        setReport(data);
        setDraft(data.selectedStatuses);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load report');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [iso.from, iso.to, reloadKey]);

  function navigate(next: { from: Date; to?: Date }) {
    const nextIso = toISODateRange({ from: next.from, to: next.to ?? next.from });
    if (!nextIso) return;
    const params = new URLSearchParams();
    params.set('view', 'courier');
    params.set('from', nextIso.from);
    params.set('to', nextIso.to);
    router.replace(`/dashboard/reports?${params.toString()}`, { scroll: false });
  }

  function toggleStatus(slug: string, checked: boolean) {
    setDraft((current) => {
      if (checked) return current.includes(slug) ? current : [...current, slug];
      return current.filter((item) => item !== slug);
    });
  }

  async function saveStatuses() {
    setSaving(true);
    try {
      await apiRequest<{ selectedStatuses: string[] }>(
        '/crm/reports/courier/statuses',
        {
          method: 'PUT',
          body: JSON.stringify({ statuses: draft }),
        },
      );
      toast.success('Courier report statuses saved');
      setReloadKey((value) => value + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save statuses');
    } finally {
      setSaving(false);
    }
  }

  async function makePdf() {
    if (!report) throw new Error('Report is still loading');
    return buildCourierReportPdf({
      report,
      brandName: brand.name,
      logoUrl: lightModeLogoUrl(brand.logos.light || report.organization.logoUrl),
      generatedAt: new Date(),
      periodLabel,
    });
  }

  async function handleDownload() {
    setBusy(true);
    try {
      const blob = await makePdf();
      downloadPdfBlob(blob, courierReportPdfName(iso.from, iso.to));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'PDF download failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    setBusy(true);
    try {
      const blob = await makePdf();
      const filename = courierReportPdfName(iso.from, iso.to);
      const file = new File([blob], filename, { type: 'application/pdf' });
      const text = courierReportShareText(periodLabel);
      const payload = { files: [file], text, title: 'Courier Report' };
      if (navigator.canShare?.(payload)) {
        await navigator.share(payload);
        return;
      }
      downloadPdfBlob(blob, filename);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        /* clipboard is optional when the share sheet is unavailable */
      }
      toast.message('Share is not available here. PDF downloaded.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      toast.error(err instanceof Error ? err.message : 'Share failed');
    } finally {
      setBusy(false);
    }
  }

  const dirty = report != null && !sameStatuses(draft, report.selectedStatuses);
  const columns = report?.columns ?? [];
  const colSpan = columns.length + 2;

  return (
    <PageShell
      title="Reports"
      description="Each saved status is a column. Counts are grouped by courier."
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <DateRangePicker
            align="start"
            value={range}
            onChange={(next) => {
              if (next?.from) navigate({ from: next.from, to: next.to ?? next.from });
            }}
            allowAllTime={false}
            placeholder="Today"
          />
          <div className="flex gap-2">
            <Can permission="reports.export">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!report || busy}
                onClick={() => void handleDownload()}
              >
                <Download className="size-4" />
                Download PDF
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!report || busy}
                onClick={() => void handleShare()}
              >
                <Share2 className="size-4" />
                Share
              </Button>
            </Can>
          </div>
        </div>

        <CollapsibleSection
          title="Courier report statuses"
          help="Select the order statuses that should become columns, then save."
          defaultOpen={false}
        >
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {report
                ? report.selectedStatuses.length > 0
                  ? `${report.selectedStatuses.length} status${report.selectedStatuses.length === 1 ? '' : 'es'} saved`
                  : 'No status saved yet'
                : 'Loading statuses…'}
            </p>
            {canSave ? (
              <Button
                type="button"
                size="sm"
                disabled={!report || saving || !dirty}
                onClick={() => void saveStatuses()}
              >
                Save
              </Button>
            ) : null}
          </div>
          {!report ? (
            <p className="text-sm text-muted-foreground">Loading statuses…</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {report.availableStatuses.map((status) => {
                const checked = draft.includes(status.slug);
                return (
                  <label
                    key={status.slug}
                    className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={checked}
                      disabled={!canSave || saving}
                      onCheckedChange={(value) =>
                        toggleStatus(status.slug, value === true)
                      }
                    />
                    <span>{status.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </CollapsibleSection>

        <div className="rounded-lg border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-base font-semibold">Courier Report</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {periodLabel}
              {report ? ` · Total: ${report.totals.total}` : ''}
            </p>
          </div>
          {error ? (
            <p className="px-4 py-6 text-sm text-destructive">{error}</p>
          ) : !report ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Loading report…</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Courier</TableHead>
                    {columns.map((column) => (
                      <TableHead key={column.slug} className="text-right whitespace-nowrap">
                        {column.label}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.selectedStatuses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={Math.max(colSpan, 2)} className="text-muted-foreground">
                        Select the statuses that should become columns, then save.
                      </TableCell>
                    </TableRow>
                  ) : report.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={colSpan} className="text-muted-foreground">
                        No courier orders in this period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    report.rows.map((row) => (
                      <TableRow key={row.courier}>
                        <TableCell className="font-medium">{row.courierLabel}</TableCell>
                        {columns.map((column) => (
                          <TableCell key={column.slug} className="text-right whitespace-nowrap">
                            {formatCell(row.counts[column.slug])}
                          </TableCell>
                        ))}
                        <TableCell className="text-right">{row.total}</TableCell>
                      </TableRow>
                    ))
                  )}
                  <TableRow className="border-t bg-muted/40 font-semibold hover:bg-muted/40">
                    <TableCell>Total</TableCell>
                    {columns.map((column) => (
                      <TableCell key={column.slug} className="text-right whitespace-nowrap">
                        {formatCell(report.totals.counts[column.slug])}
                      </TableCell>
                    ))}
                    <TableCell className="text-right">{report.totals.total}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </PageShell>
  );
}
