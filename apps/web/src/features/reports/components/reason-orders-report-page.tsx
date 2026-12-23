'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { CancelledOrdersReport } from '@laam/types';
import { format, isSameDay } from 'date-fns';
import { Download, Share2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import { downloadPdfBlob } from '@/features/reports/lib/cancelled-orders-pdf';
import { apiRequest } from '@/lib/api/client';
import {
  rangeFromISO,
  resolvePresetToRange,
  toISODateRange,
} from '@/lib/date-range';

export type ReasonOrdersReportConfig = {
  view: string;
  title: string;
  description: string;
  endpoint: string;
  emptyMessage: string;
  totalLabel: string;
  groupHeader?: string;
  buildPdf: (input: {
    report: CancelledOrdersReport;
    brandName: string;
    logoUrl?: string | null;
    generatedAt: Date;
    periodLabel: string;
  }) => Promise<Blob>;
  pdfName: (from: string, to: string) => string;
  shareText: (periodLabel: string) => string;
};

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

export function ReasonOrdersReportPage({ config }: { config: ReasonOrdersReportConfig }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const brand = useBrand();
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

  const [report, setReport] = React.useState<CancelledOrdersReport | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (fromParam && toParam) return;
    const params = new URLSearchParams();
    params.set('view', config.view);
    params.set('from', iso.from);
    params.set('to', iso.to);
    router.replace(`/dashboard/reports?${params.toString()}`, { scroll: false });
  }, [config.view, fromParam, toParam, iso.from, iso.to, router]);

  React.useEffect(() => {
    let cancelled = false;
    setReport(null);
    setError(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const params = new URLSearchParams({ from: iso.from, to: iso.to });
    if (tz) params.set('tz', tz);
    void apiRequest<CancelledOrdersReport>(`${config.endpoint}?${params}`)
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load report');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [config.endpoint, iso.from, iso.to]);

  function navigate(next: { from: Date; to?: Date }) {
    const nextIso = toISODateRange({ from: next.from, to: next.to ?? next.from });
    if (!nextIso) return;
    const params = new URLSearchParams();
    params.set('view', config.view);
    params.set('from', nextIso.from);
    params.set('to', nextIso.to);
    router.replace(`/dashboard/reports?${params.toString()}`, { scroll: false });
  }

  async function makePdf() {
    if (!report) throw new Error('Report is still loading');
    return config.buildPdf({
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
      downloadPdfBlob(blob, config.pdfName(iso.from, iso.to));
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
      const filename = config.pdfName(iso.from, iso.to);
      const file = new File([blob], filename, { type: 'application/pdf' });
      const text = config.shareText(periodLabel);
      const payload = { files: [file], text, title: config.title };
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

  return (
    <PageShell title="Reports" description={config.description}>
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

        <div className="rounded-lg border bg-card">
          <div className="border-b px-4 py-3">
            <h2 className="text-base font-semibold">{config.title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {periodLabel}
              {report ? ` · ${config.totalLabel}: ${report.total}` : ''}
            </p>
          </div>
          {error ? (
            <p className="px-4 py-6 text-sm text-destructive">{error}</p>
          ) : !report ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">Loading report…</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Serial</TableHead>
                  <TableHead>{config.groupHeader ?? 'Reason'}</TableHead>
                  <TableHead className="w-28 text-right">Count</TableHead>
                  <TableHead className="w-32 text-right">Percentage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-muted-foreground">
                      {config.emptyMessage}
                    </TableCell>
                  </TableRow>
                ) : (
                  report.rows.map((row) => (
                    <TableRow key={`${row.serial}-${row.reason}`}>
                      <TableCell>{row.serial}</TableCell>
                      <TableCell className="font-medium">{row.reason}</TableCell>
                      <TableCell className="text-right">{row.count}</TableCell>
                      <TableCell className="text-right">{formatPercent(row.percentage)}</TableCell>
                    </TableRow>
                  ))
                )}
                <TableRow className="border-t bg-muted/40 font-semibold hover:bg-muted/40">
                  <TableCell />
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right">{report.total}</TableCell>
                  <TableCell className="text-right">
                    {formatPercent(report.total > 0 ? 100 : 0)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </PageShell>
  );
}
