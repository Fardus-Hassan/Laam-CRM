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
import {
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  Clock,
  Inbox,
  Truck,
  Undo2,
  type LucideIcon,
} from 'lucide-react';

import { PageShell } from '@/components/layout/page-shell';
import { DonutChart } from '@/components/charts/donut-chart';
import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { InfoHint } from '@/components/ui/info-hint';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';
import {
  DashboardWidgetScope,
  useDashboardDate,
} from '@/features/dashboard/providers/dashboard-date-provider';
import { siteConfig } from '@/config/site';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatDate, formatNumber } from '@/lib/format';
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
      {flat ? 'Same as the previous range' : `${Math.abs(change).toFixed(1)}% vs previous range`}
    </p>
  );
}

function Stat({
  title,
  description,
  value,
  previous,
  hint,
  icon: Icon,
  href,
}: {
  title: string;
  description: string;
  value: number;
  previous?: number;
  hint?: string;
  icon: LucideIcon;
  href: string;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border bg-card px-3.5 py-3.5 shadow-sm sm:px-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <p className="truncate text-xs font-medium text-muted-foreground sm:text-sm">{title}</p>
          <InfoHint content={description} label={`${title} help`} />
        </div>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
        {formatNumber(value)}
      </p>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <Shift current={value} previous={previous} />
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          Details
          <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

function useIncompleteReport() {
  const { isoRange, timeFrom, timeTo, websiteStoreIds } = useDashboardDate();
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
    if (timeFrom && timeTo) {
      params.set('timeFrom', timeFrom);
      params.set('timeTo', timeTo);
    }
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
  }, [from, to, storeKey, timeFrom, timeTo]);

  return { report, loading, error, from, to };
}

function countLabel(value: number) {
  return formatNumber(value);
}

function reasonTitle(reason: string, labels?: Record<string, string>) {
  return (
    labels?.[reason] ??
    INCOMPLETE_REASON_LABELS[reason as keyof typeof INCOMPLETE_REASON_LABELS] ??
    incompleteReasonLabel(reason)
  );
}

function SummarySection() {
  const { report, loading, error, from, to } = useIncompleteReport();
  const compare = report?.compare;

  const converted = (report?.selfCompleted ?? 0) + (report?.recovered ?? 0);
  const previousConverted =
    compare == null ? undefined : compare.recovered + compare.selfCompleted;

  return (
    <section className={cn('flex flex-col gap-3', loading && 'opacity-60')}>
      <div className="flex justify-end">
        <WidgetFilterAction />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Stat
          title="Came in"
          description="Entered Incomplete in the selected dates"
          value={report?.total ?? 0}
          previous={compare?.total}
          icon={Inbox}
          href="/dashboard/orders?status=incomplete"
        />
        <Stat
          title="Converted"
          description="Moved to a status that counts as an order. Statuses you exclude in Settings are left out."
          value={converted}
          previous={previousConverted}
          hint={`${(report?.conversionRate ?? 0).toFixed(1)}% of leads`}
          icon={BadgeCheck}
          href="/dashboard/orders"
        />
        <Stat
          title="Not converted"
          description="Still Incomplete, or sitting in a status that is not a conversion."
          value={report?.notConverted ?? report?.stillIncomplete ?? 0}
          hint={`${(report?.notConvertedRate ?? 0).toFixed(1)}% of leads`}
          icon={Clock}
          href="/dashboard/orders?status=incomplete"
        />
        <Stat
          title="Delivered"
          description="Those leads that are now Delivered"
          value={report?.delivered ?? 0}
          previous={compare?.delivered}
          icon={Truck}
          href="/dashboard/orders?status=delivered"
        />
        <Stat
          title="Returned"
          description="Those leads that are now in a return status"
          value={report?.returned ?? 0}
          hint={
            (report?.total ?? 0) > 0
              ? `${(((report?.returned ?? 0) / (report?.total ?? 1)) * 100).toFixed(1)}% of leads`
              : '0.0% of leads'
          }
          icon={Undo2}
          href="/dashboard/orders?status=returned"
        />
      </div>
      {from && to ? (
        <p className="text-[11px] text-muted-foreground">
          {formatDate(from)} → {formatDate(to)}, compared with the same number of days just before.
        </p>
      ) : null}
    </section>
  );
}

function TrendSection() {
  const { report, loading, error, from, to } = useIncompleteReport();
  const trend = (report?.trend ?? []).map((point) => ({
    label: formatDate(point.date),
    bar: point.orders,
    bar2: point.converted,
    line: point.moved ?? 0,
  }));
  const cameIn = trend.reduce((sum, point) => sum + point.bar, 0);
  const converted = trend.reduce((sum, point) => sum + point.bar2, 0);
  const moved = trend.reduce((sum, point) => sum + point.line, 0);

  return (
    <DashboardCard
      title="Trend"
      description="Each day: leads that came in, how many became an order, and how many moved to a status that is not a conversion."
      subtitle={
        from && to
          ? `${formatDate(from)} → ${formatDate(to)} · each day`
          : 'Last 30 days · each day'
      }
      action={<WidgetFilterAction />}
      loading={loading}
      compact
    >
      {error ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : trend.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No days in this range</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Came in</p>
              <p className="text-lg font-semibold tabular-nums sm:text-xl">{formatNumber(cameIn)}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Converted</p>
              <p className="text-lg font-semibold tabular-nums sm:text-xl">{formatNumber(converted)}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Moved, not converted</p>
              <p className="text-lg font-semibold tabular-nums sm:text-xl">{formatNumber(moved)}</p>
            </div>
          </div>
          <DualAxisComboChart
            data={trend}
            barLabel="Came in"
            bar2Label="Converted"
            lineLabel="Moved, not converted"
            barFormatter={countLabel}
            bar2Formatter={countLabel}
            lineFormatter={countLabel}
            shareAxis
            heightClassName="h-[240px] w-full sm:h-[320px] lg:h-[380px]"
          />
        </div>
      )}
    </DashboardCard>
  );
}

function ConversionSection() {
  const { report, loading, error } = useIncompleteReport();
  const parts = [
    {
      id: 'customer',
      label: 'Customer submitted',
      value: report?.selfCompleted ?? 0,
      color: CHART_COLORS.primary,
    },
    {
      id: 'team',
      label: 'Team recovered',
      value: report?.recovered ?? 0,
      color: CHART_COLORS.blue,
    },
    {
      id: 'waiting',
      label: 'Not converted',
      value: report?.notConverted ?? 0,
      color: CHART_COLORS.accent,
    },
    {
      id: 'deleted',
      label: 'Deleted',
      value: report?.deleted ?? 0,
      color: CHART_COLORS.red,
    },
  ].filter((part) => part.value > 0);
  const whole = parts.reduce((sum, part) => sum + part.value, 0);
  const segments = parts.map((part) => ({
    ...part,
    percent: whole > 0 ? Math.round((part.value / whole) * 1000) / 10 : 0,
  }));

  return (
    <DashboardCard
      title="Conversion"
      description="Customer submit and team recovery became an order. Moved means the lead left Incomplete into another status, such as Cancelled, and is not a conversion."
      action={<WidgetFilterAction />}
      loading={loading}
      compact
    >
      {error ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : segments.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No leads in this range</p>
      ) : (
        <DonutChart
          segments={segments}
          centerValue={formatNumber(report?.total ?? whole)}
          centerLabel="Leads"
          height={148}
          legendPosition="responsive"
          legendVariant="value-percent"
        />
      )}
    </DashboardCard>
  );
}

function StatusSection() {
  const router = useRouter();
  const { report, loading, error } = useIncompleteReport();
  const rows = [...(report?.byReason ?? [])].sort((a, b) => b.total - a.total);
  const bars = rows.map((row) => ({
    label: reasonTitle(row.reason, report?.reasonLabels),
    value: row.total,
  }));

  return (
    <DashboardCard
      title="All statuses"
      description="Every Incomplete reason. Click a bar to open those orders."
      action={<WidgetFilterAction />}
      loading={loading}
      compact
    >
      {error ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : bars.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No leads in this range</p>
      ) : (
        <SimpleBarChart
          data={bars}
          orientation="horizontal"
          colored
          showValueLabels
          valueFormatter={countLabel}
          onBarClick={(point) => {
            const row = rows.find(
              (item) => reasonTitle(item.reason, report?.reasonLabels) === point.label,
            );
            if (!row) return;
            router.push(
              `/dashboard/orders?status=incomplete&reason=${encodeURIComponent(row.reason)}`,
            );
          }}
        />
      )}
    </DashboardCard>
  );
}

function WebsiteSection() {
  const { report, loading, error } = useIncompleteReport();
  const bars = [...(report?.byWebsite ?? [])]
    .sort((a, b) => b.total - a.total)
    .map((row) => ({ label: row.name, value: row.total }));

  return (
    <DashboardCard
      title="Websites"
      description="Which store the leads came from"
      action={<WidgetFilterAction />}
      loading={loading}
      compact
    >
      {error ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : bars.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No website split yet</p>
      ) : (
        <SimpleBarChart
          data={bars}
          orientation="horizontal"
          colored
          showValueLabels
          valueFormatter={countLabel}
        />
      )}
    </DashboardCard>
  );
}

export function IncompleteDashboard() {
  return (
    <PageShell
      title="Incomplete"
      description="Leads that have not become a sale."
      breadcrumbs={[
        { label: 'Dashboard', href: siteConfig.dashboardRoute },
        { label: 'Orders', href: '/dashboard/orders' },
        { label: 'Incomplete' },
      ]}
    >
      <DashboardWidgetScope widgetId="incomplete-dash-summary">
        <SummarySection />
      </DashboardWidgetScope>

      <DashboardWidgetScope widgetId="incomplete-dash-trend">
        <TrendSection />
      </DashboardWidgetScope>

      <div className="grid items-start gap-3 xl:grid-cols-2">
        <DashboardWidgetScope widgetId="incomplete-dash-conversion">
          <ConversionSection />
        </DashboardWidgetScope>
        <DashboardWidgetScope widgetId="incomplete-dash-websites">
          <WebsiteSection />
        </DashboardWidgetScope>
      </div>

      <DashboardWidgetScope widgetId="incomplete-dash-statuses">
        <StatusSection />
      </DashboardWidgetScope>
    </PageShell>
  );
}
