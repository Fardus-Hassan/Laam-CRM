'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  ApprovePurchasePayload,
  PurchaseDetail,
  PurchaseListItem,
  PurchasePaymentStatus,
} from '@laam/types';
import {
  ClipboardCheck,
  FileUp,
  Paperclip,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { PurchaseReturnApprovalPanel } from '@/features/inventory/components/purchase-return-approval-panel';
import { StockAdjustmentApprovalPanel } from '@/features/inventory/components/stock-adjustment-approval-panel';
import { PURCHASE_STOCK_LABELS } from '@/features/inventory/config/product-filters';
import { ORDER_CARD_CLASS, ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatDate } from '@/lib/format';
import { setLiveNavBadges } from '@/features/navigation/data/nav-badges-store';
import { cn } from '@/lib/utils';

type ApprovalTab = 'purchases' | 'adjustments' | 'returns';

type PaymentMode = ApprovePurchasePayload['paymentMode'];

type LineDraft = {
  lineId: string;
  unitCost: string;
  lineTotal: string;
};

type PendingFile = {
  key: string;
  localId: string;
  name: string;
  file: File;
};

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function roundMoney(n: number) {
  return Math.round(n * 100) / 100;
}

function billQty(line: PurchaseDetail['lines'][number]) {
  return line.remainingQuantity > 0 ? line.remainingQuantity : line.quantity;
}

export function PurchaseApprovalPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [items, setItems] = React.useState<PurchaseListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<PurchaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [paymentMode, setPaymentMode] = React.useState<PaymentMode>('full');
  const [paymentStatus, setPaymentStatus] = React.useState<PurchasePaymentStatus>('paid');
  const [notes, setNotes] = React.useState('');
  const [lineDrafts, setLineDrafts] = React.useState<LineDraft[]>([]);
  const [pendingFiles, setPendingFiles] = React.useState<PendingFile[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [adjustmentCount, setAdjustmentCount] = React.useState(0);
  const [returnCount, setReturnCount] = React.useState(0);
  /** Avoid flashing Purchases0 / Returns0 before the first list fetch finishes. */
  const [countsReady, setCountsReady] = React.useState(false);
  const debouncedSearch = useDebounced(search);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const tabParam = searchParams.get('tab');
  const tab: ApprovalTab =
    tabParam === 'adjustments'
      ? 'adjustments'
      : tabParam === 'returns'
        ? 'returns'
        : 'purchases';

  const setTab = React.useCallback(
    (next: ApprovalTab) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === 'purchases') params.delete('tab');
      else params.set('tab', next);
      params.delete('id');
      setSelectedId(null);
      const qs = params.toString();
      router.replace(
        qs
          ? `/dashboard/inventory/purchase-approval?${qs}`
          : '/dashboard/inventory/purchase-approval',
        { scroll: false },
      );
    },
    [router, searchParams],
  );

  const refreshBadge = React.useCallback(
    (purchaseCount: number, adjCount: number, retCount: number) => {
      setLiveNavBadges({ purchaseApprovals: purchaseCount + adjCount + retCount });
    },
    [],
  );

  const loadList = React.useCallback(() => {
    setLoading(true);
    void Promise.all([
      inventoryApi.listPurchases({
        page: 1,
        pageSize: 200,
        search: debouncedSearch || undefined,
      }),
      inventoryApi.listAdjustmentRequests({ status: 'pending', page: 1, pageSize: 1 }),
      inventoryApi.listPurchaseReturns({ page: 1, pageSize: 200 }),
    ])
      .then(([res, adj, returns]) => {
        const pending = res.items.filter(
          (p) => p.stockStatus === 'pending' || p.stockStatus === 'partial',
        );
        const pendingReturns = returns.items.filter(
          (r) => r.status === 'pending' || r.status === 'approved',
        ).length;
        setItems(pending);
        setAdjustmentCount(adj.total);
        setReturnCount(pendingReturns);
        setCountsReady(true);
        refreshBadge(pending.length, adj.total, pendingReturns);
      })
      .catch((err) => {
        setItems([]);
        setCountsReady(true);
        toast.error(err instanceof Error ? err.message : 'Could not load approvals');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch, refreshBadge]);

  React.useEffect(() => {
    loadList();
  }, [loadList]);

  React.useEffect(() => {
    if (tab !== 'purchases') return;
    const fromUrl = searchParams.get('id');
    if (fromUrl) setSelectedId(fromUrl);
  }, [searchParams, tab]);

  const paging = useClientPagedRows(items, {
    initialPageSize: 10,
    resetKey: `${debouncedSearch}-${items.length}`,
  });

  React.useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    void inventoryApi
      .getPurchase(selectedId)
      .then((purchase) => {
        setDetail(purchase);
        setNotes(purchase.notes ?? '');
        setPaymentStatus('paid');
        setPaymentMode('full');
        setPendingFiles([]);
        setLineDrafts(
          purchase.lines.map((line) => {
            const qty = billQty(line);
            const unit = line.unitCost > 0 ? line.unitCost : 0;
            const total = unit > 0 ? roundMoney(unit * qty) : 0;
            return {
              lineId: line.id,
              unitCost: unit > 0 ? String(unit) : '',
              lineTotal: total > 0 ? String(total) : '',
            };
          }),
        );
      })
      .catch((err) => {
        setDetail(null);
        toast.error(err instanceof Error ? err.message : 'Could not load purchase');
      })
      .finally(() => setDetailLoading(false));
  }, [selectedId]);

  function selectPurchase(id: string) {
    setSelectedId(id);
    const params = new URLSearchParams(searchParams.toString());
    params.set('id', id);
    router.replace(`/dashboard/inventory/purchase-approval?${params.toString()}`, { scroll: false });
  }

  function patchLine(lineId: string, patch: Partial<LineDraft>) {
    setLineDrafts((rows) => rows.map((row) => (row.lineId === lineId ? { ...row, ...patch } : row)));
  }

  function onModeChange(mode: PaymentMode) {
    setPaymentMode(mode);
  }

  const allocatedLines = React.useMemo(() => {
    if (!detail) {
      return [] as Array<{ lineId: string; qty: number; lineTotal: number; unitCost: number }>;
    }
    return detail.lines.map((line) => {
      const draft = lineDrafts.find((r) => r.lineId === line.id);
      const qty = billQty(line);
      if (paymentMode === 'full') {
        const lineTotal = Number(draft?.lineTotal);
        const safeTotal = Number.isFinite(lineTotal) && lineTotal >= 0 ? lineTotal : 0;
        return {
          lineId: line.id,
          qty,
          lineTotal: safeTotal,
          unitCost: qty > 0 ? roundMoney(safeTotal / qty) : 0,
        };
      }
      const unitCost = Number(draft?.unitCost);
      const safeUnit = Number.isFinite(unitCost) && unitCost >= 0 ? unitCost : 0;
      return {
        lineId: line.id,
        qty,
        unitCost: safeUnit,
        lineTotal: roundMoney(safeUnit * qty),
      };
    });
  }, [detail, paymentMode, lineDrafts]);

  const grandTotal = React.useMemo(
    () => allocatedLines.reduce((sum, row) => sum + row.lineTotal, 0),
    [allocatedLines],
  );

  async function onPickFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const next: PendingFile[] = [];
    for (const file of Array.from(fileList).slice(0, 10)) {
      next.push({
        localId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        file,
        key: '',
      });
    }
    setPendingFiles((prev) => [...prev, ...next].slice(0, 10));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleApprove() {
    if (!detail) return;
    if (detail.stockStatus !== 'pending' && detail.stockStatus !== 'partial') {
      toast.error('This purchase is not waiting for approval');
      return;
    }

    const lines: NonNullable<ApprovePurchasePayload['lines']> = [];
    for (const row of lineDrafts) {
      const line = detail.lines.find((l) => l.id === row.lineId);
      if (!line) continue;
      if (paymentMode === 'full') {
        // Empty input must not coerce to 0 via Number('').
        if (!row.lineTotal.trim()) {
          toast.error(`Enter full amount for ${line.productName}`);
          return;
        }
        const lineTotal = Number(row.lineTotal);
        if (!Number.isFinite(lineTotal) || lineTotal < 0) {
          toast.error(`Enter full amount for ${line.productName}`);
          return;
        }
        const qty = billQty(line);
        lines.push({
          lineId: row.lineId,
          lineTotal,
          unitCost: qty > 0 ? roundMoney(lineTotal / qty) : 0,
        });
      } else {
        if (!row.unitCost.trim()) {
          toast.error(`Enter per-unit cost for ${line.productName}`);
          return;
        }
        const unitCost = Number(row.unitCost);
        if (!Number.isFinite(unitCost) || unitCost < 0) {
          toast.error(`Enter per-unit cost for ${line.productName}`);
          return;
        }
        lines.push({ lineId: row.lineId, unitCost });
      }
    }
    const payload: ApprovePurchasePayload = {
      paymentMode,
      paymentStatus,
      lines,
      billTotal: paymentMode === 'full' ? grandTotal : undefined,
      notes: notes.trim() || undefined,
    };

    const ok = await confirm({
      title: `Approve ${detail.purchaseNumber}?`,
      description: `Bill ${formatCurrency(grandTotal)} · ${paymentStatus} · stock posts to Store.`,
      confirmLabel: 'Approve & post stock',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const uploaded: ApprovePurchasePayload['attachments'] = [];
      for (const pending of pendingFiles) {
        const file = await inventoryApi.uploadPurchaseAttachment(pending.file);
        uploaded.push({ name: file.name, url: file.url, key: file.key });
      }
      payload.attachments = uploaded.length ? uploaded : undefined;

      const result = await inventoryApi.approvePurchase(detail.id, payload);

      toast.success(
        result.stockStatus === 'received'
          ? `${result.purchaseNumber} approved — stock in Store`
          : `${result.purchaseNumber} approved (partial stock)`,
      );
      setSelectedId(null);
      router.replace('/dashboard/inventory/purchase-approval', { scroll: false });
      loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not approve purchase');
    } finally {
      setBusy(false);
    }
  }

  const canApprove =
    detail && (detail.stockStatus === 'pending' || detail.stockStatus === 'partial');

  return (
    <PageShell
      title="Inventory"
      description="Approve purchases, returns, and stock adjustments — then update Store."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Purchase approval</h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              {tab === 'adjustments'
                ? 'Approve or reject FG / RM / PM stock +/- requests from Stock adjustment.'
                : tab === 'returns'
                  ? 'Approve supplier returns — stock is deducted from Store when approved.'
                  : 'Review each invoice, enter full bill or per-unit cost, attach proof, then approve into Store.'}
            </p>
          </div>
          {tab === 'purchases' ? (
            <Button type="button" variant="outline" size="sm" onClick={loadList} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          ) : null}
        </div>

        <div
          className="grid max-w-xl grid-cols-3 gap-1 rounded-xl border bg-muted/40 p-1"
          role="tablist"
          aria-label="Approval type"
        >
          {(
            [
              {
                id: 'purchases' as const,
                label: 'Purchases',
                count: countsReady ? items.length : null,
              },
              {
                id: 'returns' as const,
                label: 'Returns',
                count: countsReady ? returnCount : null,
              },
              {
                id: 'adjustments' as const,
                label: 'Adjustments',
                count: countsReady ? adjustmentCount : null,
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={tab === opt.id}
              onClick={() => setTab(opt.id)}
              className={cn(
                'rounded-lg px-2.5 py-2 text-left text-sm transition-colors sm:px-3',
                tab === opt.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
              )}
            >
              <span className="font-semibold">{opt.label}</span>
              {opt.count != null ? (
                <span
                  className={cn(
                    'ml-1.5 tabular-nums text-xs sm:ml-2',
                    tab === opt.id ? 'text-primary-foreground/80' : 'text-muted-foreground',
                  )}
                >
                  {opt.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === 'adjustments' ? (
          <StockAdjustmentApprovalPanel
            onCountChange={(count) => {
              setAdjustmentCount(count);
              refreshBadge(items.length, count, returnCount);
            }}
          />
        ) : tab === 'returns' ? (
          <PurchaseReturnApprovalPanel
            onCountChange={(count) => {
              setReturnCount(count);
              refreshBadge(items.length, adjustmentCount, count);
            }}
          />
        ) : (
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
                  placeholder="Search invoice…"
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
                    title="No purchases to approve"
                    description="New purchases from the Purchase list appear here."
                    compact
                    className="border-0 bg-transparent"
                  />
                </div>
              ) : (
                <>
                  <div className="custom-scrollbar min-h-0 flex-1 divide-y overflow-auto">
                    {paging.pageRows.map((p) => {
                      const active = p.id === selectedId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectPurchase(p.id)}
                          className={cn(
                            'flex w-full flex-col gap-1 px-4 py-3.5 text-left transition-colors sm:px-5',
                            active ? 'bg-primary/10' : 'hover:bg-muted/30',
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-sm font-semibold">{p.purchaseNumber}</span>
                            <Badge
                              variant="outline"
                              className={cn(
                                'shrink-0 text-[10px]',
                                p.stockStatus === 'pending' &&
                                  'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
                                p.stockStatus === 'partial' &&
                                  'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
                              )}
                            >
                              {PURCHASE_STOCK_LABELS[p.stockStatus]}
                            </Badge>
                          </div>
                          <span className="truncate text-sm text-muted-foreground">{p.supplierName}</span>
                          <span className="text-xs text-muted-foreground">
                            {formatDate(p.purchaseDate)} · {p.itemCount} items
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
                  title="Select a purchase"
                  description="Open an invoice from the list to review costs and approve."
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
                          {detail.purchaseNumber}
                        </h3>
                        <Badge variant="outline">{PURCHASE_STOCK_LABELS[detail.stockStatus]}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {detail.supplierName} · {formatDate(detail.purchaseDate)}
                      </p>
                    </div>
                    <div className="rounded-xl border bg-muted/30 px-3 py-2 text-right">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        Bill total
                      </p>
                      <p className="text-lg font-bold tabular-nums tracking-tight">
                        {formatCurrency(grandTotal)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="custom-scrollbar max-h-[min(70vh,42rem)] space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
                  <section className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Payment mode
                    </p>
                    <div
                      className="grid grid-cols-2 gap-1 rounded-xl border bg-muted/40 p-1"
                      role="tablist"
                      aria-label="Payment mode"
                    >
                      {(
                        [
                          {
                            id: 'full' as const,
                            label: 'Full bill',
                            hint: 'Amount per material line',
                          },
                          {
                            id: 'per_unit' as const,
                            label: 'Per unit',
                            hint: 'Rate per unit, then total',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={paymentMode === opt.id}
                          onClick={() => onModeChange(opt.id)}
                          className={cn(
                            'rounded-lg px-3 py-2.5 text-left transition-colors',
                            paymentMode === opt.id
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-primary/10 hover:text-primary',
                          )}
                        >
                          <span className="block text-xs font-semibold">{opt.label}</span>
                          <span
                            className={cn(
                              'mt-0.5 block text-[11px]',
                              paymentMode === opt.id
                                ? 'text-primary-foreground/80'
                                : 'text-muted-foreground',
                            )}
                          >
                            {opt.hint}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {paymentMode === 'full' ? (
                    <section className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Full amount per material
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Enter each line’s full amount — unit cost = amount ÷ qty.
                      </p>
                      <div className="overflow-hidden rounded-xl border">
                        <div className="hidden grid-cols-[minmax(0,1fr)_4rem_7rem_7rem] gap-2 border-b bg-muted/30 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                          <span>Material</span>
                          <span className="text-right">Qty</span>
                          <span className="text-right">Full amount</span>
                          <span className="text-right">Unit cost</span>
                        </div>
                        <div className="divide-y">
                          {detail.lines.map((line) => {
                            const draft = lineDrafts.find((r) => r.lineId === line.id);
                            const alloc = allocatedLines.find((r) => r.lineId === line.id);
                            const qty = billQty(line);
                            return (
                              <div
                                key={line.id}
                                className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_4rem_7rem_7rem] sm:items-end sm:gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{line.productName}</p>
                                  <p className="font-mono text-[11px] text-muted-foreground">
                                    {line.productSku}
                                  </p>
                                </div>
                                <div className="sm:text-right">
                                  <p className="text-[11px] text-muted-foreground sm:hidden">Qty</p>
                                  <p className="tabular-nums text-sm font-medium">{qty}</p>
                                </div>
                                <FormField
                                  label="Full amount"
                                  className="sm:[&>div:first-child]:sr-only"
                                >
                                  <FormInput
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={draft?.lineTotal ?? ''}
                                    placeholder="e.g. 5000"
                                    onChange={(e) => {
                                      const lineTotal = e.target.value;
                                      const n = Number(lineTotal);
                                      patchLine(line.id, {
                                        lineTotal,
                                        unitCost:
                                          Number.isFinite(n) && n >= 0 && qty > 0
                                            ? String(roundMoney(n / qty))
                                            : '',
                                      });
                                    }}
                                  />
                                </FormField>
                                <div className="sm:text-right">
                                  <p className="text-[11px] text-muted-foreground sm:hidden">
                                    Unit cost
                                  </p>
                                  <p className="tabular-nums text-sm font-medium">
                                    {formatCurrency(alloc?.unitCost ?? 0)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  ) : (
                    <section className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Per-unit cost
                      </p>
                      <div className="overflow-hidden rounded-xl border">
                        <div className="hidden grid-cols-[minmax(0,1fr)_4rem_7rem_7rem] gap-2 border-b bg-muted/30 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
                          <span>Material</span>
                          <span className="text-right">Qty</span>
                          <span className="text-right">Unit cost</span>
                          <span className="text-right">Line total</span>
                        </div>
                        <div className="divide-y">
                          {detail.lines.map((line) => {
                            const draft = lineDrafts.find((r) => r.lineId === line.id);
                            const alloc = allocatedLines.find((r) => r.lineId === line.id);
                            const qty = billQty(line);
                            return (
                              <div
                                key={line.id}
                                className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_4rem_7rem_7rem] sm:items-end sm:gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{line.productName}</p>
                                  <p className="font-mono text-[11px] text-muted-foreground">
                                    {line.productSku}
                                  </p>
                                </div>
                                <div className="sm:text-right">
                                  <p className="text-[11px] text-muted-foreground sm:hidden">Qty</p>
                                  <p className="tabular-nums text-sm font-medium">{qty}</p>
                                </div>
                                <FormField label="Unit cost" className="sm:[&>div:first-child]:sr-only">
                                  <FormInput
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={draft?.unitCost ?? ''}
                                    placeholder="e.g. 10"
                                    onChange={(e) => {
                                      const unitCost = e.target.value;
                                      const n = Number(unitCost);
                                      patchLine(line.id, {
                                        unitCost,
                                        lineTotal:
                                          Number.isFinite(n) && qty > 0
                                            ? String(roundMoney(n * qty))
                                            : '',
                                      });
                                    }}
                                  />
                                </FormField>
                                <div className="sm:text-right">
                                  <p className="text-[11px] text-muted-foreground sm:hidden">
                                    Line total
                                  </p>
                                  <p className="tabular-nums text-sm text-muted-foreground">
                                    {formatCurrency(alloc?.lineTotal ?? 0)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Payment status" required>
                      <FormSearchSelect
                        value={paymentStatus}
                        onChange={(v) => setPaymentStatus(v as PurchasePaymentStatus)}
                        options={[
                          { value: 'paid', label: 'Paid (full)' },
                          { value: 'partial', label: 'Partial paid' },
                          { value: 'unpaid', label: 'Unpaid' },
                        ]}
                        searchable={false}
                        portal
                      />
                    </FormField>
                    <FormField label="Approval notes">
                      <FormTextarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        className="min-h-[2.75rem] resize-none"
                        placeholder="Optional note…"
                      />
                    </FormField>
                  </div>

                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Approver attachment
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Payment slip / bill copy for this approval
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <FileUp className="size-3.5" />
                        Upload
                      </Button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="sr-only"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                        onChange={(e) => void onPickFiles(e.target.files)}
                      />
                    </div>
                    {(detail.attachments?.length || pendingFiles.length) ? (
                      <ul className="space-y-2">
                        {(detail.attachments ?? []).map((att) => (
                          <li
                            key={att.id}
                            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                          >
                            <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="min-w-0 flex-1 truncate hover:underline"
                            >
                              {att.name}
                            </a>
                            <Badge variant="outline" className="text-[10px]">
                              Existing
                            </Badge>
                          </li>
                        ))}
                        {pendingFiles.map((file) => (
                          <li
                            key={file.localId}
                            className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm"
                          >
                            <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">{file.name}</span>
                            <Badge variant="outline" className="text-[10px]">
                              New
                            </Badge>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              aria-label="Remove file"
                              onClick={() =>
                                setPendingFiles((prev) =>
                                  prev.filter((f) => f.localId !== file.localId),
                                )
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-xs text-muted-foreground">
                        Optional — attach payment proof when you approve.
                      </p>
                    )}
                  </section>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/20 px-4 py-3.5 sm:px-5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setSelectedId(null);
                      router.replace('/dashboard/inventory/purchase-approval', { scroll: false });
                    }}
                  >
                    Close
                  </Button>
                  <Can permission={['inventory.approve', 'inventory.purchase']}>
                    <Button
                      type="button"
                      disabled={busy || !canApprove}
                      onClick={() => void handleApprove()}
                    >
                      <ClipboardCheck className="size-3.5" />
                      {busy ? 'Approving…' : 'Approve to Store'}
                    </Button>
                  </Can>
                </div>
              </div>
            )}
          </Card>
        </div>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  );
}
