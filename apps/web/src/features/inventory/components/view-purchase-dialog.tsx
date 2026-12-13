'use client';

import * as React from 'react';
import Link from 'next/link';
import type { PurchaseDetail, PurchaseStockStatus } from '@laam/types';
import { FileText, Package } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { PURCHASE_STOCK_LABELS } from '@/features/inventory/config/product-filters';
import { formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type ViewPurchaseDialogProps = {
  purchaseId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
};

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
        status === 'received' && 'border-primary/30 bg-primary/10 text-primary',
        status === 'cancelled' && 'border-border bg-muted/50 text-muted-foreground',
      )}
    >
      {PURCHASE_STOCK_LABELS[status]}
    </Badge>
  );
}

export function ViewPurchaseDialog({
  purchaseId,
  open,
  onOpenChange,
  onChanged,
}: ViewPurchaseDialogProps) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [purchase, setPurchase] = React.useState<PurchaseDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(() => {
    if (!purchaseId || !open) return;
    setLoading(true);
    void inventoryApi
      .getPurchase(purchaseId)
      .then(setPurchase)
      .catch((err) => {
        setPurchase(null);
        toast.error(err instanceof Error ? err.message : 'Could not load purchase');
      })
      .finally(() => setLoading(false));
  }, [purchaseId, open]);

  React.useEffect(() => {
    if (!open) {
      setPurchase(null);
      return;
    }
    load();
  }, [open, load]);

  const canApprove =
    purchase?.stockStatus === 'pending' || purchase?.stockStatus === 'partial';
  const canCancel = purchase?.stockStatus === 'pending';

  async function cancelPurchase() {
    if (!purchase || !canCancel) return;
    const ok = await confirm({
      title: `Cancel ${purchase.purchaseNumber}?`,
      description: 'This invoice will be cancelled. Nothing posts to Store.',
      confirmLabel: 'Cancel purchase',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await inventoryApi.cancelPurchase(purchase.id);
      toast.success(`${purchase.purchaseNumber} cancelled`);
      onChanged?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel purchase');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          onOpenChange(next);
        }}
      >
        <DialogContent className="flex max-h-[min(92vh,44rem)] w-[calc(100vw-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
          <DialogHeader className="shrink-0 space-y-1 border-b px-5 py-4 pr-12 sm:px-6">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
              <span className="flex size-8 items-center justify-center rounded-lg border bg-primary/10 text-primary">
                <FileText className="size-3.5" />
              </span>
              <span className="min-w-0 truncate font-mono">
                {purchase?.purchaseNumber ?? 'Purchase'}
              </span>
            </DialogTitle>
            <DialogDescription>
              {purchase
                ? `${purchase.supplierName} · ${formatDate(purchase.purchaseDate)}`
                : 'Invoice details and materials'}
            </DialogDescription>
          </DialogHeader>

          <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
            {loading ? (
              <div className="space-y-3 py-2">
                <div className="h-20 animate-pulse rounded-xl bg-muted/50" />
                <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
              </div>
            ) : !purchase ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Purchase not found.</p>
            ) : (
              <>
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Details
                    </span>
                    <span className="h-px flex-1 bg-border" />
                    <StockBadge status={purchase.stockStatus} />
                  </div>
                  <div className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2 sm:p-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Supplier
                      </p>
                      <p className="mt-1 text-sm font-medium">{purchase.supplierName}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Purchase date
                      </p>
                      <p className="mt-1 text-sm font-medium">{formatDate(purchase.purchaseDate)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Materials
                      </p>
                      <p className="mt-1 text-sm font-medium tabular-nums">
                        {purchase.lines.length} line{purchase.lines.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    {purchase.receivedAt ? (
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Posted
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {formatDateTime(purchase.receivedAt)}
                          {purchase.receivedByName ? ` · ${purchase.receivedByName}` : ''}
                        </p>
                      </div>
                    ) : null}
                    {purchase.notes ? (
                      <div className="sm:col-span-2">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Notes
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">{purchase.notes}</p>
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Package className="size-3.5" />
                      Materials
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="overflow-hidden rounded-xl border">
                    <div className="hidden grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4.5rem] gap-2 border-b bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground sm:grid">
                      <span>Material</span>
                      <span className="text-right">Qty</span>
                      <span className="text-right">Posted</span>
                      <span className="text-right">Left</span>
                    </div>
                    <div className="divide-y">
                      {purchase.lines.map((line, index) => (
                        <div
                          key={line.id}
                          className={cn(
                            'grid grid-cols-1 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4.5rem] sm:items-center sm:gap-2',
                            index % 2 === 1 && 'bg-muted/20',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{line.productName}</p>
                            <p className="truncate font-mono text-[11px] text-muted-foreground">
                              {line.productSku}
                              {line.variantLabel && line.variantLabel !== 'Default'
                                ? ` · ${line.variantLabel}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex justify-between text-sm sm:block sm:text-right">
                            <span className="text-xs text-muted-foreground sm:hidden">Qty</span>
                            <span className="tabular-nums font-medium">{line.quantity}</span>
                          </div>
                          <div className="flex justify-between text-sm sm:block sm:text-right">
                            <span className="text-xs text-muted-foreground sm:hidden">Posted</span>
                            <span className="tabular-nums text-muted-foreground">
                              {line.receivedQuantity}
                            </span>
                          </div>
                          <div className="flex justify-between text-sm sm:block sm:text-right">
                            <span className="text-xs text-muted-foreground sm:hidden">Left</span>
                            <span className="tabular-nums text-muted-foreground">
                              {line.remainingQuantity}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-muted/20 px-5 py-3.5 sm:px-6">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
            {canCancel ? (
              <Button
                type="button"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                disabled={busy || loading}
                onClick={() => void cancelPurchase()}
              >
                Cancel purchase
              </Button>
            ) : null}
            {canApprove && purchase ? (
              <Button type="button" asChild disabled={busy || loading}>
                <Link
                  href={`/dashboard/inventory/purchase-approval?id=${purchase.id}`}
                  onClick={() => onOpenChange(false)}
                >
                  Open approval
                </Link>
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  );
}
