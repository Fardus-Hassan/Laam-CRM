'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { MapPinned, Search } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DashboardWidgetFilters } from '@/features/dashboard/components/dashboard-widget-filters';
import { env } from '@/config/env';
import mapGeometry from '@/features/dashboard/data/bd-district-paths.json';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type DistrictRow = { name: string; orders: number; amount: number };

type DistrictSales = {
  totals: { orders: number; amount: number };
  unassigned: { orders: number; amount: number };
  districts: DistrictRow[];
};

const EMPTY: DistrictSales = {
  totals: { orders: 0, amount: 0 },
  unassigned: { orders: 0, amount: 0 },
  districts: mapGeometry.districts.map((district) => ({
    name: district.name,
    orders: 0,
    amount: 0,
  })),
};

function saleStrength(amount: number, max: number) {
  if (amount <= 0 || max <= 0) return 0;
  return Math.sqrt(amount / max);
}

export function DistrictSalesMap() {
  const router = useRouter();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [sales, setSales] = React.useState<DistrictSales>(EMPTY);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'error'>(
    env.useApi ? 'loading' : 'idle',
  );
  const [error, setError] = React.useState<string | null>(null);
  const [active, setActive] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [showEmpty, setShowEmpty] = React.useState(false);
  const [tip, setTip] = React.useState<{
    name: string;
    x: number;
    y: number;
  } | null>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);

  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  function openDistrict(name: string) {
    if (!from || !to) return;
    router.push(
      ordersListHref({ param: 'district', value: name, from, to, storeIds }),
    );
  }

  React.useEffect(() => {
    if (!env.useApi || !from || !to) {
      setSales(EMPTY);
      setStatus('idle');
      return;
    }
    const controller = new AbortController();
    setStatus('loading');
    setError(null);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<DistrictSales>(
      `${crmEndpoints.dashboard}/district-sales?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        setSales(payload);
        setStatus('idle');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Could not load district sales');
      });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const byName = React.useMemo(() => {
    const map = new Map<string, DistrictRow>();
    for (const row of sales.districts) map.set(row.name, row);
    return map;
  }, [sales.districts]);

  const maxAmount = React.useMemo(
    () => sales.districts.reduce((max, row) => Math.max(max, row.amount), 0),
    [sales.districts],
  );

  const ranked = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...sales.districts]
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .sort((a, b) => b.amount - a.amount || b.orders - a.orders || a.name.localeCompare(b.name));
  }, [query, sales.districts]);

  const activeRow = active ? byName.get(active) : undefined;
  const selling = sales.districts.filter((row) => row.orders > 0).length;
  const matchedOrders = Math.max(0, sales.totals.orders - sales.unassigned.orders);
  const matchedShare = sales.totals.orders
    ? Math.round((matchedOrders / sales.totals.orders) * 100)
    : 0;
  const listRows = query.trim() || showEmpty ? ranked : ranked.filter((row) => row.orders > 0);
  const hiddenEmpty = sales.districts.length - selling;

  function showTip(name: string, event: React.MouseEvent) {
    const box = frameRef.current?.getBoundingClientRect();
    if (!box) return;
    setActive(name);
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    setTip({
      name,
      x: x > box.width - 190 ? x - 188 : x + 12,
      y: y > box.height - 88 ? y - 76 : y + 12,
    });
  }

  return (
    <Card className="gap-0 overflow-hidden border-border/70 bg-card/80 py-0 shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-3 py-2 sm:px-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold">District map</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Orders by Bangladesh district
          </p>
        </div>
        <DashboardWidgetFilters />
      </div>
      {status === 'error' ? (
        <p className="px-4 py-2 text-xs text-destructive">{error}</p>
      ) : null}
      {!env.useApi ? (
        <p className="px-4 py-2 text-xs text-muted-foreground">
          Live sales show when the API is connected. The map is the real 64 districts.
        </p>
      ) : null}

      <div className="grid items-stretch lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,420px)]">
        <div ref={frameRef} className="relative flex flex-col justify-center px-3 py-3 sm:px-5">
          <svg
            viewBox={mapGeometry.viewBox}
            className="mx-auto h-[min(78vh,820px)] w-auto max-w-full"
            role="img"
            aria-label="Bangladesh sales by district"
          >
            <style>
              {`
                .bd-district-shape.is-empty {
                  fill: color-mix(in oklab, var(--brand-primary) 10%, var(--brand-surface-light));
                  stroke: color-mix(in oklab, var(--brand-primary-dark) 42%, var(--brand-surface-light));
                  stroke-width: 0.6;
                }
                .dark .bd-district-shape.is-empty {
                  fill: color-mix(in oklab, var(--brand-sidebar-fg) 14%, var(--brand-surface-dark));
                  stroke: color-mix(in oklab, var(--brand-sidebar-fg) 38%, var(--brand-surface-dark));
                  stroke-width: 0.7;
                }
                .bd-district-shape.has-sales {
                  --mix: calc(42% + var(--sale) * 58%);
                  fill: color-mix(in oklab, var(--brand-sidebar-active-bg) var(--mix), var(--brand-primary));
                  stroke: color-mix(in oklab, var(--brand-primary-dark) 72%, var(--brand-surface-light));
                  stroke-width: 0.75;
                }
                .dark .bd-district-shape.has-sales {
                  fill: color-mix(in oklab, var(--brand-sidebar-active-bg) var(--mix), var(--brand-primary-dark));
                  stroke: color-mix(in oklab, var(--brand-primary-dark) 82%, var(--brand-surface-dark));
                  stroke-width: 0.75;
                }
                .bd-district-shape.is-loading {
                  fill: color-mix(in oklab, var(--brand-primary) 14%, var(--brand-surface-light));
                  stroke: color-mix(in oklab, var(--brand-primary) 30%, var(--brand-surface-light));
                  animation: bd-district-pulse 1.3s ease-in-out infinite;
                }
                .dark .bd-district-shape.is-loading {
                  fill: color-mix(in oklab, var(--brand-primary) 14%, var(--brand-surface-dark));
                  stroke: color-mix(in oklab, var(--brand-primary) 30%, var(--brand-surface-dark));
                }
                .bd-district-shape.is-selected,
                .bd-district-shape:hover {
                  stroke: var(--brand-primary);
                  stroke-width: 1.7;
                }
                .dark .bd-district-shape.is-selected,
                .dark .bd-district-shape:hover {
                  stroke: var(--brand-sidebar-fg);
                  stroke-width: 1.7;
                }
                @keyframes bd-district-pulse {
                  50% { fill: color-mix(in oklab, var(--brand-primary) 36%, var(--brand-surface-light)); }
                }
              `}
            </style>
            {mapGeometry.districts.map((district) => {
              const row = byName.get(district.name);
              const selected = active === district.name;
              return (
                <path
                  key={district.name}
                  d={district.d}
                  className={cn(
                    'bd-district-shape cursor-pointer',
                    status === 'loading' && 'is-loading',
                    status !== 'loading' && (row?.orders ?? 0) > 0 && 'has-sales',
                    status !== 'loading' && (row?.orders ?? 0) <= 0 && 'is-empty',
                    selected && 'is-selected',
                  )}
                  style={{ ['--sale' as string]: saleStrength(row?.amount ?? 0, maxAmount) }}
                  onMouseEnter={(event) => showTip(district.name, event)}
                  onMouseMove={(event) => showTip(district.name, event)}
                  onMouseLeave={() => setTip(null)}
                  onClick={() => {
                    setActive(district.name);
                    if ((row?.orders ?? 0) > 0) openDistrict(district.name);
                  }}
                />
              );
            })}
          </svg>
          {tip ? (
            <MapTip
              tip={tip}
              row={byName.get(tip.name)}
            />
          ) : null}
          {status === 'loading' ? <MapLoader /> : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm border border-[color:color-mix(in_oklab,var(--brand-primary-dark)_42%,var(--brand-surface-light))] bg-[color:color-mix(in_oklab,var(--brand-primary)_10%,var(--brand-surface-light))] dark:border-[color:color-mix(in_oklab,var(--brand-sidebar-fg)_38%,var(--brand-surface-dark))] dark:bg-[color:color-mix(in_oklab,var(--brand-sidebar-fg)_14%,var(--brand-surface-dark))]" />
              No orders
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[color:var(--brand-primary)]" />
              Has orders
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-10 rounded-full bg-[color:var(--brand-sidebar-active-bg)]" />
              More sales
            </span>
          </div>
          <p className="px-1 pt-1 text-[10px] text-muted-foreground/80">
            Boundaries: geoBoundaries, simplified. District is read from the order address.
          </p>
        </div>

        <div className="flex max-h-[70vh] flex-col border-t border-border/60 lg:max-h-[min(860px,calc(100vh-7rem))] lg:overflow-y-auto lg:border-t-0 lg:border-l">
          <div className="grid grid-cols-2 gap-2 p-3">
            <StatTile label="Orders" value={formatNumber(sales.totals.orders)} hint="In this date range">
              <ShareBar
                label="Matched to a district"
                percent={matchedShare}
                tone={sales.unassigned.orders > 0 ? 'accent' : 'primary'}
              />
            </StatTile>
            <StatTile label="Sales" value={formatCurrency(sales.totals.amount)} hint="Order amount">
              <ShareBar label="Top district share" percent={topShare(ranked, sales.totals.amount)} />
            </StatTile>
            <StatTile
              label="Districts with orders"
              value={`${selling} / 64`}
              hint={`${Math.round((selling / 64) * 100)}% of Bangladesh`}
              side={<Ring value={selling} max={64} />}
            />
            <StatTile
              label="No district found"
              value={formatNumber(sales.unassigned.orders)}
              hint={
                sales.unassigned.orders > 0
                  ? formatCurrency(sales.unassigned.amount)
                  : 'Every order matched a district'
              }
              tone={sales.unassigned.orders > 0 ? 'accent' : 'default'}
            >
              <ShareBar
                label={sales.unassigned.orders > 0 ? 'Share of orders' : 'Matched'}
                percent={sales.totals.orders ? Math.round((sales.unassigned.orders / sales.totals.orders) * 100) : 0}
                tone="accent"
                invertEmpty
              />
            </StatTile>
          </div>
          <div className="border-b border-border/60 px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Orders with no district
              </p>
              <p className="text-sm font-semibold tabular-nums">
                {formatNumber(sales.unassigned.orders)}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  · {formatCurrency(sales.unassigned.amount)}
                </span>
              </p>
            </div>
            <ShareBar
              label={
                sales.unassigned.orders > 0
                  ? 'These orders are in the range, but the address did not match'
                  : 'Nothing missing in this date range'
              }
              percent={
                sales.totals.orders
                  ? Math.round((sales.unassigned.orders / sales.totals.orders) * 100)
                  : 0
              }
              tone="accent"
              invertEmpty
            />
          </div>
          {activeRow ? (
            <div className="border-b border-border/60 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">{activeRow.name}</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {sales.totals.amount
                    ? `${shareOf(activeRow.amount, sales.totals.amount)} of sales`
                    : '0% of sales'}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {formatNumber(activeRow.orders)} orders · {formatCurrency(activeRow.amount)}
              </p>
              {activeRow.orders > 0 ? (
                <button
                  type="button"
                  className="mt-1 text-[11px] text-[color:var(--brand-primary)] hover:underline"
                  onClick={() => openDistrict(activeRow.name)}
                >
                  Open in order list
                </button>
              ) : null}
              <ShareBar percent={sales.totals.amount ? (activeRow.amount / sales.totals.amount) * 100 : 0} />
            </div>
          ) : null}
          <div className="relative px-3 py-2">
            <Search className="pointer-events-none absolute top-1/2 left-5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a district"
              className="h-8 pl-8 text-xs"
            />
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {listRows.map((row) => {
              const rank = ranked.findIndex((item) => item.name === row.name) + 1;
              const width = maxAmount > 0 ? Math.max(row.amount > 0 ? 6 : 0, (row.amount / maxAmount) * 100) : 0;
              const share = shareOf(row.amount, sales.totals.amount);
              return (
                <li key={row.name}>
                  <button
                    type="button"
                    onClick={() => {
                      setActive(row.name);
                      if (row.orders > 0) openDistrict(row.name);
                    }}
                    className={cn(
                      'relative mb-1 w-full overflow-hidden rounded-md text-left text-xs hover:bg-muted/50',
                      active === row.name &&
                        'ring-1 ring-[color:var(--brand-accent)]',
                    )}
                  >
                    <span
                      className="absolute inset-y-0 left-0 bg-[color:color-mix(in_oklab,var(--brand-primary)_22%,transparent)] dark:bg-[color:color-mix(in_oklab,var(--brand-sidebar-active-bg)_28%,transparent)]"
                      style={{ width: `${width}%` }}
                    />
                    <span className="relative grid grid-cols-[1.25rem_minmax(0,1fr)_auto_4.75rem] items-center gap-2 px-2 py-1.5">
                      <span className="tabular-nums text-muted-foreground">{rank}</span>
                      <span className="truncate font-medium">{row.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatNumber(row.orders)} · {formatCurrency(row.amount, { compact: true })}
                      </span>
                      <span className="text-right tabular-nums">{row.amount > 0 ? share : '—'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {listRows.length === 0 ? (
              <li className="px-2 py-6 text-center text-xs text-muted-foreground">
                No district matches that name.
              </li>
            ) : null}
          </ul>
          {!query.trim() && hiddenEmpty > 0 ? (
            <button
              type="button"
              onClick={() => setShowEmpty((open) => !open)}
              className="border-t border-border/60 px-3 py-2 text-left text-[11px] text-muted-foreground hover:text-foreground"
            >
              {showEmpty
                ? 'Hide districts with no orders'
                : `Show ${hiddenEmpty} districts with no orders`}
            </button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function shareOf(amount: number, total: number) {
  if (!total || amount <= 0) return '0.000%';
  return `${((amount / total) * 100).toFixed(3)}%`;
}

function topShare(rows: DistrictRow[], total: number) {
  if (!total) return 0;
  return Math.round(((rows[0]?.amount ?? 0) / total) * 100);
}

function StatTile({
  label,
  value,
  hint,
  tone = 'default',
  side,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'accent';
  side?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-2 rounded-lg border px-2.5 py-2',
        tone === 'accent'
          ? 'border-[color:color-mix(in_oklab,var(--brand-accent)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--brand-accent)_14%,transparent)]'
          : 'border-border/70 bg-background/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">{label}</p>
          <p className="text-base font-semibold tabular-nums tracking-tight">{value}</p>
          {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
        {side}
      </div>
      {children}
    </div>
  );
}

function Ring({ value, max }: { value: number; max: number }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const filled = max > 0 ? (value / max) * circumference : 0;
  return (
    <svg viewBox="0 0 40 40" className="size-10 shrink-0" aria-hidden>
      <circle cx="20" cy="20" r={radius} fill="none" stroke="var(--border)" strokeWidth="4" />
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference - filled}`}
        transform="rotate(-90 20 20)"
        className="text-[color:var(--brand-primary)] dark:text-[color:var(--brand-sidebar-active-bg)]"
      />
    </svg>
  );
}

function ShareBar({
  label,
  percent,
  tone = 'primary',
  invertEmpty = false,
}: {
  label?: string;
  percent: number;
  tone?: 'primary' | 'accent';
  invertEmpty?: boolean;
}) {
  const shown = invertEmpty && percent <= 0 ? 100 : Math.max(0, Math.min(100, percent));
  const accent = tone === 'accent' && !(invertEmpty && percent <= 0);
  return (
    <div className="mt-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--brand-primary)_12%,var(--muted))]">
        <div
          className={cn(
            'h-full rounded-full',
            accent
              ? 'bg-[color:var(--brand-accent)]'
              : 'bg-[color:var(--brand-primary)] dark:bg-[color:var(--brand-sidebar-active-bg)]',
          )}
          style={{ width: `${shown}%` }}
        />
      </div>
      {label ? (
        <p className="mt-1 text-[10px] text-muted-foreground">
          {invertEmpty && percent <= 0 ? label : `${label} · ${Math.round(percent)}%`}
        </p>
      ) : null}
    </div>
  );
}

function MapLoader() {
  return (
    <div className="absolute inset-3 z-20 flex items-center justify-center rounded-xl bg-card/70 backdrop-blur-[2px] sm:inset-5">
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-md">
        <span className="relative flex size-10 items-center justify-center">
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-[color:color-mix(in_oklab,var(--brand-primary)_22%,transparent)] border-t-[color:var(--brand-primary)]" />
          <MapPinned className="size-4 text-[color:var(--brand-primary)] dark:text-[color:var(--brand-sidebar-active-bg)]" />
        </span>
        <div>
          <p className="text-sm font-semibold">Loading district sales</p>
          <p className="text-[11px] text-muted-foreground">Reading orders for this date</p>
        </div>
      </div>
    </div>
  );
}

function MapTip({
  tip,
  row,
}: {
  tip: { name: string; x: number; y: number };
  row?: DistrictRow;
}) {
  return (
    <div
      className="pointer-events-none absolute z-10 w-44 rounded-lg border border-border bg-popover px-2.5 py-2 text-xs shadow-lg"
      style={{ left: tip.x + 12, top: tip.y + 12 }}
    >
      <p className="font-semibold">{tip.name}</p>
      <p className="text-muted-foreground">
        {(row?.orders ?? 0) > 0
          ? `${formatNumber(row?.orders ?? 0)} orders`
          : 'No orders in this range'}
      </p>
      <p>{formatCurrency(row?.amount ?? 0)}</p>
    </div>
  );
}
