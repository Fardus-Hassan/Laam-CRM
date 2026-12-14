'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { PurchaseReturnDetail, PurchaseReturnListItem } from '@laam/types';
import { ClipboardCheck, RefreshCw, Search, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { EmptyState } from '@/components/layout/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type RefundSettlement = 'payable' | 'cash' | 'bank' | 'bkash' | 'nagad';

const SETTLEMENT_OPTIONS: { value: RefundSettlement; label: string }[] = [
  { value: 'payable', label: 'Reduce supplier due (payable)' },
  { value: 'cash', label: 'Cash received' },
  { value: 'bank', label: 'Bank received' },
  { value: 'bkash', label: 'bKash received' },
  { value: 'nagad', label: 'Nagad received' },
];

function needsApproval(status: PurchaseReturnListItem['status']) {
  return status === 'pending' || status === 'approved';
}

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function PurchaseReturnApprovalPanel({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = React.useState<PurchaseReturnListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<PurchaseReturnDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [refundAmount, setRefundAmount] = React.useState('');
  const [settlement, setSettlement] = React.useState<RefundSettlement>('payable');
  const debouncedSearch = useDebounced(search);

  const loadList = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listPurchaseReturns({ page: 1, pageSize: 200, search: debouncedSearch || undefined })
      .then((res) => {
        const waiting = res.items.filter((item) => needsApproval(item.status));
        setItems(waiting);
        onCountChange?.(waiting.length);
      })
      .catch((err) => {
        setItems([]);
        onCountChange?.(0);
        toast.error(err instanceof Error ? err.message : 'Could not load returns');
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

  React.useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setRefundAmount('');
      setSettlement('payable');
      return;
    }
    setDetailLoading(true);
    setRefundAmount('');
    setSettlement('payable');
    void inventoryApi
      .getPurchaseReturn(selectedId)
      .then(setDetail)
      .catch((err) => {
        setDetail(null);
        toast.error(err instanceof Error ? err.message : 'Could not load return');
      })
      .finally(() => setDetailLoading(false));
  }, [selectedId]);

  function selectItem(id: string) {
    setSelectedId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'returns');
    params.set('id', id);
    router.replace(`/dashboard/inventory/purchase-approval?${params.toString()}`, {
      scroll: false,
    });
  }

  function clearSelection() {
    setSelectedId(null);
    setDetail(null);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'returns');
    params.delete('id');
    router.replace(`/dashboard/inventory/purchase-approval?${params.toString()}`, {
      scroll: false,
    });
  }

  async function handleApprove() {
    if (!detail || !needsApproval(detail.status)) return;
    const refund = Number(refundAmount);
    if (!Number.isFinite(refund) || refund < 0) {
      toast.error('Enter the refund / credit amount for this return');
      return;
    }
    const settlementLabel =
      SETTLEMENT_OPTIONS.find((opt) => opt.value === settlement)?.label ?? settlement;
    const ok = await confirm({
      title: `Approve ${detail.returnNumber}?`,
      description: `${formatCurrency(refund)} · ${settlementLabel} · deduct ${detail.itemCount} unit(s) from Store.`,
      confirmLabel: 'Approve & deduct stock',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await inventoryApi.approvePurchaseReturn(detail.id, {
        refundAmount: refund,
        settlement,
      });
      toast.success(`${detail.returnNumber} approved — stock deducted`);
      clearSelection();
      loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve return');
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!detail || !needsApproval(detail.status)) return;
    const ok = await confirm({
      title: `Reject ${detail.returnNumber}?`,
      description: 'Stock will not change. The return will be closed.',
      confirmLabel: 'Reject',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await inventoryApi.rejectPurchaseReturn(detail.id);
      toast.success(`${detail.returnNumber} rejected`);
      clearSelection();
      loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reject return');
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
                placeholder="Search return…"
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
                  title="No returns to approve"
                  description="New purchase returns wait here before stock is deducted."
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
                            {item.returnNumber}
                          </span>
                          <Badge
                            variant="outline"
                            className="shrink-0 border-amber-500/30 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-200"
                          >
                            {item.status === 'approved' ? 'Needs complete' : 'Pending'}
                          </Badge>
                        </div>
                        <span className="truncate text-sm text-muted-foreground">
                          {item.supplierName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Invoice {item.purchaseNumber} · {item.itemCount} items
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
          {!selectedId ? (
            <div className="flex min-h-[22rem] items-center justify-center p-8">
              <EmptyState
                title="Select a return"
                description="Review lines, then approve to deduct Store stock or reject."
                compact
                className="border-0 bg-transparent"
              />
            </div>
          ) : detailLoading || !detail ? (
            <div className="space-y-3 p-5">
              <div className="h-16 animate-pulse rounded-xl bg-muted/50" />
              <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
            </div>
          ) : (
            <div className="flex min-h-0 flex-col">
              <div className="border-b px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-mono text-lg font-semibold tracking-tight">
                        {detail.returnNumber}
                      </h3>
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                      >
                        {detail.status === 'approved' ? 'Needs complete' : 'Pending'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {detail.supplierName} · Invoice {detail.purchaseNumber} ·{' '}
                      {formatDate(detail.returnDate)}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/30 px-3 py-2 text-right">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Qty to deduct
                    </p>
                    <p className="text-lg font-bold tabular-nums tracking-tight">
                      {detail.itemCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="custom-scrollbar max-h-[min(70vh,42rem)] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                <FormField
                  label="Refund / credit amount (৳)"
                  required
                  hint="How much credit or cash this return is worth"
                >
                  <FormInput
                    type="number"
                    min={0}
                    step="0.01"
                    value={refundAmount}
                    placeholder="e.g. 5000"
                    className="h-11 text-base"
                    onChange={(e) => setRefundAmount(e.target.value)}
                  />
                </FormField>
                <FormField
                  label="How was it settled?"
                  required
                  hint="Due reduce = lower what you still owe · Cash/bank = money actually received"
                >
                  <FormSelect
                    value={settlement}
                    onChange={(value) => setSettlement(value as RefundSettlement)}
                    options={SETTLEMENT_OPTIONS}
                    placeholder="Select settlement…"
                    portal
                  />
                </FormField>
                {detail.reason ? (
                  <div className="rounded-xl border px-3 py-2">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Reason
                    </p>
                    <p className="mt-1 text-sm">{detail.reason}</p>
                  </div>
                ) : null}
                <div className="overflow-hidden rounded-xl border">
                  <div className="hidden grid-cols-[minmax(0,1fr)_5rem] gap-2 border-b bg-muted/30 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                    <span>Material</span>
                    <span className="text-right">Qty</span>
                  </div>
                  <div className="divide-y">
                    {detail.lines.map((line) => (
                      <div
                        key={line.id}
                        className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_5rem] sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{line.productName}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {line.variantLabel} · {line.productSku}
                          </p>
                        </div>
                        <p className="tabular-nums text-sm font-medium sm:text-right">
                          {line.quantity}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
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
                    {busy ? 'Working…' : 'Approve & deduct stock'}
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
