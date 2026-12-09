'use client';

import * as React from 'react';
import Link from 'next/link';
import type { IncompleteReport, IncompleteSyncStatus } from '@laam/types';
import {
  INCOMPLETE_REASON_LABELS,
  incompleteReasonSchema,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { incompleteOrdersApi } from '@/features/orders/api/incomplete-orders-api';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';
import {
  getRangeDayCount,
  resolvePresetToRange,
  toISODateRange,
} from '@/lib/date-range';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';

const REASONS = incompleteReasonSchema.options;

/** Report endpoint caps the window at 366 days. */
const MAX_REPORT_DAYS = 366;

function minutesAgo(iso: string): string {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60_000),
  );
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

type IncompleteOrdersPanelProps = {
  reason?: string;
  onReasonChange: (reason: string | undefined) => void;
  /** Bumped by the list on refresh / realtime so the funnel stays live. */
  refreshKey: number;
  onSynced: () => void;
};

export function IncompleteOrdersPanel({
  reason,
  onReasonChange,
  refreshKey,
  onSynced,
}: IncompleteOrdersPanelProps) {
  const [range, setRange] = React.useState<DateRange | undefined>(() =>
    resolvePresetToRange('last_30'),
  );
  const [timeFrom, setTimeFrom] = React.useState<string | undefined>();
  const [timeTo, setTimeTo] = React.useState<string | undefined>();
  const iso = toISODateRange(range);
  const from = iso?.from ?? '';
  const to = iso?.to ?? '';
  const [report, setReport] = React.useState<IncompleteReport | null>(null);
  const [reportError, setReportError] = React.useState<string | null>(null);
  const [syncStatus, setSyncStatus] =
    React.useState<IncompleteSyncStatus | null>(null);
  const [syncStatusError, setSyncStatusError] = React.useState<string | null>(
    null,
  );
  const [syncing, setSyncing] = React.useState(false);
  const { can } = usePermissions();

  const rangeValid = Boolean(
    range?.from &&
      range.to &&
      getRangeDayCount(range.from, range.to) <= MAX_REPORT_DAYS,
  );

  React.useEffect(() => {
    if (!rangeValid) return;
    let cancelled = false;
    incompleteOrdersApi
      .getReport(from, to, { timeFrom, timeTo })
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setReportError(null);
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setReportError(errorMessage(error, 'Could not load the report.'));
      });
    return () => {
      cancelled = true;
    };
  }, [from, to, timeFrom, timeTo, rangeValid, refreshKey]);

  const loadSyncStatus = React.useCallback(() => {
    if (!useHttpApi) return;
    incompleteOrdersApi
      .getSyncStatus()
      .then((next) => {
        setSyncStatus(next);
        setSyncStatusError(null);
      })
      .catch((error: unknown) => {
        setSyncStatus(null);
        setSyncStatusError(errorMessage(error, 'Could not check Woo sync.'));
      });
  }, []);

  React.useEffect(() => {
    loadSyncStatus();
  }, [loadSyncStatus, refreshKey]);

  React.useEffect(() => {
    if (!useHttpApi) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadSyncStatus();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadSyncStatus]);

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await incompleteOrdersApi.syncFromWoo();
      const created = result.stores.reduce((sum, s) => sum + s.created, 0);
      const updated = result.stores.reduce((sum, s) => sum + s.updated, 0);
      const failedStores = result.stores.filter((s) => s.error);
      if (failedStores.length) {
        toast.error(
          failedStores.map((s) => `${s.name}: ${s.error}`).join(' · '),
        );
      }
      const failures = result.stores.flatMap((s) => s.failures ?? []);
      const failedCount = result.stores.reduce((sum, s) => sum + s.failed, 0);
      if (failedCount) {
        toast.error(
          `${failedCount} Woo order(s) could not be imported — ${failures
            .map((f) => `#${f.externalOrderId}: ${f.message}`)
            .join(' · ')}`,
          { duration: 15_000 },
        );
      }
      if (failedStores.length < result.stores.length) {
        const fetched = result.stores.reduce((sum, s) => sum + s.fetched, 0);
        toast.success(
          `Woo sync done — ${fetched} checked, ${created} new, ${updated} updated`,
        );
      }
      const truncatedStores = result.stores.filter((s) => s.truncated && !s.error);
      if (truncatedStores.length) {
        toast.warning(
          `${truncatedStores.map((s) => s.name).join(', ')}: too many recent changes for one sync — the latest were checked, auto-sync will cover the rest.`,
          { duration: 10_000 },
        );
      }
      requestOrderNavCountsRefresh();
      loadSyncStatus();
      onSynced();
    } catch (error) {
      toast.error(errorMessage(error, 'Sync from Woo failed.'));
    } finally {
      setSyncing(false);
    }
  }

  const allowed = can('orders.create');
  const keysMissing = syncStatus !== null && syncStatus.syncableStores === 0;
  const canSync = allowed && useHttpApi && !keysMissing;
  const syncHint = !useHttpApi
    ? 'Sync needs the live API.'
    : !allowed
      ? 'You need order create permission to sync.'
      : keysMissing
        ? 'Woo REST API keys not set yet.'
        : syncStatusError
          ? syncStatusError
          : undefined;
  const showSetupLink =
    useHttpApi &&
    allowed &&
    syncStatus?.syncableStores === 0 &&
    can('settings.manage');
  const autoSync = syncStatus?.syncableStores ? syncStatus.autoSync : undefined;

  const tiles = report
    ? [
        {
          id: 'total',
          label: 'Incomplete',
          value: report.total,
          tone: 'text-foreground',
        },
        {
          id: 'recovered',
          label: `Recovered by team · ${report.recoveryRate}%`,
          value: report.recovered,
          tone: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          id: 'self',
          label: 'Customer submitted',
          value: report.selfCompleted,
          tone: 'text-sky-600 dark:text-sky-400',
        },
        {
          id: 'still',
          label: 'Still incomplete',
          value: report.stillIncomplete,
          tone: 'text-amber-600 dark:text-amber-400',
        },
        {
          id: 'cancelled',
          label: 'Cancelled',
          value: report.cancelled,
          tone: 'text-muted-foreground',
        },
        {
          id: 'deleted',
          label: 'Deleted',
          value: report.deleted,
          tone: 'text-muted-foreground',
        },
      ]
    : [];

  return (
    <Card className={cn(ORDER_CARD_CLASS, 'min-w-0')}>
      <CardContent className="space-y-3 p-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <DateRangePicker
            align="start"
            value={range}
            preset={timeFrom && timeTo ? 'hourly' : undefined}
            timeFrom={timeFrom}
            timeTo={timeTo}
            onChange={(next, apply) => {
              if (!next?.from) return;
              setRange(next);
              if (apply?.preset === 'hourly' && apply.timeFrom && apply.timeTo) {
                setTimeFrom(apply.timeFrom);
                setTimeTo(apply.timeTo);
              } else {
                setTimeFrom(undefined);
                setTimeTo(undefined);
              }
            }}
            allowAllTime={false}
            placeholder="Last 30 days"
          />
          <div className="flex flex-col items-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={!canSync || syncing}
              onClick={() => void handleSync()}
              title={syncHint}
            >
              <RefreshCw
                className={cn('size-3.5', syncing && 'animate-spin')}
              />
              {syncing ? 'Syncing…' : 'Sync from Woo'}
            </Button>
            {syncHint ? (
              <p className="max-w-xs text-right text-[11px] text-muted-foreground">
                {syncHint}
                {showSetupLink ? (
                  <>
                    {' '}
                    <Link
                      href="/dashboard/settings/integrations/websites"
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Set up keys
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}
            {autoSync ? (
              <p
                className={cn(
                  'max-w-xs text-right text-[11px]',
                  autoSync.lastError
                    ? 'text-destructive'
                    : 'text-muted-foreground',
                )}
                title={autoSync.lastError}
              >
                {!autoSync.enabled
                  ? 'Auto-sync off'
                  : autoSync.lastError
                    ? `Auto-sync failing: ${autoSync.lastError}`
                    : `Auto-sync every ${autoSync.intervalMinutes} min · full check hourly${
                        autoSync.lastRunAt
                          ? ` · last ${minutesAgo(autoSync.lastRunAt)}`
                          : ''
                      }`}
              </p>
            ) : null}
          </div>
        </div>

        {!rangeValid ? (
          <p className="text-xs text-destructive">
            Pick a range of up to {MAX_REPORT_DAYS} days.
          </p>
        ) : reportError ? (
          <p className="text-xs text-destructive">{reportError}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(report ? tiles : PRESET_SKELETON).map((tile) => (
              <div
                key={tile.id}
                className="rounded-md border bg-muted/30 px-3 py-2"
              >
                <p className="text-[11px] text-muted-foreground">
                  {tile.label}
                </p>
                {report ? (
                  <p
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      tile.tone,
                    )}
                  >
                    {tile.value}
                  </p>
                ) : (
                  <Skeleton className="mt-1 h-7 w-16" />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 border-t pt-3">
          <ReasonChip
            active={!reason}
            onClick={() => onReasonChange(undefined)}
          >
            All reasons
          </ReasonChip>
          {REASONS.map((slug) => (
            <ReasonChip
              key={slug}
              active={reason === slug}
              onClick={() => onReasonChange(reason === slug ? undefined : slug)}
            >
              {INCOMPLETE_REASON_LABELS[slug]}
            </ReasonChip>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const PRESET_SKELETON = [
  { id: 'total', label: 'Incomplete', value: 0, tone: '' },
  { id: 'recovered', label: 'Recovered by team', value: 0, tone: '' },
  { id: 'self', label: 'Customer submitted', value: 0, tone: '' },
  { id: 'still', label: 'Still incomplete', value: 0, tone: '' },
  { id: 'cancelled', label: 'Cancelled', value: 0, tone: '' },
  { id: 'deleted', label: 'Deleted', value: 0, tone: '' },
];

function ReasonChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-background text-muted-foreground hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}
