'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  hrRequestsOverviewSchema,
  type HrRequestsOverview,
} from '@laam/types';
import { Inbox } from 'lucide-react';

import { DonutChart } from '@/components/charts/donut-chart';
import { Badge } from '@/components/ui/badge';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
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
  segments: [],
  items: [],
};

const KIND_TONE: Record<string, string> = {
  leave: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  late_consider: 'bg-amber-500/10 text-amber-800 dark:text-amber-400',
  correction: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
};

function statusLabel(status: string) {
  if (status === 'pending_manager') return 'Manager';
  if (status === 'pending') return 'Pending';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'cancelled') return 'Cancelled';
  return status;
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

  const from = isoRange?.from;
  const to = isoRange?.to;

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setData(SAMPLE_HR_REQUESTS_OVERVIEW);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    attendanceApi
      .hrDashboardRequests(from, to, { signal: controller.signal })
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
  }, [from, to]);

  const showSample = Boolean(data.sample);
  const total = data.segments.reduce((sum, row) => sum + row.value, 0);

  function open(href: string) {
    if (preview || showSample) return;
    router.push(href);
  }

  const donutSegments = data.segments
    .filter((row) => row.value > 0)
    .map((row) => ({
      id: row.id,
      label: row.label,
      value: row.value,
      percent: row.percent,
    }));

  return (
    <DashboardCard
      loading={status === 'loading'}
      title="HR requests"
      description="Who applied for leave, late consider, or punch correction"
      compact
      subtitle={
        from && to
          ? `${from} → ${to} · ${formatNumber(total)} applications`
          : 'Applications in the selected dates'
      }
      action={
        <WidgetFilterAction
          extra={
            showSample ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Sample
              </Badge>
            ) : null
          }
        />
      }
      className="min-w-0 h-full"
    >
      {status === 'error' ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : total <= 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <Inbox className="size-8 text-muted-foreground/70" />
          <p className="text-sm font-medium">No requests in this range</p>
        </div>
      ) : (
        <div className="space-y-4">
          <DonutChart
            segments={donutSegments}
            centerValue={formatNumber(total)}
            centerLabel="Requests"
            height={140}
            legendPosition="responsive"
            legendVariant="value-percent"
            onSegmentClick={(segment) => {
              const match = data.segments.find((row) => row.id === segment.id);
              if (match) open(match.href);
            }}
          />

          <ul className="divide-y divide-border/60 border-t border-border/70">
            {data.items.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button
                  type="button"
                  onClick={() => open(item.href)}
                  className="flex w-full items-start gap-3 py-2.5 text-left transition hover:bg-muted/40"
                >
                  <span
                    className={cn(
                      'mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      KIND_TONE[item.kind] ?? 'bg-muted text-muted-foreground',
                    )}
                  >
                    {item.kindLabel}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.employeeName}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {item.summary}
                    </span>
                  </span>
                  <Badge
                    variant="outline"
                    className="shrink-0 font-normal text-muted-foreground"
                  >
                    {statusLabel(item.status)}
                  </Badge>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DashboardCard>
  );
}
