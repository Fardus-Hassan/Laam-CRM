'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsLevel, MetaAdsListTotals, MetaAdsRow, MetaAdsSummary } from '@laam/types';
import { AlertTriangle } from 'lucide-react';
import { CrmDataTable } from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { buildMetaAdsListColumns } from '@/features/meta-ads/components/meta-ads-list-columns';
import { MetaAdsSyncButton } from '@/features/meta-ads/components/meta-ads-sync-button';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
} from '@/features/orders/components/create-order/section-layout';
import { metaMoney, MetaUsdRateField, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { listSummary, MetaAdsSummaryStrip } from '@/features/meta-ads/components/meta-ads-table-summary';
import { META_AGE_OPTIONS, META_GENDER_OPTIONS, metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
import { formatCurrency, formatUsd } from '@/lib/format';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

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

const TABS: Array<{ level: MetaAdsLevel | 'overview'; label: string; href: string }> = [
  { level: 'overview', label: 'Overview', href: '/dashboard/ads' },
  { level: 'campaign', label: 'Campaigns', href: '/dashboard/ads/campaigns' },
  { level: 'adset', label: 'Ad sets', href: '/dashboard/ads/ad-sets' },
  { level: 'ad', label: 'Ads', href: '/dashboard/ads/ads' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

function pct(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function MetaAdsPage({ level }: { level: MetaAdsLevel | 'overview' }) {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate, currency } = useMetaFx();
  const money = (value: number) => {
    const shown = metaMoney(value, displayRate);
    return shown.currency === 'bdt' ? formatCurrency(shown.value) : formatUsd(shown.value);
  };
  const canSetup = can('settings.manage');
  const namedPreset = (['today', 'yesterday', '3', '7'].includes(searchParams.get('preset') ?? '')
    ? searchParams.get('preset')
    : 'today') as Exclude<Preset, 'custom'>;
  const initial = presetRange(namedPreset);
  const initialCompare = presetRange('yesterday');
  const [preset, setPreset] = React.useState<Preset>(
    (queryParam(searchParams, 'preset', 'today') as Preset) || 'today',
  );
  const [comparePreset, setComparePreset] = React.useState<Preset>(
    (queryParam(searchParams, 'comparePreset', 'yesterday') as Preset) || 'yesterday',
  );
  const [from, setFrom] = React.useState(queryParam(searchParams, 'from', initial.from));
  const [to, setTo] = React.useState(queryParam(searchParams, 'to', initial.to));
  const [compare, setCompare] = React.useState({
    from: queryParam(searchParams, 'compareFrom', initialCompare.from),
    to: queryParam(searchParams, 'compareTo', initialCompare.to),
  });
  const [summary, setSummary] = React.useState<MetaAdsSummary | null>(null);
  const [rows, setRows] = React.useState<MetaAdsRow[]>([]);
  const [totals, setTotals] = React.useState<MetaAdsListTotals | null>(null);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(Number(queryParam(searchParams, 'page', '1')) || 1);
  const [pageSize, setPageSize] = React.useState(Number(queryParam(searchParams, 'pageSize', '25')) || 25);
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debounced, setDebounced] = React.useState(queryParam(searchParams, 'q'));
  const [status, setStatus] = React.useState(queryParam(searchParams, 'status', 'all'));
  const [accounts, setAccounts] = React.useState<string[]>(
    queryParam(searchParams, 'accounts').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [locations, setLocations] = React.useState<string[]>(
    queryParam(searchParams, 'locations').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [genders, setGenders] = React.useState<string[]>(
    queryParam(searchParams, 'genders').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [ages, setAges] = React.useState<string[]>(
    queryParam(searchParams, 'ages').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [objectives, setObjectives] = React.useState<string[]>(
    queryParam(searchParams, 'objectives').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [cprOp, setCprOp] = React.useState<'gte' | 'eq' | 'lte'>(
    (queryParam(searchParams, 'cprOp', 'gte') as 'gte' | 'eq' | 'lte') || 'gte',
  );
  const [cpr, setCpr] = React.useState(queryParam(searchParams, 'cpr'));
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const defaultWindow = presetRange('today');
  const defaultCompareWindow = presetRange('yesterday');
  usePersistQuery(
    [
      { key: 'preset', value: preset, omit: 'today' },
      { key: 'from', value: from, omit: defaultWindow.from },
      { key: 'to', value: to, omit: defaultWindow.to },
      { key: 'comparePreset', value: comparePreset, omit: 'yesterday' },
      { key: 'compareFrom', value: compare.from, omit: defaultCompareWindow.from },
      { key: 'compareTo', value: compare.to, omit: defaultCompareWindow.to },
      { key: 'q', value: debounced },
      { key: 'status', value: status, omit: 'all' },
      { key: 'accounts', value: accounts.join(',') },
      { key: 'locations', value: genders.length || ages.length ? '' : locations.join(',') },
      { key: 'genders', value: genders.join(',') },
      { key: 'ages', value: ages.join(',') },
      { key: 'objectives', value: objectives.join(',') },
      { key: 'cprOp', value: cprOp, omit: 'gte' },
      { key: 'cpr', value: cpr },
      { key: 'page', value: String(page), omit: '1' },
      { key: 'pageSize', value: String(pageSize), omit: '25' },
    ],
    (next) => {
      const today = presetRange('today');
      const yesterday = presetRange('yesterday');
      setPreset((next.preset || 'today') as Preset);
      setComparePreset((next.comparePreset || 'yesterday') as Preset);
      setFrom(next.from || today.from);
      setTo(next.to || today.to);
      setCompare({
        from: next.compareFrom || yesterday.from,
        to: next.compareTo || yesterday.to,
      });
      setQuery(next.q || '');
      setDebounced(next.q || '');
      setStatus(next.status || 'all');
      setAccounts(next.accounts ? next.accounts.split(',').filter(Boolean) : []);
      setLocations(next.locations ? next.locations.split(',').filter(Boolean) : []);
      setGenders(next.genders ? next.genders.split(',').filter(Boolean) : []);
      setAges(next.ages ? next.ages.split(',').filter(Boolean) : []);
      setObjectives(next.objectives ? next.objectives.split(',').filter(Boolean) : []);
      setCprOp((next.cprOp || 'gte') as 'gte' | 'eq' | 'lte');
      setCpr(next.cpr || '');
      setPage(Number(next.page) || 1);
      setPageSize(Number(next.pageSize) || 25);
    },
  );

  const pageResetReady = React.useRef(false);
  React.useEffect(() => {
    if (!pageResetReady.current) {
      pageResetReady.current = true;
      return;
    }
    setPage(1);
  }, [from, to, debounced, status, accounts, locations, genders, ages, objectives, cprOp, cpr, level]);

  const load = React.useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    setError(null);
    try {
      const nextSummary = await metaAdsApi.summary(from, to, objectives);
      setSummary(nextSummary);
      if (level !== 'overview') {
        const list = await metaAdsApi.rows({
          level,
          from,
          to,
          q: debounced || undefined,
          status: status === 'all' ? undefined : status,
          adAccountIds: accounts,
          locations: genders.length || ages.length ? [] : locations,
          genders,
          ages,
          objectives,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cpr.trim() ? Number(cpr) / (currency === 'bdt' && rate && rate > 0 ? rate : 1) : undefined,
          page,
          pageSize,
        });
        setRows(list.items);
        setTotals(list.totals ?? null);
        setTotal(list.total);
      } else {
        setTotals(null);
        setRows([]);
        setTotal(0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Meta ads');
    } finally {
      setLoading(false);
    }
  }, [from, to, level, debounced, status, accounts, locations, genders, ages, objectives, cprOp, cpr, rate, currency, page, pageSize]);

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
      return;
    }
    setComparePreset(next);
    if (next === 'custom') return;
    setCompare(presetRange(next));
  }

  const kpis = totals
    ? [
        { label: 'Spend', value: money(totals.spend) },
        { label: 'Impressions', value: totals.impressions.toLocaleString() },
        { label: 'Clicks', value: totals.clicks.toLocaleString() },
        { label: 'CTR', value: totals.impressions ? pct((totals.clicks / totals.impressions) * 100) : '—' },
        { label: 'CPC', value: totals.clicks ? money(totals.spend / totals.clicks) : '—' },
        { label: 'CPM', value: totals.impressions ? money((totals.spend / totals.impressions) * 1000) : '—' },
        { label: 'Meta purchases', value: totals.purchases.toLocaleString() },
        { label: 'Purchase value', value: money(totals.purchaseValue) },
      ]
    : [];

  return (
    <PageShell
      title="Meta Ads"
      description="Spend, clicks and results from the ad accounts connected in Settings."
      breadcrumbs={[{ label: 'Growth' }, { label: 'Meta Ads' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => (
            <Button
              key={tab.href}
              type="button"
              size="sm"
              variant={tab.level === level ? 'default' : 'outline'}
              asChild
            >
              <Link href={tab.href}>{tab.label}</Link>
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="ml-auto flex items-center gap-3">
            <MetaUsdRateField canEdit={canSync} />
            {canSync ? (
              <MetaAdsSyncButton
                disabled={!summary?.connected}
                accounts={summary?.accounts ?? []}
                lastSyncAt={summary?.lastSyncAt}
                onSynced={load}
              />
            ) : null}
          </div>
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
            <FormField label="Ad account">
              <FormMultiSelect
                value={accounts}
                onChange={setAccounts}
                options={(summary?.accounts ?? []).map((account) => ({
                  value: account.id,
                  label: account.name,
                  description: account.id,
                }))}
                placeholder="All accounts"
                searchPlaceholder="Search accounts…"
                searchable
                portal
              />
            </FormField>
            <FormField label="Location">
              <FormMultiSelect
                value={genders.length || ages.length ? [] : locations}
                onChange={setLocations}
                options={(summary?.locations ?? []).map((location) => ({ value: location, label: location }))}
                placeholder={genders.length || ages.length ? 'Off with gender or age' : 'All locations'}
                searchPlaceholder="Search locations…"
                searchable
                portal
                disabled={genders.length > 0 || ages.length > 0}
              />
            </FormField>
            <FormField label="Gender">
              <FormMultiSelect
                value={genders}
                onChange={(next) => {
                  setGenders(next);
                  if (next.length) setLocations([]);
                }}
                options={META_GENDER_OPTIONS}
                placeholder="All genders"
                portal
              />
            </FormField>
            <FormField label="Age">
              <FormMultiSelect
                value={ages}
                onChange={(next) => {
                  setAges(next);
                  if (next.length) setLocations([]);
                }}
                options={META_AGE_OPTIONS}
                placeholder="All ages"
                portal
              />
            </FormField>
            <FormField label="Objective">
              <FormMultiSelect
                value={objectives}
                onChange={setObjectives}
                options={metaObjectiveOptions(summary?.objectives ?? [])}
                placeholder="All objectives"
                searchPlaceholder="Search objectives…"
                searchable
                portal
              />
            </FormField>
            <FormSelect value={status} onChange={setStatus} options={STATUS_OPTIONS} />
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

        {summary && !summary.connected ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-medium">Meta is not connected</p>
                <p className="mt-1 max-w-xl text-xs text-muted-foreground">
                  Add the Ad Account ID and System User token in Settings. This page stays
                  here so the team can open it before the account is connected.
                </p>
              </div>
              {canSetup ? (
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/meta">Connect Meta</Link>
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Ask an admin to connect Meta in Settings → Integrations.
                </p>
              )}
            </CardContent>
          </Card>
        ) : null}

        {summary?.lastError ? (
          <p className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {summary.lastError}
          </p>
        ) : null}

        {summary?.connected && !summary.lastSyncAt ? (
          <p className="text-xs text-muted-foreground">
            Connected. Sync once to load the last {summary.syncDays} days. Older dates stay empty
            until a later sync window covers them.
          </p>
        ) : null}

        {error ? <p className="text-xs text-destructive">{error}</p> : null}

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {(totals ? kpis : Array.from({ length: 8 }, (_, i) => ({ label: ' ', value: '—' }))).map(
            (kpi, index) => (
              <div key={`${kpi.label}-${index}`} className="rounded-md border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{kpi.label || '…'}</p>
                <p className="text-lg font-semibold tabular-nums">{loading && !totals ? '…' : kpi.value}</p>
              </div>
            ),
          )}
        </div>

        {level !== 'overview' ? (
          <div className="space-y-3">
            {genders.length || ages.length ? (
              <p className="text-xs text-muted-foreground">
                Gender and age come from Meta. Location is off so spend is not counted twice.
              </p>
            ) : null}
            {(summary?.objectives.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground">
                Sync once to fill campaign objective. Dates outside that sync stay out of this filter.
              </p>
            ) : null}
            <CrmDataTable
              columns={buildMetaAdsListColumns(level)}
              data={rows}
              getRowId={(row) => row.objectId}
              isLoading={loading}
              emptyMessage="No rows in this range. Sync after connecting, or widen the dates."
              entityLabel={level === 'ad' ? 'ads' : level === 'adset' ? 'ad sets' : 'campaigns'}
              density="compact"
              minTableWidth={1100}
              search={query}
              onSearchChange={setQuery}
              searchPlaceholder="Search name or id"
              showPagination
              manualPagination
              manualSorting
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
            <MetaAdsSummaryStrip items={listSummary(totals, displayRate)} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Purchases are what Meta reports. Confirmed and delivered orders from CRM are matched
            in the next step. Numbers use the campaign total, so they are not double-counted across
            ad sets.
          </p>
        )}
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
