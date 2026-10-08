'use client';

import * as React from 'react';
import Link from 'next/link';
import type { MetaAdsDashboard } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { CrmDataTable, useClientPagedRows, type CrmSortState } from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { PageShell } from '@/components/layout/page-shell';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { buildMetaAdsDashboardColumns } from '@/features/meta-ads/components/meta-ads-dashboard-columns';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type Preset = 'today' | 'yesterday' | '3' | '7' | 'custom';

const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '3', label: '3 days' },
  { id: '7', label: '7 days' },
  { id: 'custom', label: 'Custom' },
];

function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function shift(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + days);
  return ymd(date);
}

function presetRange(preset: Exclude<Preset, 'custom'>): { from: string; to: string } {
  const today = ymd(new Date());
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') {
    const day = shift(today, -1);
    return { from: day, to: day };
  }
  const length = preset === '3' ? 3 : 7;
  return { from: shift(today, -(length - 1)), to: today };
}

function previousRange(from: string, to: string): { from: string; to: string } {
  const start = new Date(`${from}T00:00:00`).getTime();
  const end = new Date(`${to}T00:00:00`).getTime();
  const days = Math.round((end - start) / 86_400_000) + 1;
  const compareTo = shift(from, -1);
  return { from: shift(compareTo, -(days - 1)), to: compareTo };
}

const DASHBOARD_COLUMNS = buildMetaAdsDashboardColumns();

export function MetaAdsDashboard() {
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const canSetup = can('settings.manage');
  const initial = presetRange('7');
  const [preset, setPreset] = React.useState<Preset>('7');
  const [comparePreset, setComparePreset] = React.useState<Preset>('custom');
  const [from, setFrom] = React.useState(initial.from);
  const [to, setTo] = React.useState(initial.to);
  const [compare, setCompare] = React.useState(previousRange(initial.from, initial.to));
  const [accounts, setAccounts] = React.useState<string[]>([]);
  const [locations, setLocations] = React.useState<string[]>([]);
  const [status, setStatus] = React.useState('all');
  const [cprOp, setCprOp] = React.useState<'gte' | 'eq' | 'lte'>('gte');
  const [cpr, setCpr] = React.useState('');
  const [sort, setSort] = React.useState<CrmSortState>({ id: 'spend', desc: true });
  const [data, setData] = React.useState<MetaAdsDashboard | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(
        await metaAdsApi.dashboard({
          from,
          to,
          compareFrom: compare.from,
          compareTo: compare.to,
          adAccountIds: accounts,
          locations,
          status: status === 'all' ? undefined : status,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cpr.trim() ? Number(cpr) : undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the Meta dashboard');
    } finally {
      setLoading(false);
    }
  }, [from, to, compare.from, compare.to, accounts, locations, status, cprOp, cpr]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function applyPreset(next: Preset, target: 'current' | 'compare') {
    if (target === 'current') {
      setPreset(next);
      if (next === 'custom') return;
      const range = presetRange(next);
      setFrom(range.from);
      setTo(range.to);
      if (comparePreset === 'custom') setCompare(previousRange(range.from, range.to));
      return;
    }
    setComparePreset(next);
    if (next === 'custom') return;
    setCompare(presetRange(next));
  }

  const rows = React.useMemo(() => {
    const items = [...(data?.items ?? [])];
    items.sort((a, b) => {
      const left = a[sort.id as keyof typeof a];
      const right = b[sort.id as keyof typeof b];
      const result =
        typeof left === 'string' || typeof right === 'string'
          ? String(left ?? '').localeCompare(String(right ?? ''))
          : Number(left ?? 0) - Number(right ?? 0);
      return sort.desc ? -result : result;
    });
    return items;
  }, [data?.items, sort]);

  const paged = useClientPagedRows(rows, {
    initialPageSize: 25,
    resetKey: `${from}|${to}|${compare.from}|${compare.to}|${accounts.join()}|${locations.join()}|${status}|${cpr}`,
  });

  return (
    <PageShell
      title="Meta Ads"
      description="Campaign results from Meta, compared with the period you pick."
      breadcrumbs={[{ label: 'Growth' }, { label: 'Meta Ads' }]}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/ads/real-sales">Real sales</Link>
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/ads/ad-sets">Ad sets</Link>
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/ads/ads">Ads</Link>
          </Button>
          {canSync ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="ml-auto"
              disabled={syncing || !data?.connected}
              onClick={() => {
                setSyncing(true);
                void metaAdsApi
                  .sync()
                  .then((result) => {
                    toast.success(`Synced ${result.rows} rows`);
                    return load();
                  })
                  .catch((err) =>
                    toast.error(err instanceof Error ? err.message : 'Sync failed'),
                  )
                  .finally(() => setSyncing(false));
              }}
            >
              <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
              {syncing ? 'Syncing…' : 'Sync now'}
            </Button>
          ) : null}
        </div>

        <Card className={ORDER_CARD_CLASS}>
          <CardContent className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-4">
            <PresetField
              label="Date"
              preset={preset}
              onPreset={(value) => applyPreset(value, 'current')}
              from={from}
              to={to}
              onCustom={(nextFrom, nextTo) => {
                setFrom(nextFrom);
                setTo(nextTo);
              }}
            />
            <PresetField
              label="Compare"
              preset={comparePreset}
              onPreset={(value) => applyPreset(value, 'compare')}
              from={compare.from}
              to={compare.to}
              onCustom={(nextFrom, nextTo) => setCompare({ from: nextFrom, to: nextTo })}
            />
            <CheckFilter
              label="Ad account"
              options={(data?.accounts ?? []).map((account) => ({
                id: account.id,
                label: account.name,
              }))}
              selected={accounts}
              onChange={setAccounts}
            />
            <CheckFilter
              label="Location"
              options={(data?.locations ?? []).map((location) => ({
                id: location,
                label: location,
              }))}
              selected={locations}
              onChange={setLocations}
            />
            <FormSelect
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'ACTIVE', label: 'Active' },
                { value: 'PAUSED', label: 'Paused' },
                { value: 'ARCHIVED', label: 'Archived' },
              ]}
            />
            <div className="flex gap-2">
              <div className="w-24">
                <FormSelect
                  value={cprOp}
                  onChange={(value) => setCprOp(value as 'gte' | 'eq' | 'lte')}
                  options={[
                    { value: 'gte', label: '≥' },
                    { value: 'eq', label: '=' },
                    { value: 'lte', label: '≤' },
                  ]}
                />
              </div>
              <Input
                inputMode="decimal"
                placeholder="Cost / purchase"
                value={cpr}
                onChange={(event) => setCpr(event.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {data && !data.connected ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm">Meta is not connected yet.</p>
              {canSetup ? (
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/meta">Connect Meta</Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        {data?.lastError ? <p className="text-xs text-destructive">{data.lastError}</p> : null}

        <CrmDataTable
          columns={DASHBOARD_COLUMNS}
          data={loading ? [] : paged.pageRows}
          getRowId={(row) => row.campaignId}
          isLoading={loading}
          emptyMessage="No campaigns in this range. Connect Meta and sync, or change the dates."
          entityLabel="campaigns"
          density="compact"
          minTableWidth={1600}
          showToolbar={false}
          showPagination
          manualSorting
          sort={sort}
          onSortChange={(next) => setSort(next ?? { id: 'spend', desc: true })}
          page={paged.page}
          pageSize={paged.pageSize}
          total={paged.total}
          pageSizeOptions={paged.pageSizeOptions}
          onPageChange={paged.setPage}
          onPageSizeChange={paged.setPageSize}
        />
      </div>
    </PageShell>
  );
}

function PresetField({
  label,
  preset,
  onPreset,
  from,
  to,
  onCustom,
}: {
  label: string;
  preset: Preset;
  onPreset: (preset: Preset) => void;
  from: string;
  to: string;
  onCustom: (from: string, to: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-1">
        {PRESETS.map((item) => (
          <Button
            key={item.id}
            type="button"
            size="sm"
            variant={preset === item.id ? 'default' : 'outline'}
            onClick={() => onPreset(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      {preset === 'custom' ? (
        <DateRangePicker
          align="start"
          allowAllTime={false}
          value={{ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) }}
          onChange={(range) => {
            if (!range?.from || !range.to) return;
            onCustom(ymd(range.from), ymd(range.to));
          }}
        />
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {from} → {to}
        </p>
      )}
    </div>
  );
}

function CheckFilter({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: Array<{ id: string; label: string }>;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] text-muted-foreground">
        {label}
        {selected.length ? ` · ${selected.length}` : ' · all'}
      </p>
      <div className="max-h-24 space-y-1 overflow-auto rounded-md border px-2 py-1">
        {options.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">None yet</p>
        ) : (
          options.map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...selected, option.id]
                      : selected.filter((id) => id !== option.id),
                  )
                }
              />
              {option.label}
            </label>
          ))
        )}
      </div>
    </div>
  );
}
