'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  TikTokAccountCurrency,
  TikTokAdsDashboard,
  TikTokAdsLevel,
  TikTokAdsListTotals,
  TikTokAdsRealSales,
  TikTokAdsRow,
} from '@laam/types';

import { CrmDataTable, useClientPagedRows, type CrmSortState } from '@/components/data-table';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { MetaAmountFilter, MetaPeriodBar, presetRange, previousRange, readMetaPeriod, restoreMetaPeriod, type MetaCompareMode, type MetaPeriodPreset } from '@/features/meta-ads/components/meta-ads-period';
import { MetaUsdRateField, metaMoney, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { MetaAdsSummaryStrip } from '@/features/meta-ads/components/meta-ads-table-summary';
import type { CrmSummaryItem } from '@/features/crm/components/crm-summary-strip';
import { tiktokAdsApi } from '@/features/tiktok-ads/api/tiktok-ads-api';
import {
  buildTikTokDashboardColumns,
  buildTikTokListColumns,
  buildTikTokRealSalesColumns,
} from '@/features/tiktok-ads/components/tiktok-ads-columns';
import { TikTokAdsSyncButton } from '@/features/tiktok-ads/components/tiktok-ads-sync-button';
import { tiktokObjectiveOptions } from '@/features/tiktok-ads/lib/tiktok-ads-labels';
import { ORDER_CARD_CLASS, ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatUsd } from '@/lib/format';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

const TABS = [
  { id: 'overview', label: 'Overview', href: '/dashboard/ads/tiktok' },
  { id: 'real-sales', label: 'Real sales', href: '/dashboard/ads/tiktok/real-sales' },
  { id: 'campaign', label: 'Campaigns', href: '/dashboard/ads/tiktok/campaigns' },
  { id: 'adgroup', label: 'Ad groups', href: '/dashboard/ads/tiktok/ad-groups' },
  { id: 'ad', label: 'Ads', href: '/dashboard/ads/tiktok/ads' },
] as const;

type View = (typeof TABS)[number]['id'];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
];

export function TikTokAdsView({ view }: { view: View }) {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate } = useMetaFx();
  const initial = readMetaPeriod(searchParams);
  const [preset, setPreset] = React.useState<MetaPeriodPreset>(initial.preset);
  const [compareMode, setCompareMode] = React.useState<MetaCompareMode>(initial.compareMode);
  const [from, setFrom] = React.useState(initial.from);
  const [to, setTo] = React.useState(initial.to);
  const [compare, setCompare] = React.useState(initial.compare);
  const [accounts, setAccounts] = React.useState<string[]>(
    queryParam(searchParams, 'accounts').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [objectives, setObjectives] = React.useState<string[]>(
    queryParam(searchParams, 'objectives').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [districts, setDistricts] = React.useState<string[]>(
    queryParam(searchParams, 'districts').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [status, setStatus] = React.useState(queryParam(searchParams, 'status', 'all'));
  const [cprOp, setCprOp] = React.useState<'gte' | 'eq' | 'lte'>(
    (queryParam(searchParams, 'cprOp', 'gte') as 'gte' | 'eq' | 'lte') || 'gte',
  );
  const [cpr, setCpr] = React.useState(queryParam(searchParams, 'cpr'));
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debounced, setDebounced] = React.useState(query);
  const [sort, setSort] = React.useState<CrmSortState>({ id: 'spend', desc: true });
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [dashboard, setDashboard] = React.useState<TikTokAdsDashboard | null>(null);
  const [realSales, setRealSales] = React.useState<TikTokAdsRealSales | null>(null);
  const [rows, setRows] = React.useState<TikTokAdsRow[]>([]);
  const [totals, setTotals] = React.useState<TikTokAdsListTotals | null>(null);
  const [total, setTotal] = React.useState(0);
  const [currency, setCurrency] = React.useState<TikTokAccountCurrency>('USD');
  const [sample, setSample] = React.useState(false);
  const [connected, setConnected] = React.useState(false);
  const [lastSyncAt, setLastSyncAt] = React.useState<string | null>(null);
  const [accountOptions, setAccountOptions] = React.useState<Array<{ id: string; name: string }>>([]);
  const [objectiveOptions, setObjectiveOptions] = React.useState<string[]>([]);
  const [districtOptions, setDistrictOptions] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const defaultWindow = presetRange('today');
  usePersistQuery(
    [
      { key: 'preset', value: preset, omit: 'today' },
      { key: 'from', value: from, omit: defaultWindow.from },
      { key: 'to', value: to, omit: defaultWindow.to },
      { key: 'comparePreset', value: compareMode, omit: 'previous' },
      { key: 'compareFrom', value: compareMode === 'custom' ? compare.from : '' },
      { key: 'compareTo', value: compareMode === 'custom' ? compare.to : '' },
      { key: 'accounts', value: accounts.join(',') },
      { key: 'objectives', value: objectives.join(',') },
      { key: 'districts', value: view === 'real-sales' ? districts.join(',') : '' },
      { key: 'status', value: status, omit: 'all' },
      { key: 'cprOp', value: cprOp, omit: 'gte' },
      { key: 'cpr', value: cpr },
      { key: 'q', value: view === 'overview' || view === 'real-sales' ? '' : debounced },
    ],
    (next) => {
      const restored = restoreMetaPeriod(next);
      setPreset(restored.preset);
      setCompareMode(restored.compareMode);
      setFrom(restored.from);
      setTo(restored.to);
      setCompare(restored.compare);
      setAccounts(next.accounts ? next.accounts.split(',').filter(Boolean) : []);
      setObjectives(next.objectives ? next.objectives.split(',').filter(Boolean) : []);
      setDistricts(next.districts ? next.districts.split(',').filter(Boolean) : []);
      setStatus(next.status || 'all');
      setCprOp((next.cprOp || 'gte') as 'gte' | 'eq' | 'lte');
      setCpr(next.cpr || '');
      setQuery(next.q || '');
      setDebounced(next.q || '');
    },
  );

  const cprUsd = React.useMemo(() => {
    if (!cpr.trim()) return undefined;
    const amount = Number(cpr);
    if (Number.isNaN(amount)) return undefined;
    if (currency === 'USD' && displayRate && displayRate > 0) return amount / displayRate;
    return amount;
  }, [cpr, currency, displayRate]);

  const load = React.useCallback(async () => {
    if (!from || !to) return;
    setLoading(true);
    setError(null);
    try {
      if (view === 'overview') {
        const data = await tiktokAdsApi.dashboard({
          from,
          to,
          compareFrom: compare.from,
          compareTo: compare.to,
          advertiserIds: accounts,
          status: status === 'all' ? undefined : status,
          objectives,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cprUsd,
        });
        setDashboard(data);
        setCurrency(data.currency);
        setSample(data.sample);
        setConnected(data.connected);
        setLastSyncAt(data.lastSyncAt);
        setAccountOptions(data.accounts);
        setObjectiveOptions(data.objectives);
      } else if (view === 'real-sales') {
        const data = await tiktokAdsApi.realSales({
          from,
          to,
          compareFrom: compare.from,
          compareTo: compare.to,
          advertiserIds: accounts,
          districts,
          status: status === 'all' ? undefined : status,
          objectives,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cprUsd,
        });
        setRealSales(data);
        setCurrency(data.currency);
        setSample(data.sample);
        setConnected(data.connected);
        setLastSyncAt(data.lastSyncAt);
        setAccountOptions(data.accounts);
        setObjectiveOptions(data.objectives);
        setDistrictOptions(data.districts);
      } else {
        const data = await tiktokAdsApi.rows({
          level: view,
          from,
          to,
          compareFrom: compare.from,
          compareTo: compare.to,
          q: debounced || undefined,
          status: status === 'all' ? undefined : status,
          advertiserIds: accounts,
          objectives,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cprUsd,
          page,
          pageSize,
          sort: sort.id,
          order: sort.desc ? 'desc' : 'asc',
        });
        setRows(data.items);
        setTotals(data.totals);
        setTotal(data.total);
        setCurrency(data.currency);
        setSample(data.sample);
        setConnected(data.connected);
        setLastSyncAt(data.lastSyncAt);
        setAccountOptions(data.accounts);
        setObjectiveOptions(data.objectives);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load TikTok ads');
    } finally {
      setLoading(false);
    }
  }, [view, from, to, compare.from, compare.to, accounts, objectives, districts, status, cpr, cprOp, cprUsd, debounced, page, pageSize, sort]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function applyDate(next: MetaPeriodPreset) {
    setPreset(next);
    if (next === 'custom') return;
    const range = presetRange(next);
    setFrom(range.from);
    setTo(range.to);
    if (compareMode === 'previous') setCompare(previousRange(range.from, range.to));
  }

  function applyDateCustom(nextFrom: string, nextTo: string) {
    setFrom(nextFrom);
    setTo(nextTo);
    if (compareMode === 'previous') setCompare(previousRange(nextFrom, nextTo));
  }

  const dashboardRows = React.useMemo(() => {
    const items = [...(dashboard?.items ?? [])];
    items.sort((a, b) => compareValue(a, b, sort));
    return items;
  }, [dashboard?.items, sort]);
  const dashboardPage = useClientPagedRows(dashboardRows, {
    initialPageSize: 25,
    resetKey: `${from}|${to}|${accounts.join()}|${objectives.join()}|${status}|${cpr}`,
  });
  const salesRows = React.useMemo(() => {
    const items = [...(realSales?.items ?? [])];
    items.sort((a, b) => compareValue(a, b, sort));
    return items;
  }, [realSales?.items, sort]);
  const salesPage = useClientPagedRows(salesRows, {
    initialPageSize: 25,
    resetKey: `${from}|${to}|${accounts.join()}|${districts.join()}|${objectives.join()}|${status}|${cpr}`,
  });

  const summary = view === 'overview'
    ? campaignSummary(dashboardRows, currency, displayRate)
    : view === 'real-sales'
      ? salesSummary(salesRows, currency, displayRate, rate)
      : listSummary(totals, currency, displayRate);

  return (
    <PageShell
      title="TikTok Ads"
      description="Spend and results from the TikTok ad accounts connected in Settings."
      breadcrumbs={[{ label: 'Growth' }, { label: 'TikTok Ads' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        <MetaAdsSummaryStrip items={summary} />
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => (
            <Button key={tab.href} type="button" size="sm" variant={tab.id === view ? 'default' : 'outline'} asChild>
              <Link href={tab.href}>{tab.label}</Link>
            </Button>
          ))}
          <div className="ml-auto flex items-center gap-3">
            {currency === 'USD' ? <MetaUsdRateField canEdit={canSync} /> : null}
            {canSync ? (
              <TikTokAdsSyncButton
                disabled={!connected}
                lastSyncAt={lastSyncAt}
                onSynced={load}
              />
            ) : null}
          </div>
        </div>
        {sample ? (
          <p className="text-xs text-muted-foreground">
            Sample shop is local demo data so you can see the pages. It is not a live TikTok account.
            Connect TikTok in Settings to sync real numbers.
          </p>
        ) : null}
        <Card className={ORDER_CARD_CLASS}>
          <CardContent className="space-y-3 p-3">
            <MetaPeriodBar
              preset={preset}
              from={from}
              to={to}
              compareMode={compareMode}
              compareFrom={compare.from}
              compareTo={compare.to}
              onDatePreset={applyDate}
              onDateCustom={applyDateCustom}
              onCompareMode={(next) => {
                setCompareMode(next);
                if (next === 'previous') setCompare(previousRange(from, to));
              }}
              onCompareCustom={(nextFrom, nextTo) => setCompare({ from: nextFrom, to: nextTo })}
            />
            <div className="grid gap-3 border-t pt-3 md:grid-cols-2 xl:grid-cols-4">
              <FormField label="Advertiser">
                <FormMultiSelect
                  value={accounts}
                  onChange={setAccounts}
                  options={accountOptions.map((account) => ({
                    value: account.id,
                    label: account.name,
                    description: account.id,
                  }))}
                  placeholder="All advertisers"
                  searchable
                  portal
                />
              </FormField>
              {view === 'real-sales' ? (
                <FormField label="District">
                  <FormMultiSelect
                    value={districts}
                    onChange={setDistricts}
                    options={districtOptions.map((district) => ({ value: district, label: district }))}
                    placeholder="All districts"
                    searchable
                    portal
                  />
                </FormField>
              ) : null}
              <FormField label="Objective">
                <FormMultiSelect
                  value={objectives}
                  onChange={setObjectives}
                  options={tiktokObjectiveOptions(objectiveOptions)}
                  placeholder="All objectives"
                  searchable
                  portal
                />
              </FormField>
              <FormField label="Status">
                <FormSelect value={status} onChange={setStatus} options={STATUS_OPTIONS} />
              </FormField>
              <MetaAmountFilter
                label={view === 'real-sales' ? 'Real CPR' : 'Cost / purchase'}
                op={cprOp}
                onOp={setCprOp}
                value={cpr}
                onValue={setCpr}
                placeholder="Any"
              />
            </div>
          </CardContent>
        </Card>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        {view === 'overview' ? (
          <CrmDataTable
            columns={buildTikTokDashboardColumns(currency)}
            data={loading ? [] : dashboardPage.pageRows}
            getRowId={(row) => row.campaignId}
            isLoading={loading}
            emptyMessage="No TikTok campaigns in this range."
            entityLabel="campaigns"
            density="compact"
            minTableWidth={1600}
            showToolbar={false}
            showPagination
            manualSorting
            sort={sort}
            onSortChange={(next) => setSort(next ?? { id: 'spend', desc: true })}
            page={dashboardPage.page}
            pageSize={dashboardPage.pageSize}
            total={dashboardPage.total}
            pageSizeOptions={dashboardPage.pageSizeOptions}
            onPageChange={dashboardPage.setPage}
            onPageSizeChange={dashboardPage.setPageSize}
          />
        ) : null}
        {view === 'real-sales' ? (
          <CrmDataTable
            columns={buildTikTokRealSalesColumns(currency)}
            data={loading ? [] : salesPage.pageRows}
            getRowId={(row) => row.campaignId}
            isLoading={loading}
            emptyMessage="No TikTok campaigns in this range."
            entityLabel="campaigns"
            density="compact"
            minTableWidth={1400}
            showToolbar={false}
            showPagination
            manualSorting
            sort={sort}
            onSortChange={(next) => setSort(next ?? { id: 'spend', desc: true })}
            page={salesPage.page}
            pageSize={salesPage.pageSize}
            total={salesPage.total}
            pageSizeOptions={salesPage.pageSizeOptions}
            onPageChange={salesPage.setPage}
            onPageSizeChange={salesPage.setPageSize}
          />
        ) : null}
        {view !== 'overview' && view !== 'real-sales' ? (
          <CrmDataTable
            columns={buildTikTokListColumns(view as TikTokAdsLevel, currency)}
            data={rows}
            getRowId={(row) => row.objectId}
            isLoading={loading}
            emptyMessage="No rows in this range."
            entityLabel={view === 'ad' ? 'ads' : view === 'adgroup' ? 'ad groups' : 'campaigns'}
            density="compact"
            minTableWidth={1500}
            search={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search name or id"
            showPagination
            manualPagination
            manualSorting
            sort={sort}
            onSortChange={(next) => {
              setSort(next ?? { id: 'spend', desc: true });
              setPage(1);
            }}
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        ) : null}
      </div>
    </PageShell>
  );
}

function money(amount: number, currency: TikTokAccountCurrency, displayRate: number | null): string {
  if (currency === 'BDT') return formatCurrency(amount);
  const shown = metaMoney(amount, displayRate);
  return shown.currency === 'bdt' ? formatCurrency(shown.value) : formatUsd(shown.value);
}

function ratio(part: number, whole: number): string {
  if (!whole) return '—';
  return (part / whole).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function campaignSummary(
  rows: TikTokAdsDashboard['items'],
  currency: TikTokAccountCurrency,
  displayRate: number | null,
): CrmSummaryItem[] {
  const spend = rows.reduce((sum, row) => sum + row.spend, 0);
  const purchases = rows.reduce((sum, row) => sum + row.purchases, 0);
  const purchaseValue = rows.reduce((sum, row) => sum + row.purchaseValue, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  return [
    { id: 'count', label: 'Campaigns', value: String(rows.length) },
    { id: 'purchases', label: 'Purchases', value: purchases.toLocaleString() },
    { id: 'spend', label: 'Spend', value: money(spend, currency, displayRate) },
    { id: 'value', label: 'Purchase value', value: money(purchaseValue, currency, displayRate) },
    { id: 'cpr', label: 'Cost / purchase', value: purchases ? money(spend / purchases, currency, displayRate) : '—' },
    { id: 'roas', label: 'ROAS', value: ratio(purchaseValue, spend) },
    { id: 'ctr', label: 'CTR', value: impressions ? `${((clicks / impressions) * 100).toFixed(2)}%` : '—' },
    { id: 'cpm', label: 'CPM', value: impressions ? money((spend / impressions) * 1000, currency, displayRate) : '—' },
  ];
}

function listSummary(
  totals: TikTokAdsListTotals | null,
  currency: TikTokAccountCurrency,
  displayRate: number | null,
): CrmSummaryItem[] {
  if (!totals) return [];
  return [
    { id: 'count', label: 'Rows', value: totals.count.toLocaleString() },
    { id: 'purchases', label: 'Purchases', value: totals.purchases.toLocaleString() },
    { id: 'spend', label: 'Spend', value: money(totals.spend, currency, displayRate) },
    { id: 'value', label: 'Purchase value', value: money(totals.purchaseValue, currency, displayRate) },
    {
      id: 'cpr',
      label: 'Cost / purchase',
      value: totals.purchases ? money(totals.spend / totals.purchases, currency, displayRate) : '—',
    },
    { id: 'roas', label: 'ROAS', value: ratio(totals.purchaseValue, totals.spend) },
    {
      id: 'ctr',
      label: 'CTR',
      value: totals.impressions ? `${((totals.clicks / totals.impressions) * 100).toFixed(2)}%` : '—',
    },
    {
      id: 'cpm',
      label: 'CPM',
      value: totals.impressions ? money((totals.spend / totals.impressions) * 1000, currency, displayRate) : '—',
    },
  ];
}

function salesSummary(
  rows: TikTokAdsRealSales['items'],
  currency: TikTokAccountCurrency,
  displayRate: number | null,
  savedRate: number | null,
): CrmSummaryItem[] {
  const orders = rows.reduce((sum, row) => sum + row.orders, 0);
  const tiktokOrders = rows.reduce((sum, row) => sum + row.tiktokOrders, 0);
  const submitted = rows.reduce((sum, row) => sum + row.courierSubmitted, 0);
  const amount = rows.reduce((sum, row) => sum + row.courierSubmittedAmount, 0);
  const spend = rows.reduce((sum, row) => sum + row.spend, 0);
  const roasBase = currency === 'USD' && savedRate && savedRate > 0 ? spend * savedRate : spend;
  return [
    { id: 'orders', label: 'CRM orders', value: orders.toLocaleString() },
    { id: 'tiktok', label: 'TikTok orders', value: tiktokOrders.toLocaleString() },
    { id: 'submitted', label: 'Courier submitted', value: submitted.toLocaleString() },
    { id: 'amount', label: 'Submitted amount', value: formatCurrency(amount) },
    { id: 'spend', label: 'Spend', value: money(spend, currency, displayRate) },
    { id: 'cpr', label: 'Real CPR', value: submitted ? money(spend / submitted, currency, displayRate) : '—' },
    { id: 'roas', label: 'ROAS', value: ratio(amount, roasBase) },
  ];
}

function compareValue(a: object, b: object, sort: CrmSortState): number {
  const left = (a as Record<string, unknown>)[sort.id];
  const right = (b as Record<string, unknown>)[sort.id];
  const result =
    typeof left === 'string' || typeof right === 'string'
      ? String(left ?? '').localeCompare(String(right ?? ''))
      : Number(left ?? 0) - Number(right ?? 0);
  return sort.desc ? -result : result;
}
