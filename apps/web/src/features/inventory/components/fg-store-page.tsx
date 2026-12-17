'use client';

import * as React from 'react';
import type { StoreLedgerLine } from '@laam/types';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';

import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
} from '@/features/orders/components/create-order/section-layout';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

type FgProductGroup = {
  productId: string;
  productName: string;
  productSku: string;
  imageUrl?: string;
  opening: number;
  productionIn: number;
  courierOut: number;
  returnIn: number;
  closing: number;
  /** Qty-weighted unit cost across packs when available. */
  unitCost?: number;
  valueAtCost?: number;
  variants: StoreLedgerLine[];
};

function lineUnitCost(line: StoreLedgerLine): number | undefined {
  return line.lastUnitCost ?? line.purchaseUnitCost;
}

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function groupByProduct(lines: StoreLedgerLine[]): FgProductGroup[] {
  const map = new Map<string, FgProductGroup>();
  for (const line of lines) {
    const prev = map.get(line.productId);
    if (!prev) {
      const unitCost = lineUnitCost(line);
      map.set(line.productId, {
        productId: line.productId,
        productName: line.productName,
        productSku: line.productSku,
        imageUrl: line.imageUrl,
        opening: line.opening,
        productionIn: line.productionIn,
        courierOut: line.courierOut,
        returnIn: line.returnIn,
        closing: line.closing,
        unitCost,
        valueAtCost:
          unitCost != null ? Math.round(line.closing * unitCost * 100) / 100 : undefined,
        variants: [line],
      });
      continue;
    }
    if (!prev.imageUrl && line.imageUrl) prev.imageUrl = line.imageUrl;
    prev.opening += line.opening;
    prev.productionIn += line.productionIn;
    prev.courierOut += line.courierOut;
    prev.returnIn += line.returnIn;
    prev.closing += line.closing;
    prev.variants.push(line);
  }
  for (const group of map.values()) {
    let costValue = 0;
    let costQty = 0;
    for (const line of group.variants) {
      const unitCost = lineUnitCost(line);
      if (unitCost == null || line.closing <= 0) continue;
      costValue += line.closing * unitCost;
      costQty += line.closing;
    }
    if (costQty > 0) {
      group.unitCost = Math.round((costValue / costQty) * 100) / 100;
      group.valueAtCost = Math.round(costValue * 100) / 100;
    } else {
      group.unitCost = undefined;
      group.valueAtCost = undefined;
    }
  }
  return [...map.values()].sort((a, b) => a.productName.localeCompare(b.productName));
}

function qtyTone(value: number, tone?: 'in' | 'out' | 'muted' | 'strong') {
  if (!value) {
    return <span className="tabular-nums text-muted-foreground">—</span>;
  }
  return (
    <span
      className={cn(
        'tabular-nums font-semibold tracking-tight',
        tone === 'in' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'out' && 'text-rose-700 dark:text-rose-400',
        tone === 'muted' && 'font-medium text-muted-foreground',
        tone === 'strong' && 'text-foreground',
      )}
    >
      {value}
    </span>
  );
}

function MetricCard({
  label,
  hint,
  value,
  icon: Icon,
  tone = 'default',
  loading,
  className,
}: {
  label: string;
  hint: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'in' | 'out' | 'total';
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden shadow-none',
        tone === 'in' && 'border-emerald-500/25 bg-emerald-500/[0.04]',
        tone === 'out' && 'border-rose-500/25 bg-rose-500/[0.04]',
        tone === 'total' && 'border-primary/25 bg-primary/[0.04]',
        className,
      )}
    >
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'in' &&
              'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
            tone === 'out' &&
              'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300',
            tone === 'total' && 'border-primary/20 bg-primary/10 text-primary',
            tone === 'default' && 'bg-muted/60 text-muted-foreground',
          )}
        >
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {loading ? (
            <div className="mt-2 h-8 w-20 animate-pulse rounded-md bg-muted" />
          ) : (
            <p className="mt-1 truncate text-2xl font-bold tracking-tight tabular-nums">
              {value}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function FgStorePage() {
  const [date, setDate] = React.useState(todayIsoDate);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounced(search);
  const [lines, setLines] = React.useState<StoreLedgerLine[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .getStoreLedger({ kind: 'fg', date })
      .then((ledger) => setLines(ledger.items))
      .catch((error) => {
        setLines([]);
        toast.error(error instanceof Error ? error.message : 'Could not load FG store');
      })
      .finally(() => setLoading(false));
  }, [date]);

  React.useEffect(() => {
    load();
  }, [load]);

  const groups = React.useMemo(() => {
    const all = groupByProduct(lines);
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (g) =>
        g.productName.toLowerCase().includes(q) ||
        g.productSku.toLowerCase().includes(q) ||
        g.variants.some(
          (v) =>
            v.variantLabel.toLowerCase().includes(q) ||
            v.variantSku.toLowerCase().includes(q),
        ),
    );
  }, [lines, debouncedSearch]);

  const paging = useClientPagedRows(groups, {
    initialPageSize: 25,
    resetKey: `${date}|${debouncedSearch.trim().toLowerCase()}`,
  });

  const summary = React.useMemo(
    () =>
      groups.reduce(
        (acc, g) => ({
          opening: acc.opening + g.opening,
          productionIn: acc.productionIn + g.productionIn,
          courierOut: acc.courierOut + g.courierOut,
          returnIn: acc.returnIn + g.returnIn,
          closing: acc.closing + g.closing,
          valueAtCost: acc.valueAtCost + (g.valueAtCost ?? 0),
        }),
        {
          opening: 0,
          productionIn: 0,
          courierOut: 0,
          returnIn: 0,
          closing: 0,
          valueAtCost: 0,
        },
      ),
    [groups],
  );

  return (
    <PageShell
      title="Inventory"
      description="Finished goods main stock — daily opening, production, courier, returns, and closing."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">FG Store</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              Main sellable stock. Production in, courier out, returns in — by product &amp; pack.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-end gap-2">
            <FormField label="Date" className="w-[11rem]">
              <FormInput
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 border-border/70 shadow-none"
              />
            </FormField>
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <MetricCard
            label="Opening"
            hint="Start of day"
            value={String(summary.opening)}
            icon={Warehouse}
            loading={loading}
          />
          <MetricCard
            label="Production in"
            hint="From approved runs"
            value={String(summary.productionIn)}
            icon={ArrowDownToLine}
            tone="in"
            loading={loading}
          />
          <MetricCard
            label="Courier out"
            hint="Shipped today"
            value={String(summary.courierOut)}
            icon={ArrowUpFromLine}
            tone="out"
            loading={loading}
          />
          <MetricCard
            label="Return in"
            hint="Returned today"
            value={String(summary.returnIn)}
            icon={RotateCcw}
            tone="in"
            loading={loading}
          />
          <MetricCard
            label="Closing"
            hint="On hand now"
            value={String(summary.closing)}
            icon={Package}
            tone="total"
            loading={loading}
          />
          <MetricCard
            label="Value at cost"
            hint="Closing × unit cost"
            value={formatCurrency(summary.valueAtCost)}
            icon={Package}
            tone="total"
            loading={loading}
          />
        </div>

        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
          <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product or pack…"
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {groups.length} product{groups.length === 1 ? '' : 's'} · main stock
            </p>
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-2 p-4 sm:p-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
                ))}
              </div>
            ) : !groups.length ? (
              <div className="flex min-h-[18rem] items-center justify-center p-8">
                <EmptyState
                  title="No finished goods yet"
                  description="Approve production runs to stock FG. Courier and returns will show on this day sheet."
                  compact
                />
              </div>
            ) : (
              <div className="custom-scrollbar max-h-[min(68vh,40rem)] overflow-auto">
                <table className="w-full min-w-[56rem] text-sm">
                  <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                    <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 font-semibold sm:px-5">Product</th>
                      <th className="px-3 py-3 font-semibold">Opening</th>
                      <th className="px-3 py-3 font-semibold">Production</th>
                      <th className="px-3 py-3 font-semibold">Courier</th>
                      <th className="px-3 py-3 font-semibold">Return</th>
                      <th className="px-3 py-3 font-semibold">Closing</th>
                      <th className="px-3 py-3 font-semibold">Unit cost</th>
                      <th className="px-3 py-3 pr-4 font-semibold sm:pr-5">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paging.pageRows.map((group) => {
                      const multi = group.variants.length > 1;
                      return (
                        <React.Fragment key={group.productId}>
                          <tr className="border-b border-border/50 bg-muted/15">
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="size-10 shrink-0 overflow-hidden rounded-xl border bg-muted">
                                  {group.imageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- catalog / CDN URLs
                                    <img
                                      src={group.imageUrl}
                                      alt=""
                                      className="size-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex size-full items-center justify-center text-muted-foreground">
                                      <Package className="size-4" />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="truncate text-[15px] font-semibold tracking-tight">
                                    {group.productName}
                                  </div>
                                  <div className="mt-0.5 text-xs text-muted-foreground">
                                    {group.productSku}
                                    {multi ? ` · ${group.variants.length} packs` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3.5">{qtyTone(group.opening, 'muted')}</td>
                            <td className="px-3 py-3.5">{qtyTone(group.productionIn, 'in')}</td>
                            <td className="px-3 py-3.5">{qtyTone(group.courierOut, 'out')}</td>
                            <td className="px-3 py-3.5">{qtyTone(group.returnIn, 'in')}</td>
                            <td className="px-3 py-3.5">{qtyTone(group.closing, 'strong')}</td>
                            <td className="px-3 py-3.5 whitespace-nowrap tabular-nums text-muted-foreground">
                              {group.unitCost != null ? formatCurrency(group.unitCost) : '—'}
                            </td>
                            <td className="px-3 py-3.5 pr-4 sm:pr-5 whitespace-nowrap font-semibold tabular-nums">
                              {group.valueAtCost != null ? formatCurrency(group.valueAtCost) : '—'}
                            </td>
                          </tr>
                          {multi
                            ? group.variants.map((v) => {
                                const unitCost = lineUnitCost(v);
                                const valueAtCost =
                                  unitCost != null
                                    ? Math.round(v.closing * unitCost * 100) / 100
                                    : undefined;
                                return (
                                <tr
                                  key={v.variantId}
                                  className="border-b border-border/30 last:border-0 hover:bg-muted/10"
                                >
                                  <td className="px-4 py-2.5 sm:px-5">
                                    <div className="pl-12 sm:pl-[3.25rem]">
                                      <div className="text-sm font-medium text-foreground/90">
                                        {v.variantLabel}
                                      </div>
                                      <div className="text-[11px] text-muted-foreground">
                                        {v.variantSku}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">{qtyTone(v.opening, 'muted')}</td>
                                  <td className="px-3 py-2.5">
                                    {qtyTone(v.productionIn, 'in')}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {qtyTone(v.courierOut, 'out')}
                                  </td>
                                  <td className="px-3 py-2.5">{qtyTone(v.returnIn, 'in')}</td>
                                  <td className="px-3 py-2.5">{qtyTone(v.closing, 'strong')}</td>
                                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-muted-foreground">
                                    {unitCost != null ? formatCurrency(unitCost) : '—'}
                                  </td>
                                  <td className="px-3 py-2.5 pr-4 sm:pr-5 whitespace-nowrap font-medium tabular-nums">
                                    {valueAtCost != null ? formatCurrency(valueAtCost) : '—'}
                                  </td>
                                </tr>
                                );
                              })
                            : null}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {paging.showPagination ? (
              <div className="border-t px-2 py-2">
                <CrmDataTablePagination
                  page={paging.page}
                  pageSize={paging.pageSize}
                  total={paging.total}
                  pageSizeOptions={paging.pageSizeOptions}
                  onPageChange={paging.setPage}
                  onPageSizeChange={paging.setPageSize}
                  showRangeSummary
                  className="border-0 bg-transparent px-2 py-0 shadow-none"
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
