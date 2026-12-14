'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { StockAdjustmentRequest } from '@laam/types';
import { ClipboardCheck, RefreshCw, Search, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { FormInput } from '@/components/form/form-input';
import { EmptyState } from '@/components/layout/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { ADJUSTMENT_REASON_LABELS } from '@/features/inventory/config/product-filters';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function StockAdjustmentApprovalPanel({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = React.useState<StockAdjustmentRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const debouncedSearch = useDebounced(search);

  const loadList = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listAdjustmentRequests({
        status: 'pending',
        page: 1,
        pageSize: 200,
        search: debouncedSearch || undefined,
      })
      .then((res) => {
        setItems(res.items);
        onCountChange?.(res.total);
      })
      .catch((err) => {
        setItems([]);
        onCountChange?.(0);
        toast.error(err instanceof Error ? err.message : 'Could not load adjustments');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch, onCountChange]);

  React.useEffect(() => {
    loadList();
  }, [loadList]);

  React.useEffect(() => {
    const fromUrl = searchParams.get('id');
    if (fromUrl) setSelectedId(fromUrl);
  }, [searchParams]);

  const paging = useClientPagedRows(items, {
    initialPageSize: 10,
    resetKey: `${debouncedSearch}-${items.length}`,
  });

  const selected = items.find((item) => item.id === selectedId) ?? null;

  function selectItem(id: string) {
    setSelectedId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'adjustments');
    params.set('id', id);
    router.replace(`/dashboard/inventory/purchase-approval?${params.toString()}`, {
      scroll: false,
    });
  }

  function clearSelection() {
    setSelectedId(null);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'adjustments');
    params.delete('id');
    router.replace(`/dashboard/inventory/purchase-approval?${params.toString()}`, {
      scroll: false,
    });
  }

  async function handleApprove() {
    if (!selected) return;
    const ok = await confirm({
      title: `Approve ${selected.requestNumber}?`,
      description: `Post ${selected.delta > 0 ? '+' : ''}${selected.delta} to ${selected.productName} (${selected.catalogKind.toUpperCase()}).`,
      confirmLabel: 'Approve & post stock',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await inventoryApi.approveAdjustmentRequest(selected.id);
      toast.success(`${selected.requestNumber} approved — stock posted`);
      clearSelection();
      loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve adjustment');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!selected) return;
    const ok = await confirm({
      title: `Reject ${selected.requestNumber}?`,
      description: 'Stock will not change. The request will be closed.',
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await inventoryApi.rejectAdjustmentRequest(selected.id);
      toast.success(`${selected.requestNumber} rejected`);
      clearSelection();
      loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reject adjustment');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-2 flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={loadList} disabled={loading}>
          <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      <div className="grid min-w-0 items-stretch gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card
          className={cn(
            ORDER_CARD_CLASS,
            'flex min-h-[min(64vh,38rem)] min-w-0 flex-col overflow-hidden shadow-none',
          )}
        >
          <div className="shrink-0 border-b px-4 py-3 sm:px-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FormInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search adjustment…"
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {loading ? 'Loading…' : `${items.length} waiting`}
            </p>
          </div>
          <CardContent className="flex min-h-0 flex-1 flex-col p-0">
            {loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  title="No stock adjustments"
                  description="Submit +/- from Stock adjustment — they wait here for approval."
                  compact
                  className="border-0 bg-transparent"
                />
              </div>
            ) : (
              <>
                <div className="custom-scrollbar min-h-0 flex-1 divide-y overflow-auto">
                  {paging.pageRows.map((item) => {
                    const active = item.id === selectedId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectItem(item.id)}
                        className={cn(
                          'flex w-full flex-col gap-1 px-4 py-3.5 text-left transition-colors sm:px-5',
                          active ? 'bg-primary/10' : 'hover:bg-muted/30',
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-sm font-semibold">
                            {item.requestNumber}
                          </span>
                          <Badge
                            variant="outline"
                            className="shrink-0 text-[10px] uppercase"
                          >
                            {item.catalogKind}
                          </Badge>
                        </div>
                        <span className="truncate text-sm text-muted-foreground">
                          {item.productName}
                        </span>
                        <span
                          className={cn(
                            'text-xs font-semibold tabular-nums',
                            item.delta > 0 ? 'text-emerald-600' : 'text-red-600',
                          )}
                        >
                          {item.delta > 0 ? `+${item.delta}` : item.delta} ·{' '}
                          {formatDate(item.createdAt)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {paging.showPagination ? (
                  <div className="mt-auto shrink-0 border-t px-2 py-2">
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

        <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
          {!selected ? (
            <div className="flex min-h-[22rem] items-center justify-center p-8">
              <EmptyState
                title="Select an adjustment"
                description="Review the +/- request, then approve to post stock or reject."
                compact
                className="border-0 bg-transparent"
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-col">
              <div className="border-b px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-lg font-semibold tracking-tight">
                        {selected.requestNumber}
                      </h3>
                      <Badge variant="outline" className="uppercase">
                        {selected.catalogKind}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                      >
                        Pending
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selected.productName} · {selected.variantLabel} · {selected.productSku}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/30 px-3 py-2 text-right">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Change
                    </p>
                    <p
                      className={cn(
                        'text-lg font-bold tabular-nums tracking-tight',
                        selected.delta > 0 ? 'text-emerald-600' : 'text-red-600',
                      )}
                    >
                      {selected.delta > 0 ? `+${selected.delta}` : selected.delta}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 px-4 py-4 sm:px-5">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      On hand now
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums">{selected.currentStock}</dd>
                  </div>
                  <div className="rounded-xl border px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      After approve
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums">
                      {selected.currentStock + selected.delta}
                    </dd>
                  </div>
                  <div className="rounded-xl border px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Reason
                    </dt>
                    <dd className="text-sm">
                      {ADJUSTMENT_REASON_LABELS[selected.reason] ?? selected.reason}
                    </dd>
                  </div>
                  <div className="rounded-xl border px-3 py-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Requested by
                    </dt>
                    <dd className="text-sm">
                      {selected.createdByName ?? '—'} · {formatDate(selected.createdAt)}
                    </dd>
                  </div>
                </dl>
                {selected.note ? (
                  <div className="rounded-xl border px-3 py-2">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Note
                    </p>
                    <p className="mt-1 text-sm">{selected.note}</p>
                  </div>
                ) : null}
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t bg-muted/20 px-4 py-3.5 sm:px-5">
                <Button type="button" variant="outline" disabled={busy} onClick={clearSelection}>
                  Close
                </Button>
                <Can permission={['inventory.approve', 'inventory.purchase']}>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleReject()}
                  >
                    <XCircle className="size-3.5" />
                    Reject
                  </Button>
                  <Button type="button" disabled={busy} onClick={() => void handleApprove()}>
                    <ClipboardCheck className="size-3.5" />
                    {busy ? 'Working…' : 'Approve & post stock'}
                  </Button>
                </Can>
              </div>
            </div>
          )}
        </Card>
      </div>
      {confirmDialog}
    </>
  );
}
