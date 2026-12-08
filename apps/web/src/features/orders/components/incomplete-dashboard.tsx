'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  INCOMPLETE_REASON_LABELS,
  incompleteReasonLabel,
  incompleteReportSchema,
  type IncompleteReport,
} from '@laam/types';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

import { DonutChart } from '@/components/charts/donut-chart';
import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { getSeriesColor } from '@/components/charts/chart-theme';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardFilterBar } from '@/features/dashboard/components/dashboard-filter-bar';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

function shiftPercent(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function Shift({ current, previous }: { current: number; previous?: number }) {
  if (previous == null) return null;
  const change = shiftPercent(current, previous);
  if (change == null) {
    return <p className="text-xs text-muted-foreground">No orders in the previous range</p>;
  }
  const up = change > 0;
  const flat = change === 0;
  return (
    <p
      className={cn(
        'flex items-center gap-1 text-xs',
        flat ? 'text-muted-foreground' : up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
      )}
    >
      {flat ? null : up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {flat ? 'Same as previous range' : `${Math.abs(change).toFixed(1)}% vs previous range`}
    </p>
  );
}

function Stat({
  title,
  description,
  value,
  previous,
  hint,
}: {
  title: string;
  description: string;
  value: number;
  previous?: number;
  hint?: string;
}) {
  return (
    <DashboardCard title={title} description={description} compact className="h-full">
      <p className="text-2xl font-semibold tracking-tight">{formatNumber(value)}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="mt-2">
        <Shift current={value} previous={previous} />
      </div>
    </DashboardCard>
  );
}

export function IncompleteDashboard() {
  const router = useRouter();
  const { isoRange, websiteStoreIds } = useDashboardDate();
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = websiteStoreIds.join(',');
  const [report, setReport] = React.useState<IncompleteReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setReport(null);
      setError('Connect the API to load Incomplete.');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<unknown>(`${crmEndpoints.orders}/incomplete/report?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((payload) => {
        const parsed = incompleteReportSchema.safeParse(payload);
        if (!parsed.success) throw new Error('Could not read the Incomplete report');
        setReport(parsed.data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setReport(null);
        setError(err instanceof Error ? err.message : 'Could not load Incomplete');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const compare = report?.compare;
  const reasons = (report?.byReason ?? []).filter((row) => row.total > 0);
  const donutTotal = reasons.reduce((sum, row) => sum + row.total, 0);
  const segments = reasons.map((row, index) => ({
    id: row.reason,
    label: incompleteReasonLabel(row.reason),
    value: row.total,
    percent: donutTotal > 0 ? Math.round((row.total / donutTotal) * 1000) / 10 : 0,
    color: getSeriesColor(index),
  }));
  const trend = (report?.trend ?? []).map((point) => ({
    label: point.date.slice(5),
    bar: point.orders,
    bar2: point.delivered,
    line: point.converted,
  }));

  return (
    <div className="flex min-w-0 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Incomplete</h1>
          <p className="text-sm text-muted-foreground">
            Leads that have not become a sale. The previous range is the same number of days just before the dates you pick.
          </p>
          <Link
            href="/dashboard/orders?status=incomplete"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            All Incomplete Orders
          </Link>
        </div>
        <DashboardFilterBar />
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          title="Came in"
          description="Entered Incomplete in the selected dates"
          value={report?.total ?? 0}
          previous={compare?.total}
        />
        <Stat
          title="Customer submitted"
          description="The customer finished checkout on the website"
          value={report?.selfCompleted ?? 0}
          previous={compare?.selfCompleted}
          hint={`${(report?.selfRate ?? 0).toFixed(1)}% of leads`}
        />
        <Stat
          title="Team recovered"
          description="Someone on the team moved it to a real order"
          value={report?.recovered ?? 0}
          previous={compare?.recovered}
          hint={`${(report?.recoveryRate ?? 0).toFixed(1)}% of leads`}
        />
        <Stat
          title="Delivered"
          description="Those leads that are now Delivered"
          value={report?.delivered ?? 0}
          previous={compare?.delivered}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-5">
        <DashboardCard
          className="xl:col-span-3"
          title="Trend"
          description="Came in, then converted (customer or team), then delivered"
          subtitle={from && to ? `${from} → ${to}` : undefined}
          loading={loading}
          compact
        >
          {trend.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No days in this range</p>
          ) : (
            <DualAxisComboChart
              data={trend}
              barLabel="Came in"
              bar2Label="Delivered"
              lineLabel="Converted"
              heightClassName="h-[240px] w-full"
            />
          )}
        </DashboardCard>

        <DashboardCard
          className="xl:col-span-2"
          title="Conversion"
          description="Share of leads that became a real order"
          loading={loading}
          compact
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Customer</p>
              <p className="text-2xl font-semibold">{(report?.selfRate ?? 0).toFixed(1)}%</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Team</p>
              <p className="text-2xl font-semibold">{(report?.recoveryRate ?? 0).toFixed(1)}%</p>
            </div>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Together{' '}
            <span className="font-medium text-foreground">
              {(report?.conversionRate ?? 0).toFixed(1)}%
            </span>{' '}
            of these leads became an order. {formatNumber(report?.stillIncomplete ?? 0)} are still incomplete.
          </p>
        </DashboardCard>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <DashboardCard
          title="By status"
          description="Every Incomplete reason in this range"
          loading={loading}
          compact
          className="h-full"
        >
          {segments.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No leads in this range</p>
          ) : (
            <DonutChart
              segments={segments}
              centerValue={formatNumber(report?.total ?? 0)}
              centerLabel="Came in"
              height={180}
              legendPosition="responsive"
              legendVariant="value-percent"
              onSegmentClick={(segment) => {
                router.push(
                  `/dashboard/orders?status=incomplete&reason=${encodeURIComponent(segment.id)}`,
                );
              }}
            />
          )}
        </DashboardCard>

        <DashboardCard
          title="Websites"
          description="Which store the leads came from"
          loading={loading}
          compact
          className="h-full"
        >
          {(report?.byWebsite ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No website split yet</p>
          ) : (
            <MetricRowList
              metrics={(report?.byWebsite ?? []).map((row) => ({
                id: row.id,
                label: row.name,
                value: formatNumber(row.total),
              }))}
            />
          )}
        </DashboardCard>
      </div>

      <DashboardCard
        title="All statuses"
        description="Open a status to see only those orders"
        loading={loading}
        compact
      >
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(report?.byReason ?? []).map((row) => (
            <li key={row.reason}>
              <Link
                href={`/dashboard/orders?status=incomplete&reason=${encodeURIComponent(row.reason)}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 px-3 py-2 text-sm hover:bg-muted/50"
              >
                <span className="truncate">
                  {INCOMPLETE_REASON_LABELS[
                    row.reason as keyof typeof INCOMPLETE_REASON_LABELS
                  ] ?? incompleteReasonLabel(row.reason)}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatNumber(row.total)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </DashboardCard>
    </div>
  );
}
