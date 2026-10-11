'use client';

import * as React from 'react';
import { MapPinned, Search } from 'lucide-react';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { env } from '@/config/env';
import mapGeometry from '@/features/dashboard/data/bd-district-paths.json';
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
  const { range, setRange, isoRange } = useDashboardDate();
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
  }, [from, to]);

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
      <div className="flex flex-col gap-3 border-b border-border/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--brand-primary,#127A3B)_16%,transparent)] text-[color:var(--brand-primary,#127A3B)] dark:text-[color:var(--brand-sidebar-active-bg,#8CC63F)]">
            <MapPinned className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Sales by district</h2>
            <p className="text-xs text-muted-foreground">
              All 64 districts. Soft green is no sales. Stronger brand green is more.
            </p>
          </div>
        </div>
        <DateRangePicker value={range} onChange={setRange} align="end" />
      </div>

      <div className="grid gap-2 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4">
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

      {status === 'error' ? (
        <p className="px-4 pb-2 text-xs text-destructive">{error}</p>
      ) : null}
      {!env.useApi ? (
        <p className="px-4 pb-2 text-xs text-muted-foreground">
          Live sales show when the API is connected. The map is the real 64 districts.
        </p>
      ) : null}

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,380px)]">
        <div ref={frameRef} className="relative px-2 pb-3 sm:px-4">
          <svg
            viewBox={mapGeometry.viewBox}
            className="mx-auto h-auto w-full max-w-[520px]"
            role="img"
            aria-label="Bangladesh sales by district"
          >
            <style>
              {`
                .bd-district-shape {
                  --mix: calc(40% + var(--sale) * 60%);
                  fill: color-mix(in oklab, var(--brand-primary, #127A3B) var(--mix), var(--card));
                  stroke: color-mix(in oklab, var(--brand-primary, #127A3B) 72%, var(--card));
                  stroke-width: 0.9;
                }
                .dark .bd-district-shape {
                  --mix: calc(62% + var(--sale) * 38%);
                  fill: color-mix(in oklab, var(--brand-sidebar-active-bg, #8CC63F) var(--mix), var(--card));
                  stroke: color-mix(in oklab, var(--brand-sidebar-active-bg, #8CC63F) 78%, var(--brand-primary, #127A3B));
                }
                .bd-district-shape.is-selected,
                .bd-district-shape:hover {
                  stroke: var(--brand-accent, #FFD700);
                  stroke-width: 1.8;
                }
                .bd-sales-legend {
                  background: linear-gradient(
                    90deg,
                    color-mix(in oklab, var(--brand-primary, #127A3B) 40%, var(--card)),
                    var(--brand-primary, #127A3B)
                  );
                }
                .dark .bd-sales-legend {
                  background: linear-gradient(
                    90deg,
                    color-mix(in oklab, var(--brand-sidebar-active-bg, #8CC63F) 62%, var(--card)),
                    var(--brand-sidebar-active-bg, #8CC63F)
                  );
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
                  className={cn('bd-district-shape cursor-pointer', selected && 'is-selected')}
                  style={{ ['--sale' as string]: saleStrength(row?.amount ?? 0, maxAmount) }}
                  onMouseEnter={(event) => showTip(district.name, event)}
                  onMouseMove={(event) => showTip(district.name, event)}
                  onMouseLeave={() => setTip(null)}
                  onClick={() => setActive(district.name)}
                >
                  <title>{district.name}</title>
                </path>
              );
            })}
          </svg>
          {tip ? (
            <MapTip
              tip={tip}
              row={byName.get(tip.name)}
            />
          ) : null}
          <div className="mt-2 flex items-center justify-between gap-3 px-1 text-[10px] text-muted-foreground">
            <span>No sales</span>
            <span className="bd-sales-legend h-1.5 flex-1 rounded-full" />
            <span>Most sales</span>
          </div>
          <p className="px-1 pt-1 text-[10px] text-muted-foreground/80">
            Boundaries: geoBoundaries, simplified. District is read from the order address.
          </p>
        </div>

        <div className="flex max-h-[640px] flex-col border-t border-border/60 lg:border-t-0 lg:border-l">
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
                    ? `${Math.round((activeRow.amount / sales.totals.amount) * 100)}% of sales`
                    : '0% of sales'}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                {formatNumber(activeRow.orders)} orders · {formatCurrency(activeRow.amount)}
              </p>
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
              const share = sales.totals.amount
                ? Math.round((row.amount / sales.totals.amount) * 100)
                : 0;
              return (
                <li key={row.name}>
                  <button
                    type="button"
                    onClick={() => setActive(row.name)}
                    className={cn(
                      'relative mb-1 w-full overflow-hidden rounded-md text-left text-xs hover:bg-muted/50',
                      active === row.name &&
                        'ring-1 ring-[color:var(--brand-accent,#FFD700)]',
                    )}
                  >
                    <span
                      className="absolute inset-y-0 left-0 bg-[color:color-mix(in_oklab,var(--brand-primary,#127A3B)_22%,transparent)] dark:bg-[color:color-mix(in_oklab,var(--brand-sidebar-active-bg,#8CC63F)_28%,transparent)]"
                      style={{ width: `${width}%` }}
                    />
                    <span className="relative grid grid-cols-[1.25rem_minmax(0,1fr)_auto_3.25rem] items-center gap-2 px-2 py-1.5">
                      <span className="tabular-nums text-muted-foreground">{rank}</span>
                      <span className="truncate font-medium">{row.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatNumber(row.orders)} · {formatCurrency(row.amount, { compact: true })}
                      </span>
                      <span className="text-right tabular-nums">{row.amount > 0 ? `${share}%` : '—'}</span>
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
          {status === 'loading' ? (
            <p className="px-3 pb-3 text-[11px] text-muted-foreground">Updating sales…</p>
          ) : null}
        </div>
      </div>
    </Card>
  );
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
        'flex min-h-[104px] flex-col justify-between gap-2 rounded-lg border px-3 py-2.5',
        tone === 'accent'
          ? 'border-[color:color-mix(in_oklab,var(--brand-accent,#FFD700)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--brand-accent,#FFD700)_14%,transparent)]'
          : 'border-border/70 bg-background/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold tabular-nums tracking-tight">{value}</p>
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
        className="text-[color:var(--brand-primary,#127A3B)] dark:text-[color:var(--brand-sidebar-active-bg,#8CC63F)]"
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
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--brand-primary,#127A3B)_12%,var(--muted))]">
        <div
          className={cn(
            'h-full rounded-full',
            accent
              ? 'bg-[color:var(--brand-accent,#FFD700)]'
              : 'bg-[color:var(--brand-primary,#127A3B)] dark:bg-[color:var(--brand-sidebar-active-bg,#8CC63F)]',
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
        {formatNumber(row?.orders ?? 0)} orders
      </p>
      <p>{formatCurrency(row?.amount ?? 0)}</p>
    </div>
  );
}
