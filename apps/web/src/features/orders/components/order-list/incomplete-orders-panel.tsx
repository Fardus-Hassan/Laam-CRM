'use client';

import * as React from 'react';
import Link from 'next/link';
import type { IncompleteReport, IncompleteSyncStatus } from '@laam/types';
import { INCOMPLETE_REASON_LABELS, incompleteReasonLabel, incompleteReasonSchema } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { incompleteOrdersApi } from '@/features/orders/api/incomplete-orders-api';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';
import { cn } from '@/lib/utils';

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';

const REASONS = incompleteReasonSchema.options;

function dhakaYmd(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const PRESETS = [
  { id: 'today', label: 'Today', days: 0 },
  { id: '7d', label: '7 days', days: 6 },
  { id: '30d', label: '30 days', days: 29 },
] as const;

function minutesAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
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
  const [from, setFrom] = React.useState(() => dhakaYmd(-29));
  const [to, setTo] = React.useState(() => dhakaYmd());
  const [report, setReport] = React.useState<IncompleteReport | null>(null);
  const [reportError, setReportError] = React.useState<string | null>(null);
  const [syncStatus, setSyncStatus] = React.useState<IncompleteSyncStatus | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const { can } = usePermissions();

  const rangeValid = Boolean(from && to && from <= to);

  React.useEffect(() => {
    if (!rangeValid) return;
    let cancelled = false;
    incompleteOrdersApi
      .getReport(from, to)
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setReportError(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) setReportError(errorMessage(error, 'Could not load the report.'));
      });
    return () => {
      cancelled = true;
    };
  }, [from, to, rangeValid, refreshKey]);

  React.useEffect(() => {
    if (!useHttpApi) return;
    incompleteOrdersApi
      .getSyncStatus()
      .then(setSyncStatus)
      .catch(() => setSyncStatus(null));
  }, []);

  async function handleSync() {
    setSyncing(true);
    try {
      const result = await incompleteOrdersApi.syncFromWoo();
      const created = result.stores.reduce((sum, s) => sum + s.created, 0);
      const updated = result.stores.reduce((sum, s) => sum + s.updated, 0);
      const failedStores = result.stores.filter((s) => s.error);
      if (failedStores.length) {
        toast.error(failedStores.map((s) => `${s.name}: ${s.error}`).join(' · '));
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
        toast.success(`Woo sync done — ${fetched} checked, ${created} new, ${updated} updated`);
      }
      requestOrderNavCountsRefresh();
      onSynced();
    } catch (error) {
      toast.error(errorMessage(error, 'Sync from Woo failed.'));
    } finally {
      setSyncing(false);
    }
  }

  const allowed = can('orders.create');
  const canSync = allowed && useHttpApi && (syncStatus?.syncableStores ?? 0) > 0;
  const syncHint = !useHttpApi
    ? 'Sync needs the live API.'
    : !allowed
      ? 'You need order create permission to sync.'
      : syncStatus && syncStatus.syncableStores === 0
      ? 'Woo REST API keys not set yet.'
      : undefined;
  const showSetupLink =
    useHttpApi && allowed && syncStatus?.syncableStores === 0 && can('settings.manage');
  const autoSync = syncStatus?.syncableStores ? syncStatus.autoSync : undefined;

  const tiles = report
    ? [
        { id: 'total', label: 'Incomplete', value: report.total, tone: 'text-foreground' },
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
        { id: 'cancelled', label: 'Cancelled', value: report.cancelled, tone: 'text-muted-foreground' },
        { id: 'deleted', label: 'Deleted', value: report.deleted, tone: 'text-muted-foreground' },
      ]
    : [];

  return (
    <Card className={cn(ORDER_CARD_CLASS, 'min-w-0')}>
      <CardContent className="space-y-3 p-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              From
              <Input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => setFrom(event.target.value)}
                className="h-8 w-[9.5rem]"
              />
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              To
              <Input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="h-8 w-[9.5rem]"
              />
            </label>
            <div className="flex gap-1">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs"
                  onClick={() => {
                    setFrom(dhakaYmd(-preset.days));
                    setTo(dhakaYmd());
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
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
              <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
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
                  autoSync.lastError ? 'text-destructive' : 'text-muted-foreground',
                )}
                title={autoSync.lastError}
              >
                {!autoSync.enabled
                  ? 'Auto-sync off'
                  : autoSync.lastError
                    ? `Auto-sync failing: ${autoSync.lastError}`
                    : `Auto-sync every ${autoSync.intervalMinutes} min${
                        autoSync.lastRunAt ? ` · last ${minutesAgo(autoSync.lastRunAt)}` : ''
                      }`}
              </p>
            ) : null}
          </div>
        </div>

        {!rangeValid ? (
          <p className="text-xs text-destructive">From must be on or before To.</p>
        ) : reportError ? (
          <p className="text-xs text-destructive">{reportError}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(report ? tiles : PRESET_SKELETON).map((tile) => (
              <div key={tile.id} className="rounded-md border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{tile.label}</p>
                <p className={cn('text-lg font-semibold tabular-nums', tile.tone)}>
                  {report ? tile.value : '—'}
                </p>
              </div>
            ))}
          </div>
        )}

        {report && report.byReason.length > 0 ? (
          <p className="text-[11px] leading-5 text-muted-foreground">
            {report.byReason
              .map(
                (row) =>
                  `${incompleteReasonLabel(row.reason)}: ${row.total}${
                    row.recovered ? ` (${row.recovered} by team)` : ''
                  }${row.selfCompleted ? ` (${row.selfCompleted} by customer)` : ''}`,
              )
              .join(' · ')}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-1.5 border-t pt-3">
          <ReasonChip active={!reason} onClick={() => onReasonChange(undefined)}>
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
