'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  InventoryProductDetail,
  InventoryProductListItem,
  PurchaseListItem,
  PurchaseReturnListItem,
} from '@laam/types';
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePlus2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { useClientPagedRows } from '@/components/data-table/use-client-paged-rows';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { EmptyState } from '@/components/layout/empty-state';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | PurchaseReturnListItem['status'];

type ReturnLineDraft = {
  key: string;
  productId: string;
  variantId: string;
  quantity: string;
  variants: InventoryProductDetail['variants'];
};

function useDebounced(value: string, ms = 300) {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function emptyReturnLine(): ReturnLineDraft {
  return {
    key: `ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: '',
    variantId: '',
    quantity: '1',
    variants: [],
  };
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
  tone?: 'default' | 'warn' | 'ok' | 'danger';
  loading?: boolean;
}) {
  return (
    <Card
      className={cn(
        ORDER_CARD_CLASS,
        'overflow-hidden shadow-none',
        tone === 'warn' && 'border-amber-500/25 bg-amber-500/[0.04]',
        tone === 'ok' && 'border-primary/25 bg-primary/[0.04]',
        tone === 'danger' && 'border-destructive/25 bg-destructive/[0.04]',
      )}
    >
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl border',
            tone === 'warn' &&
              'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            tone === 'ok' && 'border-primary/20 bg-primary/10 text-primary',
            tone === 'danger' &&
              'border-destructive/20 bg-destructive/10 text-destructive',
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

function StatusBadge({ status }: { status: PurchaseReturnListItem['status'] }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-medium capitalize',
        status === 'pending' &&
          'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
        status === 'approved' &&
          'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200',
        status === 'completed' && 'border-primary/30 bg-primary/10 text-primary',
        status === 'rejected' &&
          'border-destructive/30 bg-destructive/10 text-destructive',
      )}
    >
      {status === 'pending'
        ? 'Awaiting approval'
        : status === 'approved'
          ? 'Needs complete'
          : status}
    </Badge>
  );
}

export function PurchaseReturnsPage() {
  const [items, setItems] = React.useState<PurchaseReturnListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [purchases, setPurchases] = React.useState<PurchaseListItem[]>([]);
  const [products, setProducts] = React.useState<InventoryProductListItem[]>([]);
  const [purchaseId, setPurchaseId] = React.useState('');
  const [returnNumber, setReturnNumber] = React.useState(
    `PR-${Date.now().toString().slice(-6)}`,
  );
  const [purchaseNumber, setPurchaseNumber] = React.useState('');
  const [supplierName, setSupplierName] = React.useState('');
  const [returnDate, setReturnDate] = React.useState(
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = React.useState('');
  const [lines, setLines] = React.useState<ReturnLineDraft[]>([emptyReturnLine()]);
  const debouncedSearch = useDebounced(search);

  const load = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listPurchaseReturns({
        page: 1,
        pageSize: 200,
        search: debouncedSearch || undefined,
      })
      .then((res) => setItems(res.items))
      .catch((error) => {
        setItems([]);
        toast.error(error instanceof Error ? error.message : 'Could not load returns');
      })
      .finally(() => setLoading(false));
  }, [debouncedSearch]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    if (!dialogOpen) return;
    void Promise.all([
      inventoryApi.listPurchases({ page: 1, pageSize: 100 }),
      inventoryApi.listProducts({
        page: 1,
        pageSize: 200,
        filter: 'active',
        catalog: 'materials',
      }),
    ])
      .then(([purchaseRes, productRes]) => {
        setPurchases(purchaseRes.items);
        setProducts(productRes.items);
      })
      .catch(() => {
        setPurchases([]);
        setProducts([]);
      });
  }, [dialogOpen]);

  const filtered = React.useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((item) => item.status === statusFilter);
  }, [items, statusFilter]);

  const paging = useClientPagedRows(filtered, {
    initialPageSize: 10,
    resetKey: `${statusFilter}-${debouncedSearch}-${filtered.length}`,
  });

  const summary = React.useMemo(() => {
    const pending = items.filter((i) => i.status === 'pending').length;
    const completed = items.filter((i) => i.status === 'completed').length;
    const rejected = items.filter((i) => i.status === 'rejected').length;
    return {
      total: items.length,
      pending,
      completed,
      counts: {
        all: items.length,
        pending,
        approved: items.filter((i) => i.status === 'approved').length,
        completed,
        rejected,
      },
    };
  }, [items]);

  const purchaseOptions = purchases.map((p) => ({
    value: p.id,
    label: `${p.purchaseNumber} — ${p.supplierName}`,
  }));
  const productOptions = products.map((p) => ({
    value: p.id,
    label: `${p.sku} — ${p.name}`,
  }));

  function resetForm() {
    setPurchaseId('');
    setReturnNumber(`PR-${Date.now().toString().slice(-6)}`);
    setPurchaseNumber('');
    setSupplierName('');
    setReturnDate(new Date().toISOString().slice(0, 10));
    setReason('');
    setLines([emptyReturnLine()]);
  }

  function onPickPurchase(id: string) {
    setPurchaseId(id);
    const purchase = purchases.find((p) => p.id === id);
    if (purchase) {
      setPurchaseNumber(purchase.purchaseNumber);
      setSupplierName(purchase.supplierName);
    }
  }

  async function onProductChange(key: string, productId: string) {
    const detail = productId ? await inventoryApi.getProduct(productId) : null;
    const variants = detail?.variants ?? [];
    const first = variants[0];
    setLines((rows) =>
      rows.map((row) =>
        row.key === key
          ? {
              ...row,
              productId,
              variants,
              variantId: first?.id ?? '',
            }
          : row,
      ),
    );
  }

  async function handleCreate() {
    const payloadLines = lines
      .map((line) => ({
        productId: line.productId,
        variantId: line.variantId,
        quantity: Number(line.quantity),
      }))
      .filter(
        (line) =>
          line.productId &&
          line.variantId &&
          Number.isInteger(line.quantity) &&
          line.quantity > 0,
      );

    if (!returnNumber.trim() || !purchaseNumber.trim() || !supplierName.trim() || !payloadLines.length) {
      toast.error('Return #, invoice, supplier, and at least one valid line are required');
      return;
    }

    setSaving(true);
    try {
      const created = await inventoryApi.createPurchaseReturn({
        returnNumber: returnNumber.trim(),
        purchaseId: purchaseId || undefined,
        purchaseNumber: purchaseNumber.trim(),
        supplierName: supplierName.trim(),
        returnDate,
        reason: reason.trim() || undefined,
        lines: payloadLines,
      });
      toast.success(`${created.returnNumber} sent for approval`);
      setDialogOpen(false);
      resetForm();
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create return');
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell
      title="Inventory"
      description="Return damaged or wrong stock to suppliers — approve on Purchase Approval."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Purchase returns</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              Create a return, then approve it on Purchase Approval to deduct Store stock.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Can permission="inventory.export">
              <ExportMenu
                filename="purchase-returns"
                headers={['Return', 'Invoice', 'Supplier', 'Date', 'Items', 'Amount', 'Status']}
                rows={filtered.map((r) => [
                  r.returnNumber,
                  r.purchaseNumber,
                  r.supplierName,
                  formatDate(r.returnDate),
                  r.itemCount,
                  r.totalAmount,
                  r.status,
                ])}
              />
            </Can>
            <Can permission="inventory.purchase">
              <Button type="button" size="sm" onClick={() => setDialogOpen(true)}>
                <FilePlus2 className="size-3.5" />
                New return
              </Button>
            </Can>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricCard
            label="Returns"
            hint="All return requests"
            value={String(summary.total)}
            icon={ClipboardList}
            loading={loading}
          />
          <MetricCard
            label="Pending approval"
            hint="Waiting on Purchase Approval"
            value={String(summary.pending)}
            icon={Clock3}
            tone={summary.pending > 0 ? 'warn' : 'default'}
            loading={loading}
          />
          <MetricCard
            label="Completed"
            hint="Stock already deducted"
            value={String(summary.completed)}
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
                placeholder="Search return, PO, or supplier…"
                className="h-10 border-border/70 bg-background pl-9 shadow-none"
              />
            </div>
            <div
              className="flex flex-wrap items-center gap-0.5 self-start rounded-xl border border-border/80 bg-transparent p-1 sm:self-auto"
              role="group"
              aria-label="Status filter"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'rejected', label: 'Rejected' },
                ] as const
              ).map((f) => {
                const active = statusFilter === f.id;
                const count = summary.counts[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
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
                  title={statusFilter === 'all' ? 'No returns yet' : 'No matching returns'}
                  description={
                    statusFilter === 'all'
                      ? 'Create a return when sending damaged or wrong stock back to a supplier.'
                      : 'Try another status filter or clear search.'
                  }
                  compact
                  className="w-full max-w-md border-0 bg-transparent"
                />
                {statusFilter === 'all' ? (
                  <Button type="button" size="sm" onClick={() => setDialogOpen(true)}>
                    <FilePlus2 className="size-3.5" />
                    New return
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="custom-scrollbar max-h-[min(64vh,38rem)] overflow-auto">
                  <table className="w-full min-w-[48rem] text-sm">
                    <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                      <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-medium sm:px-5">Return</th>
                        <th className="px-3 py-3 font-medium">Invoice / Supplier</th>
                        <th className="px-3 py-3 font-medium">Date</th>
                        <th className="px-3 py-3 font-medium text-right">Items</th>
                        <th className="px-3 py-3 font-medium text-right">Received</th>
                        <th className="px-3 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium sm:px-5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {paging.pageRows.map((r) => (
                        <tr key={r.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 sm:px-5">
                            <Link
                              href={`/dashboard/inventory/purchase-returns/${r.id}`}
                              className="font-mono font-semibold text-primary hover:underline"
                            >
                              {r.returnNumber}
                            </Link>
                            {r.reason ? (
                              <p className="mt-0.5 max-w-[14rem] truncate text-xs text-muted-foreground">
                                {r.reason}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-medium">{r.purchaseNumber}</p>
                            <p className="max-w-[12rem] truncate text-xs text-muted-foreground">
                              {r.supplierName}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-muted-foreground">
                            {formatDate(r.returnDate)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{r.itemCount}</td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums">
                            {r.status === 'pending' || r.status === 'approved'
                              ? '—'
                              : formatCurrency(r.refundAmount ?? r.totalAmount)}
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="px-4 py-3 sm:px-5">
                            <div className="flex flex-wrap gap-1.5">
                              <Button type="button" size="sm" variant="outline" className="h-8" asChild>
                                <Link href={`/dashboard/inventory/purchase-returns/${r.id}`}>
                                  View
                                </Link>
                              </Button>
                              {r.status === 'pending' || r.status === 'approved' ? (
                                <Button type="button" size="sm" className="h-8" asChild>
                                  <Link
                                    href={`/dashboard/inventory/purchase-approval?tab=returns&id=${r.id}`}
                                  >
                                    Open approval
                                  </Link>
                                </Button>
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

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="flex max-h-[min(92vh,52rem)] w-full max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b px-5 py-4 sm:px-6">
            <DialogTitle>New purchase return</DialogTitle>
            <DialogDescription>
              Submit for Purchase Approval — stock deducts only after approve.
            </DialogDescription>
          </DialogHeader>

          <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <Card className={cn(ORDER_CARD_CLASS, 'shadow-none')}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Return details</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'grid gap-4 sm:grid-cols-2')}>
                <FormField label="Link purchase (optional)">
                  <FormSearchSelect
                    value={purchaseId}
                    onChange={onPickPurchase}
                    options={purchaseOptions}
                    placeholder="Select PO…"
                    portal
                  />
                </FormField>
                <FormField label="Return #" required>
                  <FormInput
                    value={returnNumber}
                    onChange={(e) => setReturnNumber(e.target.value)}
                    className="h-11"
                  />
                </FormField>
                <FormField
                  label="Invoice number"
                  required
                  hint={
                    purchaseId
                      ? 'Locked from the linked purchase'
                      : 'Supplier invoice / PO number'
                  }
                >
                  <FormInput
                    value={purchaseNumber}
                    onChange={(e) => setPurchaseNumber(e.target.value)}
                    placeholder="Supplier invoice #"
                    className="h-11"
                    readOnly={Boolean(purchaseId)}
                    disabled={Boolean(purchaseId)}
                  />
                </FormField>
                <FormField
                  label="Supplier"
                  required
                  hint={purchaseId ? 'Locked from the linked purchase' : undefined}
                >
                  <FormInput
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    className="h-11"
                    readOnly={Boolean(purchaseId)}
                    disabled={Boolean(purchaseId)}
                  />
                </FormField>
                <FormField label="Return date" required>
                  <FormInput
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="h-11"
                  />
                </FormField>
                <FormField label="Reason">
                  <FormInput
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Damaged / wrong item…"
                    className="h-11"
                  />
                </FormField>
              </CardContent>
            </Card>

            <Card className={cn(ORDER_CARD_CLASS, 'shadow-none')}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                <CardTitle className="text-sm">Lines</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLines((rows) => [...rows, emptyReturnLine()])}
                >
                  <Plus className="size-3.5" />
                  Add line
                </Button>
              </CardHeader>
              <CardContent className="space-y-3 p-4 sm:p-5">
                {lines.map((line) => {
                  const variantOptions = line.variants.map((v) => ({
                    value: v.id,
                    label: `${v.label} · ${v.sku}`,
                  }));
                  return (
                    <div
                      key={line.key}
                      className="grid gap-3 rounded-xl border border-border/70 bg-muted/15 p-3 sm:grid-cols-2 lg:grid-cols-12"
                    >
                      <FormField label="Product" className="lg:col-span-5" required>
                        <FormSearchSelect
                          value={line.productId}
                          onChange={(v) => void onProductChange(line.key, v)}
                          options={productOptions}
                          placeholder="Select product…"
                          portal
                        />
                      </FormField>
                      <FormField label="Variant" className="lg:col-span-4" required>
                        <FormSearchSelect
                          value={line.variantId}
                          onChange={(v) => {
                            setLines((rows) =>
                              rows.map((row) =>
                                row.key === line.key ? { ...row, variantId: v } : row,
                              ),
                            );
                          }}
                          options={variantOptions}
                          placeholder={line.productId ? 'Select variant…' : 'Pick product first'}
                          disabled={!line.productId}
                          portal
                        />
                      </FormField>
                      <FormField label="Qty" className="lg:col-span-2" required>
                        <FormInput
                          type="number"
                          min={1}
                          value={line.quantity}
                          className="h-11"
                          onChange={(e) =>
                            setLines((rows) =>
                              rows.map((row) =>
                                row.key === line.key
                                  ? { ...row, quantity: e.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                      </FormField>
                      <div className="flex items-end lg:col-span-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-10 text-destructive"
                          disabled={lines.length === 1}
                          onClick={() =>
                            setLines((rows) => rows.filter((row) => row.key !== line.key))
                          }
                          aria-label="Remove line"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-muted/20 px-5 py-4 sm:px-6">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
              {saving ? 'Submitting…' : 'Submit for approval'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

/** @deprecated Prefer PurchaseReturnsPage */
export function PurchaseReturnsListShell() {
  return <PurchaseReturnsPage />;
}
