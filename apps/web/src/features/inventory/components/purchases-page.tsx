'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { PurchaseListItem, PurchaseStockStatus } from '@laam/types';
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePlus2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { ExportMenu } from '@/components/export-menu';
import { FormInput } from '@/components/form/form-input';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { AddPurchaseDialog } from '@/features/inventory/components/add-purchase-dialog';
import { ViewPurchaseDialog } from '@/features/inventory/components/view-purchase-dialog';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { PURCHASE_STOCK_LABELS } from '@/features/inventory/config/product-filters';
import { ORDER_CARD_CLASS, ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type StockFilter = 'all' | PurchaseStockStatus;

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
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
  tone?: 'default' | 'warn' | 'ok';
  loading?: boolean;
}) {
  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden shadow-none',
        tone === 'warn' && 'border-amber-500/25 bg-amber-500/[0.04]',
        tone === 'ok' && 'border-primary/25 bg-primary/[0.04]',
      )}
    >
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'warn' && 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            tone === 'ok' && 'border-primary/20 bg-primary/10 text-primary',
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

function StockBadge({ status }: { status: PurchaseStockStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-medium',
        status === 'pending' &&
          'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
        status === 'partial' &&
          'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
        status === 'received' &&
          'border-primary/30 bg-primary/10 text-primary',
        status === 'cancelled' &&
          'border-border bg-muted/50 text-muted-foreground',
      )}
    >
      {PURCHASE_STOCK_LABELS[status]}
    </Badge>
  );
}

export function PurchasesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = React.useState<PurchaseListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [stockFilter, setStockFilter] = React.useState<StockFilter>('all');
  const [addOpen, setAddOpen] = React.useState(false);
  const [viewId, setViewId] = React.useState<string | null>(null);
  const debouncedSearch = useDebounced(search);

  React.useEffect(() => {
    const fromUrl = searchParams.get('view');
    if (fromUrl) setViewId(fromUrl);
  }, [searchParams]);

  function openView(id: string) {
    setViewId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('view', id);
    router.replace(`/dashboard/inventory/purchase?${params.toString()}`, { scroll: false });
  }

  function closeView() {
    setViewId(null);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('view');
    const qs = params.toString();
    router.replace(qs ? `/dashboard/inventory/purchase?${qs}` : '/dashboard/inventory/purchase', {
      scroll: false,
    });
  }

  const load = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listPurchases({ page: 1, pageSize: 200, search: debouncedSearch || undefined })
      .then((res) => setItems(res.items))
      .catch((error) => {
        setItems([]);
        toast.error(error instanceof Error ? error.message : 'Could not load purchases');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch]);

  React.useEffect(() => {
    load();
  }, [load]);

  const filtered = React.useMemo(() => {
    if (stockFilter === 'all') return items;
    return items.filter((p) => p.stockStatus === stockFilter);
  }, [items, stockFilter]);

  const paging = useClientPagedRows(filtered, {
    initialPageSize: 10,
    resetKey: `${stockFilter}-${debouncedSearch}-${filtered.length}`,
  });

  const summary = React.useMemo(() => {
    const pending = items.filter((p) => p.stockStatus === 'pending' || p.stockStatus === 'partial')
      .length;
    const inStore = items.filter((p) => p.stockStatus === 'received').length;
    return {
      total: items.length,
      pending,
      inStore,
      counts: {
        all: items.length,
        pending: items.filter((p) => p.stockStatus === 'pending').length,
        partial: items.filter((p) => p.stockStatus === 'partial').length,
        received: inStore,
        cancelled: items.filter((p) => p.stockStatus === 'cancelled').length,
      },
    };
  }, [items]);

  async function cancelPurchase(p: PurchaseListItem) {
    const ok = await confirm({
      title: `Cancel ${p.purchaseNumber}?`,
      description: 'This invoice will be marked cancelled. Nothing posts to Store.',
      confirmLabel: 'Cancel purchase',
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.cancelPurchase(p.id);
      toast.success(`${p.purchaseNumber} cancelled`);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel purchase');
    }
  }

  return (
    <PageShell
      title="Inventory"
      description="Supplier invoices for materials — create, then approve into Store."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Purchases</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              Record supplier invoices for RM/PM, then approve to add stock to Store.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Can permission="inventory.export">
              <ExportMenu
                filename="purchases"
                headers={['Invoice', 'Supplier', 'Date', 'Items', 'Stock']}
                rows={filtered.map((p) => [
                  p.purchaseNumber,
                  p.supplierName,
                  formatDate(p.purchaseDate),
                  p.itemCount,
                  p.stockStatus,
                ])}
              />
            </Can>
            <Can permission="inventory.purchase">
              <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
                <FilePlus2 className="size-3.5" />
                New purchase
              </Button>
            </Can>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricCard
            label="Purchases"
            hint="Invoices on this list"
            value={String(summary.total)}
            icon={ClipboardList}
            loading={loading}
          />
          <MetricCard
            label="Pending approval"
            hint="Waiting to post into Store"
            value={String(summary.pending)}
            icon={Clock3}
            tone={summary.pending > 0 ? 'warn' : 'default'}
            loading={loading}
          />
          <MetricCard
            label="In Store"
            hint="Fully approved invoices"
            value={String(summary.inStore)}
            icon={CheckCircle2}
            tone="ok"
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
                placeholder="Search invoice or supplier…"
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <div
              className="flex flex-wrap items-center gap-0.5 self-start rounded-xl border border-border/80 bg-transparent p-1 sm:self-auto"
              role="group"
              aria-label="Stock status filter"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'partial', label: 'Partial' },
                  { id: 'received', label: 'In Store' },
                  { id: 'cancelled', label: 'Cancelled' },
                ] as const
              ).map((f) => {
                const active = stockFilter === f.id;
                const count = summary.counts[f.id];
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
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-2 p-4 sm:p-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex min-h-[18rem] flex-col items-center justify-center gap-4 p-8">
                <EmptyState
                  title={stockFilter === 'all' ? 'No purchases yet' : 'No matching purchases'}
                  description={
                    stockFilter === 'all'
                      ? 'Create a purchase when you buy RM/PM from a supplier.'
                      : 'Try another status filter or clear search.'
                  }
                  compact
                  className="w-full max-w-md border-0 bg-transparent"
                />
                {stockFilter === 'all' ? (
                  <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
                    <FilePlus2 className="size-3.5" />
                    New purchase
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="custom-scrollbar max-h-[min(64vh,38rem)] overflow-auto">
                  <table className="w-full min-w-[48rem] text-sm">
                    <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                      <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-semibold sm:px-5">Invoice</th>
                        <th className="px-3 py-3 font-semibold">Supplier</th>
                        <th className="px-3 py-3 font-semibold">Date</th>
                        <th className="px-3 py-3 font-semibold">Items</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                        <th className="px-3 py-3 pr-4 font-semibold sm:pr-5" />
                      </tr>
                    </thead>
                    <tbody>
                      {paging.pageRows.map((p) => (
                        <tr
                          key={p.id}
                          className="border-b border-border/40 transition-colors last:border-0 hover:bg-muted/20"
                        >
                          <td className="px-4 py-3.5 sm:px-5">
                            <button
                              type="button"
                              onClick={() => openView(p.id)}
                              className="font-mono text-[13px] font-semibold tracking-tight text-foreground hover:text-primary hover:underline"
                            >
                              {p.purchaseNumber}
                            </button>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="max-w-[14rem] truncate font-medium">{p.supplierName}</div>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap text-muted-foreground">
                            {formatDate(p.purchaseDate)}
                          </td>
                          <td className="px-3 py-3.5 tabular-nums text-muted-foreground">
                            {p.itemCount}
                          </td>
                          <td className="px-3 py-3.5">
                            <StockBadge status={p.stockStatus} />
                          </td>
                          <td className="px-3 py-3.5 pr-4 sm:pr-5">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button type="button" size="sm" variant="ghost" onClick={() => openView(p.id)}>
                                View
                              </Button>
                              {p.stockStatus === 'pending' || p.stockStatus === 'partial' ? (
                                <>
                                  <Button type="button" size="sm" variant="outline" asChild>
                                    <Link href={`/dashboard/inventory/purchase-approval?id=${p.id}`}>
                                      {p.stockStatus === 'partial' ? 'Post more' : 'Approve'}
                                    </Link>
                                  </Button>
                                  {p.stockStatus === 'pending' ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="text-muted-foreground hover:text-destructive"
                                      onClick={() => void cancelPurchase(p)}
                                    >
                                      Cancel
                                    </Button>
                                  ) : null}
                                </>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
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
                      className="border-0 bg-transparent px-2 py-0 shadow-none"
                    />
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <AddPurchaseDialog open={addOpen} onOpenChange={setAddOpen} onCreated={load} />
      <ViewPurchaseDialog
        purchaseId={viewId}
        open={Boolean(viewId)}
        onOpenChange={(open) => {
          if (!open) closeView();
        }}
        onChanged={load}
      />
      {confirmDialog}
    </PageShell>
  );
}

/** Back-compat for older imports. */
export const PurchaseListShell = PurchasesPage;
