'use client';

import * as React from 'react';
import Link from 'next/link';
import { endOfDay, startOfDay, subDays } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import type {
  WebsiteIngestLogListResponse,
  WebsiteIngestSummary,
  WebsiteStore,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { websiteSettingsApi } from '@/features/settings/api/website-settings-api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 25;

const RESULT_LABELS: Record<string, string> = {
  created: 'New order',
  updated: 'Updated',
  linked: 'Linked',
  duplicate: 'No change',
  rejected: 'Rejected',
};

const CHANNEL_LABELS: Record<string, string> = {
  webhook: 'Webhook',
  auto_sync: 'Auto-sync',
  manual_sync: 'Manual sync',
};

function resultBadgeVariant(result: string) {
  if (result === 'rejected') return 'destructive' as const;
  if (result === 'created') return 'success' as const;
  if (result === 'duplicate') return 'secondary' as const;
  return 'outline' as const;
}

function defaultRange(): DateRange {
  const now = new Date();
  return { from: startOfDay(subDays(now, 6)), to: endOfDay(now) };
}

function rangeBounds(range: DateRange | undefined) {
  const fallback = defaultRange();
  const from = startOfDay(range?.from ?? fallback.from!);
  const to = endOfDay(range?.to ?? range?.from ?? fallback.to!);
  return { from: from.toISOString(), to: to.toISOString() };
}

type Props = {
  store: WebsiteStore | null;
  onOpenChange: (open: boolean) => void;
};

export function WebsiteStoreIngestLogDialog({ store, onOpenChange }: Props) {
  const [range, setRange] = React.useState<DateRange | undefined>(defaultRange);
  const [summary, setSummary] = React.useState<WebsiteIngestSummary | null>(null);
  const [logs, setLogs] = React.useState<WebsiteIngestLogListResponse | null>(null);
  const [result, setResult] = React.useState('');
  const [channel, setChannel] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  const storeId = store?.id;
  const bounds = React.useMemo(() => rangeBounds(range), [range]);

  React.useEffect(() => {
    if (!storeId) return;
    setRange(defaultRange());
    setResult('');
    setChannel('');
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  }, [storeId]);

  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  React.useEffect(() => {
    setPage(1);
  }, [bounds, result, channel, debouncedSearch]);

  React.useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    Promise.all([
      websiteSettingsApi.ingestSummary(storeId, { ...bounds, tz }),
      websiteSettingsApi.ingestLogs(storeId, {
        ...bounds,
        result: result || undefined,
        channel: channel || undefined,
        search: debouncedSearch || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    ])
      .then(([nextSummary, nextLogs]) => {
        if (cancelled) return;
        setSummary(nextSummary);
        setLogs(nextLogs);
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : 'Could not load the log');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeId, bounds, result, channel, debouncedSearch, page, reloadKey]);

  const totalPages = logs ? Math.max(1, Math.ceil(logs.total / logs.pageSize)) : 1;

  return (
    <Dialog open={Boolean(store)} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{store?.name} — order log</DialogTitle>
          <DialogDescription>
            How many orders came from this site, and every delivery CRM received (with the reason
            when one was rejected).
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker
            align="start"
            value={range}
            onChange={setRange}
            allowAllTime={false}
            placeholder="Last 7 days"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => setReloadKey((k) => k + 1)}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
          {error ? <span className="text-xs text-destructive">{error}</span> : null}
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          <section className="space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ['Orders', summary?.totals.orders, 'Order list count for these dates (Incomplete not included)'],
                  ['Cancelled', summary?.totals.cancelled, 'Of the orders, now cancelled'],
                  ['Incomplete', summary?.totals.incomplete, 'Leads still in Incomplete'],
                  ['Rejected', summary?.totals.rejected, 'Deliveries CRM could not accept — see log'],
                ] as const
              ).map(([label, value, hint]) => (
                <div key={label} className="rounded-lg border px-3 py-2" title={hint}>
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      label === 'Rejected' && (value ?? 0) > 0 && 'text-destructive',
                    )}
                  >
                    {value ?? '—'}
                  </p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Date</th>
                    <th className="px-3 py-2 text-right font-medium">Orders</th>
                    <th className="px-3 py-2 text-right font-medium">Cancelled</th>
                    <th className="px-3 py-2 text-right font-medium">Incomplete</th>
                    <th className="px-3 py-2 text-right font-medium">Rejected</th>
                  </tr>
                </thead>
                <tbody>
                  {(summary?.days ?? []).map((day) => (
                    <tr key={day.date} className="border-t">
                      <td className="px-3 py-1.5">{day.date}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums font-medium">{day.orders}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{day.cancelled}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{day.incomplete}</td>
                      <td
                        className={cn(
                          'px-3 py-1.5 text-right tabular-nums',
                          day.rejected > 0 && 'font-medium text-destructive',
                        )}
                      >
                        {day.rejected}
                      </td>
                    </tr>
                  ))}
                  {!summary && !loading ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-xs text-muted-foreground">
                        No data
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <p className="mr-auto text-sm font-medium">
                Delivery log{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  ({logs?.total ?? 0} · kept {logs?.retentionDays ?? 90} days · sync re-checks with no
                  change are not listed)
                </span>
              </p>
              <FormSelect
                className="w-36"
                value={result}
                onChange={setResult}
                searchable={false}
                options={[
                  { value: '', label: 'All results' },
                  ...Object.entries(RESULT_LABELS).map(([value, label]) => ({ value, label })),
                ]}
              />
              <FormSelect
                className="w-36"
                value={channel}
                onChange={setChannel}
                searchable={false}
                options={[
                  { value: '', label: 'All channels' },
                  ...Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label })),
                ]}
              />
              <FormInput
                className="w-48"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Woo #, order #, phone…"
              />
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Time</th>
                    <th className="px-3 py-2 text-left font-medium">Result</th>
                    <th className="px-3 py-2 text-left font-medium">Site #</th>
                    <th className="px-3 py-2 text-left font-medium">Status</th>
                    <th className="px-3 py-2 text-left font-medium">CRM order</th>
                    <th className="px-3 py-2 text-left font-medium">Customer</th>
                    <th className="px-3 py-2 text-right font-medium">Amount</th>
                    <th className="px-3 py-2 text-left font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {(logs?.items ?? []).map((row) => (
                    <tr key={row.id} className="border-t align-top">
                      <td className="whitespace-nowrap px-3 py-1.5 text-xs">
                        {formatDateTime(row.createdAt)}
                        <span className="block text-[11px] text-muted-foreground">
                          {CHANNEL_LABELS[row.channel] ?? row.channel}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <Badge variant={resultBadgeVariant(row.result)} className="text-[10px]">
                          {RESULT_LABELS[row.result] ?? row.result}
                        </Badge>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-xs">{row.externalOrderId ?? '—'}</td>
                      <td className="px-3 py-1.5 text-xs">
                        {row.externalStatus ?? '—'}
                        {row.crmStatus ? (
                          <span className="block text-[11px] text-muted-foreground">
                            CRM: {row.crmStatus}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-1.5 text-xs">
                        {row.orderNumber ? (
                          <Link
                            href={`/dashboard/orders/${encodeURIComponent(row.orderNumber)}`}
                            className="font-medium text-primary hover:underline"
                          >
                            {row.orderNumber}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-xs">
                        {row.customerName ?? '—'}
                        {row.customerPhone ? (
                          <span className="block text-[11px] text-muted-foreground">
                            {row.customerPhone}
                          </span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right text-xs tabular-nums">
                        {row.amount != null ? formatCurrency(row.amount) : '—'}
                      </td>
                      <td
                        className={cn(
                          'max-w-72 px-3 py-1.5 text-xs break-words',
                          row.result === 'rejected' ? 'text-destructive' : 'text-muted-foreground',
                        )}
                      >
                        {row.message ?? ''}
                      </td>
                    </tr>
                  ))}
                  {logs && !logs.items.length ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-xs text-muted-foreground">
                        Nothing received for these filters.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loading || page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loading || page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
