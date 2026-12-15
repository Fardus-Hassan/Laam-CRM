'use client';

import * as React from 'react';
import {
  isPackagingCategorySlug,
  isRawMaterialCategorySlug,
  type InventoryProductListItem,
  type StoreLedgerLine,
} from '@laam/types';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  MoreHorizontal,
  Package,
  PackagePlus,
  Pencil,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { EmptyState } from '@/components/layout/empty-state';
import { FormInput } from '@/components/form/form-input';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import {
  AddMaterialDialog,
  type MaterialKind,
} from '@/features/inventory/components/add-material-dialog';
import { IssueStoreMaterialsDialog } from '@/features/inventory/components/issue-store-materials-dialog';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { ORDER_CARD_CLASS, ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type StoreTab = MaterialKind;
type StockFilterId = 'all' | 'low_stock' | 'out_of_stock' | 'in_stock' | 'deactivated';

type DayQty = {
  opening: number;
  purchaseIn: number;
  issueOut: number;
  total: number;
  /** Qty-weighted unit cost from today's purchases (if any). */
  purchaseUnitCost?: number;
  /** Latest purchase unit cost (any day). */
  lastUnitCost?: number;
  lastPurchaseAt?: string;
  /** Ledger day (YYYY-MM-DD) for today's purchase cost label. */
  ledgerDate?: string;
};

const STOCK_FILTERS: { id: StockFilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in_stock', label: 'Healthy' },
  { id: 'low_stock', label: 'Low' },
  { id: 'out_of_stock', label: 'Out' },
  { id: 'deactivated', label: 'Deactivated' },
];

function isActiveMaterial(item: InventoryProductListItem) {
  return item.status === 'active';
}

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function qtyWithUnit(qty: number, unit?: string | null, className?: string) {
  const u = (unit ?? '').trim();
  return (
    <span className={cn('inline-flex items-baseline gap-1 tabular-nums', className)}>
      <span className="font-semibold tracking-tight">{qty}</span>
      {u ? <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{u}</span> : null}
    </span>
  );
}

function dayQtyForProduct(
  item: InventoryProductListItem,
  byProduct: Map<string, DayQty>,
): DayQty {
  const fromLedger = byProduct.get(item.id);
  if (fromLedger) {
    return {
      ...fromLedger,
      lastUnitCost: fromLedger.lastUnitCost ?? item.costPrice,
    };
  }
  return {
    opening: item.stock,
    purchaseIn: 0,
    issueOut: 0,
    total: item.stock,
    lastUnitCost: item.costPrice,
  };
}

function unitCostDisplay(day: DayQty): {
  amount?: number;
  when?: string;
} {
  if (day.purchaseIn > 0 && day.purchaseUnitCost != null) {
    return {
      amount: day.purchaseUnitCost,
      when: day.ledgerDate ? formatDate(day.ledgerDate) : 'Today',
    };
  }
  if (day.lastUnitCost != null) {
    return {
      amount: day.lastUnitCost,
      when: day.lastPurchaseAt ? formatDate(day.lastPurchaseAt) : undefined,
    };
  }
  return {};
}

function matchesTab(category: string | undefined, tab: StoreTab) {
  return tab === 'packaging'
    ? isPackagingCategorySlug(category, category)
    : isRawMaterialCategorySlug(category, category);
}

function aggregateLedger(
  lines: StoreLedgerLine[],
  ledgerDate?: string,
): Map<string, DayQty> {
  type Acc = DayQty & { purchaseCostValue: number; purchaseCostQty: number };
  const map = new Map<string, Acc>();
  for (const line of lines) {
    const prev = map.get(line.productId) ?? {
      opening: 0,
      purchaseIn: 0,
      issueOut: 0,
      total: 0,
      purchaseCostValue: 0,
      purchaseCostQty: 0,
      ledgerDate,
    };
    const nextPurchaseIn = prev.purchaseIn + line.purchaseIn;
    const addCost =
      line.purchaseIn > 0 && line.purchaseUnitCost != null
        ? line.purchaseIn * line.purchaseUnitCost
        : 0;
    const addCostQty =
      line.purchaseIn > 0 && line.purchaseUnitCost != null ? line.purchaseIn : 0;

    const preferLineLast =
      !prev.lastPurchaseAt ||
      (line.lastPurchaseAt != null &&
        new Date(line.lastPurchaseAt).getTime() >
          new Date(prev.lastPurchaseAt).getTime());

    map.set(line.productId, {
      opening: prev.opening + line.opening,
      purchaseIn: nextPurchaseIn,
      issueOut: prev.issueOut + line.issueOut,
      total: prev.total + line.closing,
      purchaseCostValue: prev.purchaseCostValue + addCost,
      purchaseCostQty: prev.purchaseCostQty + addCostQty,
      purchaseUnitCost: undefined,
      lastUnitCost: preferLineLast
        ? (line.lastUnitCost ?? prev.lastUnitCost)
        : prev.lastUnitCost,
      lastPurchaseAt: preferLineLast
        ? (line.lastPurchaseAt ?? prev.lastPurchaseAt)
        : prev.lastPurchaseAt,
      ledgerDate,
    });
  }

  const out = new Map<string, DayQty>();
  for (const [productId, acc] of map) {
    const purchaseUnitCost =
      acc.purchaseCostQty > 0
        ? Math.round((acc.purchaseCostValue / acc.purchaseCostQty) * 100) / 100
        : undefined;
    out.set(productId, {
      opening: acc.opening,
      purchaseIn: acc.purchaseIn,
      issueOut: acc.issueOut,
      total: acc.total,
      purchaseUnitCost,
      lastUnitCost: acc.lastUnitCost,
      lastPurchaseAt: acc.lastPurchaseAt,
      ledgerDate: acc.ledgerDate,
    });
  }
  return out;
}

function sumDayQty(items: InventoryProductListItem[], byProduct: Map<string, DayQty>): DayQty {
  return items.reduce(
    (acc, item) => {
      const day = dayQtyForProduct(item, byProduct);
      return {
        opening: acc.opening + day.opening,
        purchaseIn: acc.purchaseIn + day.purchaseIn,
        issueOut: acc.issueOut + day.issueOut,
        total: acc.total + day.total,
      };
    },
    { opening: 0, purchaseIn: 0, issueOut: 0, total: 0 },
  );
}

function MetricCard({
  label,
  hint,
  value,
  icon: Icon,
  tone = 'default',
  loading,
}: {
  label: string;
  hint: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'in' | 'out' | 'total';
  loading?: boolean;
}) {
  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden shadow-none',
        tone === 'in' && 'border-emerald-500/25 bg-emerald-500/[0.04]',
        tone === 'out' && 'border-amber-500/25 bg-amber-500/[0.04]',
        tone === 'total' && 'border-primary/25 bg-primary/[0.04]',
      )}
    >
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'in' && 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
            tone === 'out' && 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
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
            <div className="mt-2 h-8 w-24 animate-pulse rounded-md bg-muted" />
          ) : (
            <p className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-[1.75rem]">
              {value}
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function MaterialTable({
  kind,
  items,
  dayByProduct,
  loading,
  resetKey,
  showingDeactivated,
  onEdit,
  onToggleActive,
  onDelete,
  busyId,
}: {
  kind: MaterialKind;
  items: InventoryProductListItem[];
  dayByProduct: Map<string, DayQty>;
  loading: boolean;
  resetKey: string;
  showingDeactivated: boolean;
  onEdit: (item: InventoryProductListItem) => void;
  onToggleActive: (item: InventoryProductListItem) => void;
  onDelete: (item: InventoryProductListItem) => void;
  busyId: string | null;
}) {
  const paging = useClientPagedRows(items, {
    initialPageSize: 10,
    resetKey,
  });

  if (loading) {
    return (
      <div className="space-y-2 p-4 sm:p-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
        ))}
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="flex min-h-[20rem] items-center justify-center p-8">
        <EmptyState
          title={
            showingDeactivated
              ? kind === 'packaging'
                ? 'No deactivated packaging'
                : 'No deactivated raw materials'
              : kind === 'packaging'
                ? 'No packaging yet'
                : 'No raw materials yet'
          }
          description={
            showingDeactivated
              ? 'Deactivated items appear here. Activate one to use it again in the store.'
              : 'Add with name, unit & image. Quantity fills when a purchase is approved.'
          }
          compact
        />
      </div>
    );
  }

  return (
    <>
      <div className="custom-scrollbar max-h-[min(64vh,38rem)] overflow-auto">
        <table className="w-full min-w-[58rem] text-sm">
          <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
            <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 font-semibold sm:px-5">Material</th>
              <th className="px-3 py-3 font-semibold">Opening</th>
              <th className="px-3 py-3 font-semibold">Today purchase</th>
              <th className="px-3 py-3 font-semibold">Today issue</th>
              <th className="px-3 py-3 font-semibold">Unit cost</th>
              <th className="px-3 py-3 font-semibold">On hand</th>
              <th className="px-3 py-3 font-semibold">Value</th>
              <th className="px-3 py-3 pr-4 text-right font-semibold sm:pr-5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {paging.pageRows.map((item) => {
              const day = dayQtyForProduct(item, dayByProduct);
              const unit = item.primaryBaseUomCode;
              const cost = unitCostDisplay(day);
              const onHandValue =
                cost.amount != null ? Math.round(day.total * cost.amount * 100) / 100 : undefined;
              const active = isActiveMaterial(item);
              const rowBusy = busyId === item.id;
              return (
                <tr
                  key={item.id}
                  className={cn(
                    'border-b border-border/40 transition-colors last:border-0 hover:bg-muted/20',
                    !active && 'opacity-80',
                  )}
                >
                  <td className="px-4 py-3.5 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="size-11 shrink-0 overflow-hidden rounded-xl border bg-muted">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- remote / data URLs
                          <img src={item.imageUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center text-muted-foreground">
                            <Package className="size-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-semibold leading-snug tracking-tight">
                          {item.name}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          Unit: {(unit ?? '—').toUpperCase()}
                          {!active ? (
                            <span className="ml-2 text-amber-700 dark:text-amber-400">· Deactivated</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {qtyWithUnit(day.opening, unit, 'text-muted-foreground')}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {day.purchaseIn > 0
                      ? qtyWithUnit(day.purchaseIn, unit, 'text-emerald-700 dark:text-emerald-400')
                      : qtyWithUnit(0, unit, 'text-muted-foreground')}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {day.issueOut > 0
                      ? qtyWithUnit(day.issueOut, unit, 'text-amber-700 dark:text-amber-400')
                      : qtyWithUnit(0, unit, 'text-muted-foreground')}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {cost.amount != null ? (
                      <div className="min-w-0">
                        <div className="font-semibold tabular-nums tracking-tight">
                          {formatCurrency(cost.amount)}
                          {unit ? (
                            <span className="ml-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                              /{unit}
                            </span>
                          ) : null}
                        </div>
                        {cost.when ? (
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            Purchase · {cost.when}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {qtyWithUnit(day.total, unit, 'text-foreground')}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {onHandValue != null ? (
                      <span className="font-semibold tabular-nums tracking-tight">
                        {formatCurrency(onHandValue)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 pr-4 text-right sm:pr-5">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={rowBusy}
                          aria-label={`Actions for ${item.name}`}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <Can permission="inventory.edit">
                          <DropdownMenuItem
                            disabled={rowBusy}
                            onSelect={() => onEdit(item)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={rowBusy}
                            onSelect={() => onToggleActive(item)}
                          >
                            {active ? (
                              <>
                                <PowerOff className="size-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <Power className="size-3.5" />
                                Activate
                              </>
                            )}
                          </DropdownMenuItem>
                        </Can>
                        <Can permission="inventory.delete">
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            disabled={rowBusy}
                            className="text-destructive focus:text-destructive"
                            onSelect={() => onDelete(item)}
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </DropdownMenuItem>
                        </Can>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
    </>
  );
}

export function RmPmStorePage() {
  const [tab, setTab] = React.useState<StoreTab>('raw_material');
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounced(search);
  const [stockFilter, setStockFilter] = React.useState<StockFilterId>('all');
  const [items, setItems] = React.useState<InventoryProductListItem[]>([]);
  const [dayByProduct, setDayByProduct] = React.useState<Map<string, DayQty>>(new Map());
  const [loading, setLoading] = React.useState(true);
  const [addOpen, setAddOpen] = React.useState(false);
  const [editProduct, setEditProduct] = React.useState<InventoryProductListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<InventoryProductListItem | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [issueOpen, setIssueOpen] = React.useState(false);

  const load = React.useCallback(() => {
    setLoading(true);
    void Promise.all([
      // No status filter — client splits active vs deactivated (All hides inactive).
      inventoryApi.listProducts({
        page: 1,
        pageSize: 200,
        search: debouncedSearch.trim() || undefined,
        catalog: 'materials',
      }),
      inventoryApi.getStoreLedger({ kind: 'rm_pm' }),
    ])
      .then(([products, ledger]) => {
        setItems(products.items);
        setDayByProduct(aggregateLedger(ledger.items, ledger.date));
      })
      .catch((error) => {
        setItems([]);
        setDayByProduct(new Map());
        toast.error(error instanceof Error ? error.message : 'Could not load RM/PM store');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    setStockFilter('all');
  }, [tab]);

  const tabItems = React.useMemo(
    () => items.filter((item) => matchesTab(item.category, tab)),
    [items, tab],
  );

  const activeTabItems = React.useMemo(
    () => tabItems.filter(isActiveMaterial),
    [tabItems],
  );

  const deactivatedTabItems = React.useMemo(
    () => tabItems.filter((item) => !isActiveMaterial(item)),
    [tabItems],
  );

  const filtered = React.useMemo(() => {
    if (stockFilter === 'deactivated') return deactivatedTabItems;
    if (stockFilter === 'all') return activeTabItems;
    return activeTabItems.filter((item) => item.stockStatus === stockFilter);
  }, [activeTabItems, deactivatedTabItems, stockFilter]);

  const tabSummary = React.useMemo(
    () => sumDayQty(activeTabItems, dayByProduct),
    [activeTabItems, dayByProduct],
  );

  const filterCounts = React.useMemo(
    () => ({
      all: activeTabItems.length,
      in_stock: activeTabItems.filter((i) => i.stockStatus === 'in_stock').length,
      low_stock: activeTabItems.filter((i) => i.stockStatus === 'low_stock').length,
      out_of_stock: activeTabItems.filter((i) => i.stockStatus === 'out_of_stock').length,
      deactivated: deactivatedTabItems.length,
    }),
    [activeTabItems, deactivatedTabItems],
  );

  const rmCount = React.useMemo(
    () =>
      items.filter((item) => matchesTab(item.category, 'raw_material') && isActiveMaterial(item))
        .length,
    [items],
  );
  const pmCount = React.useMemo(
    () =>
      items.filter((item) => matchesTab(item.category, 'packaging') && isActiveMaterial(item))
        .length,
    [items],
  );

  const isPm = tab === 'packaging';

  async function handleToggleActive(item: InventoryProductListItem) {
    const next = isActiveMaterial(item) ? 'inactive' : 'active';
    setBusyId(item.id);
    try {
      await inventoryApi.updateProduct(item.id, { status: next });
      toast.success(next === 'active' ? 'Material activated' : 'Material deactivated');
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update status');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await inventoryApi.deleteProduct(deleteTarget.id);
      toast.success('Material deleted');
      setDeleteTarget(null);
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete material');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <PageShell
      title="Inventory"
      description="Raw materials & packaging for production — separate from customer products."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        {/* Header */}
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">RM/PM Store</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              Track opening, purchases, issues to production, unit cost, and on-hand qty.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Can permission={['inventory.mixer', 'inventory.adjust']}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIssueOpen(true)}
                disabled={loading || !activeTabItems.some((i) => i.stock > 0)}
              >
                <ArrowUpFromLine className="size-3.5" />
                Issue to production
              </Button>
            </Can>
            <Can permission="inventory.create">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditProduct(null);
                  setAddOpen(true);
                }}
              >
                <PackagePlus className="size-3.5" />
                Add {isPm ? 'packaging' : 'raw material'}
              </Button>
            </Can>
          </div>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Store type"
          className="grid grid-cols-2 gap-1 rounded-2xl border bg-muted/40 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'raw_material'}
            onClick={() => setTab('raw_material')}
            className={cn(
              'flex items-center justify-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-all sm:justify-start sm:px-4',
              tab === 'raw_material'
                ? 'bg-background text-foreground ring-1 ring-border/60'
                : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-lg',
                tab === 'raw_material' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              <Boxes className="size-4" />
            </span>
            <span className="min-w-0 text-left">
              <span className="block leading-none">Raw materials</span>
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                {rmCount} items · RM
              </span>
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'packaging'}
            onClick={() => setTab('packaging')}
            className={cn(
              'flex items-center justify-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-all sm:justify-start sm:px-4',
              tab === 'packaging'
                ? 'bg-background text-foreground ring-1 ring-border/60'
                : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-lg',
                tab === 'packaging' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              <Package className="size-4" />
            </span>
            <span className="min-w-0 text-left">
              <span className="block leading-none">Packaging</span>
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                {pmCount} items · PM
              </span>
            </span>
          </button>
        </div>

        {/* Metrics — scoped to active tab */}
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Opening"
            hint="Stock at start of today"
            value={String(tabSummary.opening)}
            icon={Warehouse}
            loading={loading}
          />
          <MetricCard
            label="Today purchase"
            hint="Received from approved purchases"
            value={String(tabSummary.purchaseIn)}
            icon={ArrowDownToLine}
            tone="in"
            loading={loading}
          />
          <MetricCard
            label="Today issue"
            hint="Issued to production"
            value={String(tabSummary.issueOut)}
            icon={ArrowUpFromLine}
            tone="out"
            loading={loading}
          />
          <MetricCard
            label="Total"
            hint="On hand right now"
            value={String(tabSummary.total)}
            icon={Boxes}
            tone="total"
            loading={loading}
          />
        </div>

        {/* List card */}
        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
          <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="relative min-w-0 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${isPm ? 'packaging' : 'raw material'}…`}
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <div
              className="flex items-center gap-0.5 self-start rounded-xl border border-border/80 bg-transparent p-1 sm:self-auto"
              role="group"
              aria-label="Stock filter"
            >
              {STOCK_FILTERS.map((f) => {
                const active = stockFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                    )}
                  >
                    {f.label}
                    <span
                      className={cn(
                        'tabular-nums text-[10px]',
                        active ? 'text-primary-foreground/80' : 'text-muted-foreground/80',
                      )}
                    >
                      {filterCounts[f.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <CardContent className="p-0">
            <MaterialTable
              kind={tab}
              items={filtered}
              dayByProduct={dayByProduct}
              loading={loading}
              resetKey={`${tab}-${stockFilter}-${debouncedSearch}-${filtered.length}`}
              showingDeactivated={stockFilter === 'deactivated'}
              busyId={busyId}
              onEdit={(item) => {
                setEditProduct(item);
                setAddOpen(true);
              }}
              onToggleActive={(item) => void handleToggleActive(item)}
              onDelete={setDeleteTarget}
            />
          </CardContent>
        </Card>
      </div>

      {addOpen ? (
        <AddMaterialDialog
          open
          kind={tab}
          editProduct={editProduct}
          onOpenChange={(open) => {
            if (!open) {
              setAddOpen(false);
              setEditProduct(null);
            }
          }}
          onCreated={load}
        />
      ) : null}

      {issueOpen ? (
        <IssueStoreMaterialsDialog
          open
          materials={activeTabItems}
          kindLabel={isPm ? 'packaging' : 'raw materials'}
          onOpenChange={(open) => {
            if (!open) setIssueOpen(false);
          }}
          onIssued={load}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete material?"
        description={
          deleteTarget
            ? `Delete “${deleteTarget.name}”? Unused materials can be removed. If it was purchased or used in production, delete is blocked — deactivate instead.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        loading={busyId === deleteTarget?.id}
        onConfirm={handleDeleteConfirm}
      />
    </PageShell>
  );
}
