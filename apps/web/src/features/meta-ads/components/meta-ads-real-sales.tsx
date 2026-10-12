'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsRealSales } from '@laam/types';

import { CrmDataTable, useClientPagedRows, type CrmSortState } from '@/components/data-table';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { buildMetaAdsRealSalesColumns } from '@/features/meta-ads/components/meta-ads-real-sales-columns';
import { MetaUsdRateField, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { MetaAdsSummaryStrip, realSalesSummary } from '@/features/meta-ads/components/meta-ads-table-summary';
import { metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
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

const REAL_SALES_COLUMNS = buildMetaAdsRealSalesColumns();

export function MetaAdsRealSalesPage() {
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate, currency } = useMetaFx();
  const searchParams = useSearchParams();
  const initialPeriod = readMetaPeriod(searchParams);
  const [preset, setPreset] = React.useState<MetaPeriodPreset>(initialPeriod.preset);
  const [compareMode, setCompareMode] = React.useState<MetaCompareMode>(initialPeriod.compareMode);
  const [from, setFrom] = React.useState(initialPeriod.from);
  const [to, setTo] = React.useState(initialPeriod.to);
  const [compare, setCompare] = React.useState(initialPeriod.compare);
  const [accounts, setAccounts] = React.useState<string[]>(
    queryParam(searchParams, 'accounts').split(',').map((part) => part.trim()).filter(Boolean),
  );
  const [districts, setDistricts] = React.useState<string[]>(
    queryParam(searchParams, 'districts').split(',').map((part) => part.trim()).filter(Boolean),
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
  const [data, setData] = React.useState<MetaAdsRealSales | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(
        await metaAdsApi.realSales({
          from,
          to,
          compareFrom: compare.from,
          compareTo: compare.to,
          adAccountIds: accounts,
          districts,
          objectives,
          status: status === 'all' ? undefined : status,
          cprOp: cpr.trim() ? cprOp : undefined,
          cpr: cpr.trim()
            ? Number(cpr) / (currency === 'bdt' && rate && rate > 0 ? rate : 1)
            : undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load real sales');
    } finally {
      setLoading(false);
    }
  }, [from, to, compare.from, compare.to, accounts, districts, objectives, status, cprOp, cpr, rate, currency]);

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
      { key: 'districts', value: districts.join(',') },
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
      setDistricts(next.districts ? next.districts.split(',').filter(Boolean) : []);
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
    const valueOf = (row: (typeof items)[number]) => {
      if (sort.id in row.statuses) return row.statuses[sort.id as keyof typeof row.statuses];
      const value = row[sort.id as keyof typeof row];
      return typeof value === 'number' || typeof value === 'string' ? value : '';
    };
    items.sort((a, b) => {
      const left = valueOf(a);
      const right = valueOf(b);
      const result =
        typeof left === 'string' || typeof right === 'string'
          ? String(left).localeCompare(String(right))
          : left - right;
      return sort.desc ? -result : result;
    });
    return items;
  }, [data?.items, sort]);

  const paged = useClientPagedRows(rows, {
    initialPageSize: 25,
    resetKey: `${from}|${to}|${compare.from}|${compare.to}|${accounts.join()}|${districts.join()}|${objectives.join()}|${status}|${cpr}`,
  });

  return (
    <PageShell
      title="Real sales"
      description="CRM orders matched to Meta campaigns. Courier submitted means a consignment was booked."
      breadcrumbs={[{ label: 'Growth' }, { label: 'Real sales' }]}
    >
      <div className="space-y-3">
        <MetaAdsSummaryStrip items={realSalesSummary(rows, displayRate, rate)} />
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/ads">Meta Ads</Link>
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
        <p className="text-xs text-muted-foreground">
          CRM orders match when the UTM campaign or UTM id is the Meta campaign id. Meta orders
          are the purchases Meta reported for that campaign. Spend and Meta orders stay the full
          campaign totals. A district filter changes the CRM counts only.
        </p>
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
            <FormField label="District">
              <FormMultiSelect
                value={districts}
                onChange={setDistricts}
                options={(data?.districts ?? []).map((district) => ({
                  value: district,
                  label: district,
                }))}
                placeholder="All districts"
                searchPlaceholder="Search districts…"
                searchable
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
              label="Real CPR"
              op={cprOp}
              onOp={setCprOp}
              value={cpr}
              onValue={setCpr}
              placeholder="Any"
            />
            </div>
          </CardContent>
        </Card>
        {data && data.objectives.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Sync once to fill campaign objective. Dates outside that sync stay out of this filter.
          </p>
        ) : null}
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        {data?.lastError ? <p className="text-xs text-destructive">{data.lastError}</p> : null}
        <CrmDataTable
          columns={REAL_SALES_COLUMNS}
          data={loading ? [] : paged.pageRows}
          getRowId={(row) => row.campaignId}
          isLoading={loading}
          emptyMessage="No campaigns or matching orders in this range."
          entityLabel="campaigns"
          density="compact"
          minTableWidth={2200}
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
