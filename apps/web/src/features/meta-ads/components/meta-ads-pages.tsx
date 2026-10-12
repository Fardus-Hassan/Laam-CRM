'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsLevel, MetaAdsListTotals, MetaAdsRow, MetaAdsSummary } from '@laam/types';
import { AlertTriangle } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { CrmDataTable } from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { PageShell } from '@/components/layout/page-shell';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
import { formatCurrency, formatUsd } from '@/lib/format';
import { rangeFromISO, resolvePresetToRange, toISODateRange } from '@/lib/date-range';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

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
  const { displayRate } = useMetaFx();
  const money = (value: number) => {
    const shown = metaMoney(value, displayRate);
    return shown.currency === 'bdt' ? formatCurrency(shown.value) : formatUsd(shown.value);
  };
  const canSetup = can('settings.manage');
  const defaultRange = toISODateRange(resolvePresetToRange('today'));
  const [range, setRange] = React.useState<DateRange | undefined>(() => {
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    if (from && to) return rangeFromISO(from, to);
    return resolvePresetToRange('today');
  });
  const iso = toISODateRange(range);
  const from = iso?.from ?? '';
  const to = iso?.to ?? '';
  const [summary, setSummary] = React.useState<MetaAdsSummary | null>(null);
  const [rows, setRows] = React.useState<MetaAdsRow[]>([]);
  const [totals, setTotals] = React.useState<MetaAdsListTotals | null>(null);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(Number(queryParam(searchParams, 'page', '1')) || 1);
  const [pageSize, setPageSize] = React.useState(Number(queryParam(searchParams, 'pageSize', '25')) || 25);
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debounced, setDebounced] = React.useState(queryParam(searchParams, 'q'));
  const [status, setStatus] = React.useState(queryParam(searchParams, 'status', 'all'));
  const [accountId, setAccountId] = React.useState(queryParam(searchParams, 'account', 'all'));
  const [objectives, setObjectives] = React.useState<string[]>(
    queryParam(searchParams, 'objectives').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  usePersistQuery(
    [
      { key: 'from', value: from, omit: defaultRange?.from ?? '' },
      { key: 'to', value: to, omit: defaultRange?.to ?? '' },
      { key: 'q', value: debounced },
      { key: 'status', value: status, omit: 'all' },
      { key: 'account', value: accountId, omit: 'all' },
      { key: 'objectives', value: objectives.join(',') },
      { key: 'page', value: String(page), omit: '1' },
      { key: 'pageSize', value: String(pageSize), omit: '25' },
    ],
    (next) => {
      if (next.from && next.to) setRange(rangeFromISO(next.from, next.to));
      else setRange(resolvePresetToRange('today'));
      setQuery(next.q || '');
      setDebounced(next.q || '');
      setStatus(next.status || 'all');
      setAccountId(next.account || 'all');
      setObjectives(next.objectives ? next.objectives.split(',').filter(Boolean) : []);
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
  }, [from, to, debounced, status, accountId, objectives, level]);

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
          adAccountId: accountId === 'all' ? undefined : accountId,
          objectives,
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
  }, [from, to, level, debounced, status, accountId, objectives, page, pageSize]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const kpis = summary
    ? [
        { label: 'Spend', value: money(summary.spend) },
        { label: 'Impressions', value: summary.impressions.toLocaleString() },
        { label: 'Clicks', value: summary.clicks.toLocaleString() },
        { label: 'CTR', value: pct(summary.ctr) },
        { label: 'CPC', value: money(summary.cpc) },
        { label: 'CPM', value: money(summary.cpm) },
        { label: 'Reach', value: summary.reach.toLocaleString() },
        { label: 'Meta purchases', value: summary.purchases.toLocaleString() },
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
          <DateRangePicker
            align="start"
            value={range}
            onChange={(next) => next?.from && setRange(next)}
            allowAllTime={false}
            placeholder="Today"
          />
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
          {(summary ? kpis : Array.from({ length: 8 }, (_, i) => ({ label: ' ', value: '—' }))).map(
            (kpi, index) => (
              <div key={`${kpi.label}-${index}`} className="rounded-md border bg-muted/30 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{kpi.label || '…'}</p>
                <p className="text-lg font-semibold tabular-nums">{loading && !summary ? '…' : kpi.value}</p>
              </div>
            ),
          )}
        </div>

        {level !== 'overview' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="w-40">
                <FormSelect value={status} onChange={setStatus} options={STATUS_OPTIONS} />
              </div>
              {(summary?.accounts.length ?? 0) > 1 ? (
                <div className="w-48">
                  <FormSelect
                    value={accountId}
                    onChange={setAccountId}
                    options={[
                      { value: 'all', label: 'All accounts' },
                      ...(summary?.accounts ?? []).map((account) => ({
                        value: account.id,
                        label: account.name,
                      })),
                    ]}
                  />
                </div>
              ) : null}
              <div className="w-52">
                <FormMultiSelect
                  value={objectives}
                  onChange={setObjectives}
                  options={metaObjectiveOptions(summary?.objectives ?? [])}
                  placeholder="All objectives"
                  searchPlaceholder="Search objectives…"
                  searchable
                  portal
                />
              </div>
            </div>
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
