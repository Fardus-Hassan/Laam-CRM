'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsRealSales } from '@laam/types';

import { CrmDataTable, useClientPagedRows, type CrmSortState } from '@/components/data-table';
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
import { buildMetaAdsRealSalesColumns } from '@/features/meta-ads/components/meta-ads-real-sales-columns';
import { MetaUsdRateField, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { MetaAdsSummaryStrip, realSalesSummary } from '@/features/meta-ads/components/meta-ads-table-summary';
import { metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
import { MetaAdsSyncButton } from '@/features/meta-ads/components/meta-ads-sync-button';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';

type Preset = 'today' | 'yesterday' | '3' | '7' | 'custom';

const REAL_SALES_COLUMNS = buildMetaAdsRealSalesColumns();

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

export function MetaAdsRealSalesPage() {
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate, currency } = useMetaFx();
  const searchParams = useSearchParams();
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
  const defaultCompareWindow = presetRange('yesterday');
  usePersistQuery(
    [
      { key: 'preset', value: preset, omit: 'today' },
      { key: 'from', value: from, omit: defaultWindow.from },
      { key: 'to', value: to, omit: defaultWindow.to },
      { key: 'comparePreset', value: comparePreset, omit: 'yesterday' },
      { key: 'compareFrom', value: compare.from, omit: defaultCompareWindow.from },
      { key: 'compareTo', value: compare.to, omit: defaultCompareWindow.to },
      { key: 'accounts', value: accounts.join(',') },
      { key: 'districts', value: districts.join(',') },
      { key: 'objectives', value: objectives.join(',') },
      { key: 'status', value: status, omit: 'all' },
      { key: 'cprOp', value: cprOp, omit: 'gte' },
      { key: 'cpr', value: cpr },
    ],
    (next) => {
      setPreset((next.preset || 'today') as Preset);
      setComparePreset((next.comparePreset || 'yesterday') as Preset);
      const today = presetRange('today');
      const yesterday = presetRange('yesterday');
      setFrom(next.from || today.from);
      setTo(next.to || today.to);
      setCompare({
        from: next.compareFrom || yesterday.from,
        to: next.compareTo || yesterday.to,
      });
      setAccounts(next.accounts ? next.accounts.split(',').filter(Boolean) : []);
      setDistricts(next.districts ? next.districts.split(',').filter(Boolean) : []);
      setObjectives(next.objectives ? next.objectives.split(',').filter(Boolean) : []);
      setStatus(next.status || 'all');
      setCprOp((next.cprOp || 'gte') as 'gte' | 'eq' | 'lte');
      setCpr(next.cpr || '');
    },
  );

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
            <FormSelect
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All campaign statuses' },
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
                placeholder="Real CPR"
                value={cpr}
                onChange={(event) => setCpr(event.target.value)}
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
