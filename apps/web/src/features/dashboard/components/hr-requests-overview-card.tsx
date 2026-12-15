'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  hrRequestsOverviewSchema,
  type HrRequestActivityItem,
  type HrRequestSection,
  type HrRequestsOverview,
} from '@laam/types';
import { Eye, Inbox } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';
import { SAMPLE_HR_REQUESTS_OVERVIEW } from '@/features/dashboard/data/sample-hr-dashboard';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

const EMPTY: HrRequestsOverview = {
  from: '',
  to: '',
  sections: [],
};

const SECTION_TONE: Record<string, string> = {
  leave: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  late_consider: 'bg-amber-500/10 text-amber-800 dark:text-amber-400',
  correction: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
  manual_punch: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
};

function statusLabel(status: string) {
  if (status === 'pending_manager') return 'Manager';
  if (status === 'pending') return 'Pending';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'cancelled') return 'Cancelled';
  if (status === 'recorded') return 'Recorded';
  return status;
}

function RequestSectionCard({
  section,
  preview,
  showSample,
  onOpen,
  onViewDetail,
}: {
  section: HrRequestSection;
  preview: boolean;
  showSample: boolean;
  onOpen: (href: string) => void;
  onViewDetail: (item: HrRequestActivityItem) => void;
}) {
  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-border/70 bg-card/40">
      <div className="flex items-start justify-between gap-2 border-b border-border/60 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                SECTION_TONE[section.id] ?? 'bg-muted text-muted-foreground',
              )}
            >
              {section.label}
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {formatNumber(section.total)}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Latest {Math.min(5, section.items.length)} of{' '}
            {formatNumber(section.total)}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 shrink-0 px-2 text-xs text-primary"
          disabled={preview || showSample}
          onClick={() => onOpen(section.href)}
        >
          View all
        </Button>
      </div>

      {section.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 px-3 py-6 text-center">
          <Inbox className="size-5 text-muted-foreground/70" />
          <p className="text-xs text-muted-foreground">None in this range</p>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {section.items.slice(0, 5).map((item) => (
            <li
              key={`${item.kind}-${item.id}`}
              className="flex items-start gap-2 px-3 py-2"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left transition hover:opacity-90"
                onClick={() => onOpen(item.href)}
                disabled={preview || showSample}
              >
                <span className="block truncate text-sm font-medium">
                  {item.employeeName}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                  {item.summary}
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-0.5">
                <Badge
                  variant="outline"
                  className="font-normal text-muted-foreground"
                >
                  {statusLabel(item.status)}
                </Badge>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="View details"
                      disabled={preview || showSample}
                      onClick={() => onViewDetail(item)}
                    >
                      <Eye className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>View details</TooltipContent>
                </Tooltip>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function HrRequestsOverviewCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange } = useDashboardDate();
  const [data, setData] = React.useState<HrRequestsOverview>(EMPTY);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'error'>(
    env.useApi ? 'loading' : 'idle',
  );
  const [error, setError] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<HrRequestActivityItem | null>(
    null,
  );

  const from = isoRange?.from;
  const to = isoRange?.to;
  const loading = status === 'loading';

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample || preview) {
      setData(SAMPLE_HR_REQUESTS_OVERVIEW);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    // Light endpoint only — never wait on month-wide listDaily.
    attendanceApi
      .hrDashboardRequests(from, to, {
        signal: controller.signal,
        timeoutMs: 20_000,
      })
      .then((payload) => {
        const parsed = hrRequestsOverviewSchema.safeParse(payload);
        if (!parsed.success) throw new Error('Could not read HR requests');
        setData(parsed.data);
        setStatus('idle');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setData(EMPTY);
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Could not load HR requests',
        );
      });
    return () => controller.abort();
  }, [from, to, preview]);

  const showSample = Boolean(data.sample);
  const total = data.sections.reduce((sum, row) => sum + row.total, 0);

  function open(href: string) {
    if (preview || showSample) return;
    router.push(href);
  }

  return (
    <>
      <DashboardCard
        loading={loading}
        title="HR requests"
        description="Leave, late consider, correction, and manual punches — 5 latest each"
        compact
        subtitle={
          loading
            ? 'Loading applications…'
            : from && to
              ? `${from} → ${to} · ${formatNumber(total)} total`
              : 'Applications in the selected dates'
        }
        action={
          <WidgetFilterAction
            extra={
              showSample ? (
                <Badge
                  variant="outline"
                  className="font-normal text-muted-foreground"
                >
                  Sample
                </Badge>
              ) : null
            }
          />
        }
        className="min-w-0 h-full"
      >
        {loading ? (
          <div className="min-h-[180px]" aria-hidden />
        ) : status === 'error' ? (
          <p className="py-8 text-center text-sm text-destructive">{error}</p>
        ) : !data.sections.length ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <Inbox className="size-8 text-muted-foreground/70" />
            <p className="text-sm font-medium">No requests in this range</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data.sections.map((section) => (
              <RequestSectionCard
                key={section.id}
                section={section}
                preview={preview}
                showSample={showSample}
                onOpen={open}
                onViewDetail={setDetail}
              />
            ))}
          </div>
        )}
      </DashboardCard>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(next) => {
          if (!next) setDetail(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {detail?.kindLabel ?? 'Request'} details
            </DialogTitle>
          </DialogHeader>
          {detail ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{detail.employeeName}</p>
                <Badge variant="outline" className="font-normal">
                  {statusLabel(detail.status)}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">{detail.summary}</p>
              <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {detail.kind === 'manual_punch' ? 'Note' : 'Reason'}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                  {detail.detail?.trim() || 'No details provided'}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                onClick={() => {
                  const href = detail.href;
                  setDetail(null);
                  open(href);
                }}
              >
                Open full page
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
