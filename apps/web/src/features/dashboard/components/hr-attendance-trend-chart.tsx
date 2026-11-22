'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  hrAttendanceTrendSchema,
  type HrAttendanceTrend,
} from '@laam/types';
import { Users } from 'lucide-react';

import { DualAxisComboChart } from '@/components/charts/dual-axis-combo-chart';
import { Badge } from '@/components/ui/badge';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';
import { sampleHrAttendanceTrend } from '@/features/dashboard/data/sample-hr-dashboard';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { formatNumber } from '@/lib/format';

const EMPTY: HrAttendanceTrend = {
  from: '',
  to: '',
  points: [],
  totals: { present: 0, absent: 0, late: 0, leave: 0, duty: 0 },
};

function rate(part: number, whole: number) {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Date on first line, short weekday under it (e.g. "22 Nov\\nSat"). */
function axisLabel(ymd: string, fallback: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return fallback;
  const [, month, day] = ymd.split('-');
  const weekday =
    WEEKDAYS[new Date(`${ymd}T12:00:00+06:00`).getDay()] ?? '';
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? month}\n${weekday}`;
}

export function HrAttendanceTrendChart() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange } = useDashboardDate();
  const [chart, setChart] = React.useState<HrAttendanceTrend>(EMPTY);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'error'>(
    env.useApi ? 'loading' : 'idle',
  );
  const [error, setError] = React.useState<string | null>(null);

  const from = isoRange?.from;
  const to = isoRange?.to;

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi || preview) {
      setChart(sampleHrAttendanceTrend(from, to));
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    // Trend-only endpoint — do not share with requests (listDaily is heavy).
    attendanceApi
      .hrDashboardTrend(from, to, {
        signal: controller.signal,
        timeoutMs: 90_000,
      })
      .then((payload) => {
        const parsed = hrAttendanceTrendSchema.safeParse(payload);
        if (!parsed.success) throw new Error('Could not read attendance trend');
        setChart(parsed.data);
        setStatus('idle');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setChart(EMPTY);
        setStatus('error');
        setError(
          err instanceof Error ? err.message : 'Could not load attendance trend',
        );
      });
    return () => controller.abort();
  }, [from, to, preview]);

  const showSample = Boolean(chart.sample);
  const presentRate = rate(chart.totals.present, chart.totals.duty);
  const loading = status === 'loading';

  function openDay(date: string) {
    if (preview || showSample) return;
    router.push(`/dashboard/hr/attendance?date=${encodeURIComponent(date)}`);
  }

  return (
    <DashboardCard
      loading={loading}
      title="Attendance trend"
      description="Daily present, leave, and late headcounts for the selected period"
      compact
      subtitle={
        loading
          ? from && to
            ? `Loading ${from} → ${to}…`
            : 'Loading…'
          : from && to
            ? `${from} → ${to} · ${formatNumber(chart.totals.present)} present`
            : 'Selected dates · present / leave / late counts'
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
      className="min-w-0"
    >
      {loading ? (
        <div className="h-[200px] sm:h-[220px]" aria-hidden />
      ) : status === 'error' ? (
        <p className="py-8 text-center text-sm text-destructive">{error}</p>
      ) : !chart.points.length ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <Users className="size-8 text-muted-foreground/70" />
          <p className="text-sm font-medium">No attendance in this range</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <div>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {formatNumber(chart.totals.present)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                present · {formatNumber(chart.totals.leave)} leave ·{' '}
                {formatNumber(chart.totals.late)} late
                {chart.totals.duty > 0
                  ? ` · ${presentRate}% of duty`
                  : ''}
              </p>
            </div>
          </div>
          <DualAxisComboChart
            data={chart.points.map((point) => ({
              label: axisLabel(point.date, point.label),
              bar: point.present,
              bar2: point.leave,
              line: point.late,
            }))}
            barLabel="Present"
            bar2Label="Leave"
            lineLabel="Late"
            barFormatter={(value) => formatNumber(value)}
            bar2Formatter={(value) => formatNumber(value)}
            lineFormatter={(value) => formatNumber(value)}
            heightClassName="h-[200px] w-full sm:h-[220px]"
            xAxisInterval={chart.points.length > 20 ? 'preserveStartEnd' : 0}
            onPointClick={(point) => {
              const match = chart.points.find(
                (row) => axisLabel(row.date, row.label) === point.label,
              );
              if (match) openDay(match.date);
            }}
          />
        </div>
      )}
    </DashboardCard>
  );
}
