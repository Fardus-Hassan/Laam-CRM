'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { MetaAdsDashboard } from '@laam/types';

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
import { buildMetaAdsDashboardColumns } from '@/features/meta-ads/components/meta-ads-dashboard-columns';
import { MetaUsdRateField, useMetaFx } from '@/features/meta-ads/components/meta-fx';
import { META_AGE_OPTIONS, META_GENDER_OPTIONS, metaObjectiveOptions } from '@/features/meta-ads/lib/meta-ads-labels';
import { dashboardSummary, MetaAdsSummaryStrip } from '@/features/meta-ads/components/meta-ads-table-summary';
import { MetaAdsSyncButton } from '@/features/meta-ads/components/meta-ads-sync-button';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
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

function previousRange(from: string, to: string): { from: string; to: string } {
  const start = new Date(`${from}T00:00:00`).getTime();
  const end = new Date(`${to}T00:00:00`).getTime();
  const days = Math.round((end - start) / 86_400_000) + 1;
  const compareTo = shift(from, -1);
  return { from: shift(compareTo, -(days - 1)), to: compareTo };
}

const DASHBOARD_COLUMNS = buildMetaAdsDashboardColumns();

export function MetaAdsDashboard() {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canSync = can('settings.manage') || can('campaigns.manage_budget');
  const { rate, displayRate, currency } = useMetaFx();
  const canSetup = can('settings.manage');
  const initial = presetRange(
    (['today', 'yesterday', '3', '7'].includes(searchParams.get('preset') ?? '')
      ? searchParams.get('preset')
      : 'today') as Exclude<Preset, 'custom'>,
  );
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
      { key: 'locations', value: genders.length || ages.length ? '' : locations.join(',') },
      { key: 'genders', value: genders.join(',') },
      { key: 'ages', value: ages.join(',') },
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
      setLocations(next.locations ? next.locations.split(',').filter(Boolean) : []);
      setGenders(next.genders ? next.genders.split(',').filter(Boolean) : []);
      setAges(next.ages ? next.ages.split(',').filter(Boolean) : []);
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
        <MetaAdsSummaryStrip items={dashboardSummary(rows, displayRate)} />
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
