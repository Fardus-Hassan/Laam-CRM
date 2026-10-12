'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsDashboard } from '@laam/types';

import { CrmDataTable, useClientPagedRows, type CrmSortState } from '@/components/data-table';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { buildMetaAdsDashboardColumns } from '@/features/meta-ads/components/meta-ads-dashboard-columns';
import { MetaUsdRateField, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { META_AGE_OPTIONS, META_GENDER_OPTIONS, metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
import { dashboardSummary, MetaAdsSummaryStrip } from '@/features/meta-ads/components/meta-ads-table-summary';
import { MetaAdsSyncButton } from '@/features/meta-ads/components/meta-ads-sync-button';
import {
  MetaAmountFilter,
  MetaPeriodBar,
  presetRange,
  previousRange,
  readMetaPeriod,
  restoreMetaPeriod,
  type MetaCompareMode,
  type MetaPeriodPreset,
} from '@/features/meta-ads/components/meta-ads-period';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

const DASHBOARD_COLUMNS = buildMetaAdsDashboardColumns();

export function MetaAdsDashboard() {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate, currency } = useMetaFx();
  const canSetup = can('settings.manage');
  const initialPeriod = readMetaPeriod(searchParams);
  const [preset, setPreset] = React.useState<MetaPeriodPreset>(initialPeriod.preset);
  const [compareMode, setCompareMode] = React.useState<MetaCompareMode>(initialPeriod.compareMode);
  const [from, setFrom] = React.useState(initialPeriod.from);
  const [to, setTo] = React.useState(initialPeriod.to);
  const [compare, setCompare] = React.useState(initialPeriod.compare);
  const [accounts, setAccounts] = React.useState<string[]>(
    queryParam(searchParams, 'accounts')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
  );
  const [locations, setLocations] = React.useState<string[]>(
    queryParam(searchParams, 'locations')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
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
  const [status, setStatus] = React.useState(queryParam(searchParams, 'status', 'all'));
  const [cprOp, setCprOp] = React.useState<'gte' | 'eq' | 'lte'>(
    (queryParam(searchParams, 'cprOp', 'gte') as 'gte' | 'eq' | 'lte') || 'gte',
  );
  const [cpr, setCpr] = React.useState(queryParam(searchParams, 'cpr'));
  const [sort, setSort] = React.useState<CrmSortState>({ id: 'spend', desc: true });
  const [data, setData] = React.useState<MetaAdsDashboard | null>(null);
  const [loading, setLoading] = React.useState(true);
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
          locations: genders.length || ages.length ? [] : locations,
          genders,
          ages,
          objectives,
          status: status === 'all' ? undefined : status,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cpr.trim()
            ? Number(cpr) / (currency === 'bdt' && rate && rate > 0 ? rate : 1)
            : undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the Meta dashboard');
    } finally {
      setLoading(false);
    }
  }, [from, to, compare.from, compare.to, accounts, locations, genders, ages, objectives, status, cprOp, cpr, rate, currency]);

  React.useEffect(() => {
    void load();
  }, [load]);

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
      { key: 'locations', value: genders.length || ages.length ? '' : locations.join(',') },
      { key: 'genders', value: genders.join(',') },
      { key: 'ages', value: ages.join(',') },
      { key: 'objectives', value: objectives.join(',') },
      { key: 'status', value: status, omit: 'all' },
      { key: 'cprOp', value: cprOp, omit: 'gte' },
      { key: 'cpr', value: cpr },
    ],
    (next) => {
      const restored = restoreMetaPeriod(next);
      setPreset(restored.preset);
      setCompareMode(restored.compareMode);
      setFrom(restored.from);
      setTo(restored.to);
      setCompare(restored.compare);
      setAccounts(next.accounts ? next.accounts.split(',').filter(Boolean) : []);
      setLocations(next.locations ? next.locations.split(',').filter(Boolean) : []);
      setGenders(next.genders ? next.genders.split(',').filter(Boolean) : []);
      setAges(next.ages ? next.ages.split(',').filter(Boolean) : []);
      setObjectives(next.objectives ? next.objectives.split(',').filter(Boolean) : []);
      setStatus(next.status || 'all');
      setCprOp((next.cprOp || 'gte') as 'gte' | 'eq' | 'lte');
      setCpr(next.cpr || '');
    },
  );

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

  function applyCompareMode(next: MetaCompareMode) {
    setCompareMode(next);
    if (next === 'previous') setCompare(previousRange(from, to));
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
    resetKey: `${from}|${to}|${compare.from}|${compare.to}|${accounts.join()}|${locations.join()}|${genders.join()}|${ages.join()}|${objectives.join()}|${status}|${cpr}`,
  });

  return (
    <PageShell
      title="Meta Ads"
      description="Campaign results from Meta, compared with the period you pick."
      breadcrumbs={[{ label: 'Growth' }, { label: 'Meta Ads' }]}
    >
      <div className="space-y-3">
        <MetaAdsSummaryStrip items={dashboardSummary(rows, displayRate)} />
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
          <div className="ml-auto flex items-center gap-3">
            <MetaUsdRateField canEdit={canSync} />
            {canSync ? (
              <MetaAdsSyncButton
                disabled={!data?.connected}
                accounts={data?.accounts ?? []}
                lastSyncAt={data?.lastSyncAt}
                onSynced={load}
              />
            ) : null}
          </div>
        </div>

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
              onCompareMode={applyCompareMode}
              onCompareCustom={(nextFrom, nextTo) => setCompare({ from: nextFrom, to: nextTo })}
            />
            <div className="grid gap-3 border-t pt-3 md:grid-cols-2 xl:grid-cols-4">
            <FormField label="Ad account">
              <FormMultiSelect
                value={accounts}
                onChange={setAccounts}
                options={(data?.accounts ?? []).map((account) => ({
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
                options={(data?.locations ?? []).map((location) => ({
                  value: location,
                  label: location,
                }))}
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
                options={metaObjectiveOptions(data?.objectives ?? [])}
                placeholder="All objectives"
                searchPlaceholder="Search objectives…"
                searchable
                portal
              />
            </FormField>
            <FormField label="Status">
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
            </FormField>
            <MetaAmountFilter
              label="Cost / purchase"
              op={cprOp}
              onOp={setCprOp}
              value={cpr}
              onValue={setCpr}
              placeholder="Any"
            />
            </div>
          </CardContent>
        </Card>

        {genders.length || ages.length ? (
          <p className="text-xs text-muted-foreground">
            Gender and age come from Meta. Location is off so spend is not counted twice.
          </p>
        ) : null}
        {data && (!data.audienceReady || data.objectives.length === 0) ? (
          <p className="text-xs text-muted-foreground">
            Sync once to fill gender, age, and objective. Dates outside that sync stay out of these filters.
          </p>
        ) : null}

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
