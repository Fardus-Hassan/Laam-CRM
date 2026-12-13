'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  CreatePurchasePayload,
  InventoryProductDetail,
  InventoryProductListItem,
  SupplierListItem,
} from '@laam/types';
import { FileText, FileUp, Package, Paperclip, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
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
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { setLiveNavBadges } from '@/features/navigation/data/nav-badges-store';
import { getNavBadgeCounts } from '@/features/navigation/api/nav-badges-api';
import { cn } from '@/lib/utils';

type LineDraft = {
  key: string;
  productId: string;
  variantId: string;
  quantity: string;
  unitLabel: string;
};

type AddPurchaseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
};

function emptyLine(): LineDraft {
  return {
    key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: '',
    variantId: '',
    quantity: '1',
    unitLabel: '—',
  };
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function resolveDefaultVariant(detail: InventoryProductDetail | null) {
  const variants = detail?.variants ?? [];
  const first = variants[0];
  return {
    variantId: first?.id ?? '',
    unitLabel: (first?.baseUomCode ?? detail?.primaryBaseUomCode ?? '—').toUpperCase(),
  };
}

export function AddPurchaseDialog({ open, onOpenChange, onCreated }: AddPurchaseDialogProps) {
  const [suppliers, setSuppliers] = React.useState<SupplierListItem[]>([]);
  const [allMaterials, setAllMaterials] = React.useState<InventoryProductListItem[]>([]);
  const [supplierId, setSupplierId] = React.useState('');
  const [invoiceNumber, setInvoiceNumber] = React.useState('');
  const [purchaseDate, setPurchaseDate] = React.useState(todayIso());
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<LineDraft[]>([emptyLine()]);
  const [pendingFiles, setPendingFiles] = React.useState<File[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setSupplierId('');
    setInvoiceNumber('');
    setPurchaseDate(todayIso());
    setNotes('');
    setLines([emptyLine()]);
    setPendingFiles([]);
    setLoading(true);
    void Promise.all([
      inventoryApi.listSuppliers({ page: 1, pageSize: 200 }),
      inventoryApi.listProducts({ page: 1, pageSize: 200, filter: 'active', catalog: 'materials' }),
    ])
      .then(([supplierRes, productRes]) => {
        setSuppliers(supplierRes.items.filter((s) => s.status === 'active'));
        setAllMaterials(productRes.items);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Could not load purchase form');
      })
      .finally(() => setLoading(false));
  }, [open]);

  const selectedSupplier = React.useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId],
  );

  const supplierProducts = React.useMemo(() => {
    const ids = new Set(selectedSupplier?.suppliedProductIds ?? []);
    if (!ids.size) return [] as InventoryProductListItem[];
    return allMaterials.filter((p) => ids.has(p.id));
  }, [allMaterials, selectedSupplier]);

  const productOptions = supplierProducts.map((p) => ({
    value: p.id,
    label: `${p.name}${p.primaryBaseUomCode ? ` · ${p.primaryBaseUomCode}` : ''}`,
  }));

  const supplierOptions = suppliers.map((s) => ({
    value: s.id,
    label: `${s.name}${s.phone ? ` · ${s.phone}` : ''}`,
  }));

  const filledLines = lines.filter((l) => l.productId && Number(l.quantity) > 0).length;

  function onSupplierChange(nextId: string) {
    setSupplierId(nextId);
    setLines([emptyLine()]);
  }

  async function onProductChange(key: string, productId: string) {
    const detail = productId ? await inventoryApi.getProduct(productId) : null;
    const resolved = resolveDefaultVariant(detail);
    setLines((rows) =>
      rows.map((row) =>
        row.key === key
          ? {
              ...row,
              productId,
              variantId: resolved.variantId,
              unitLabel: resolved.unitLabel,
            }
          : row,
      ),
    );
  }

  function patchLine(key: string, patch: Partial<LineDraft>) {
    setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierId) {
      toast.error('Select a supplier');
      return;
    }
    if (!invoiceNumber.trim()) {
      toast.error('Enter an invoice number');
      return;
    }
    if (!supplierProducts.length) {
      toast.error('This supplier has no linked RM/PM — edit the supplier first');
      return;
    }

    const payloadLines = lines
      .map((line) => ({
        productId: line.productId,
        variantId: line.variantId,
        quantity: Number(line.quantity),
        unitCost: 0,
        uomCode: line.unitLabel === '—' ? undefined : line.unitLabel.toLowerCase(),
      }))
      .filter(
        (line) =>
          line.productId &&
          line.variantId &&
          Number.isFinite(line.quantity) &&
          line.quantity > 0,
      );

    if (!payloadLines.length) {
      toast.error('Add at least one line with product and quantity');
      return;
    }

    setSaving(true);
    try {
      const attachments: CreatePurchasePayload['attachments'] = [];
      for (const file of pendingFiles) {
        const uploaded = await inventoryApi.uploadPurchaseAttachment(file);
        attachments.push({
          name: uploaded.name,
          url: uploaded.url,
          key: uploaded.key,
        });
      }

      const payload: CreatePurchasePayload = {
        supplierId,
        purchaseNumber: invoiceNumber.trim(),
        paymentStatus: 'unpaid',
        purchaseDate,
        notes: notes.trim() || undefined,
        attachments: attachments.length ? attachments : undefined,
        lines: payloadLines,
      };

      const created = await inventoryApi.createPurchase(payload);
      toast.success(`${created.purchaseNumber} created — waiting for approval`);
      const badges = getNavBadgeCounts();
      setLiveNavBadges({ purchaseApprovals: (badges.purchaseApprovals ?? 0) + 1 });
      onOpenChange(false);
      onCreated?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create purchase');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[min(92vh,44rem)] w-[calc(100vw-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="shrink-0 space-y-1 border-b px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="flex size-8 items-center justify-center rounded-lg border bg-primary/10 text-primary">
              <FileText className="size-3.5" />
            </span>
            New purchase
          </DialogTitle>
          <DialogDescription>
            Supplier invoice + RM/PM quantities. Stock posts after approve.
          </DialogDescription>
        </DialogHeader>

        <form
          id="add-purchase-form"
          onSubmit={(e) => void handleSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="custom-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
            {loading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
            ) : (
              <>
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Details
                    </span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Supplier" required className="sm:col-span-2">
                      <FormSearchSelect
                        value={supplierId}
                        onChange={onSupplierChange}
                        options={supplierOptions}
                        placeholder="Select supplier…"
                        portal
                      />
                    </FormField>
                    <FormField label="Invoice number" required>
                      <FormInput
                        value={invoiceNumber}
                        onChange={(e) => setInvoiceNumber(e.target.value)}
                        placeholder="e.g. INV-2048"
                      />
                    </FormField>
                    <FormField label="Purchase date" required>
                      <FormInput
                        type="date"
                        value={purchaseDate}
                        onChange={(e) => setPurchaseDate(e.target.value)}
                      />
                    </FormField>
                    <FormField label="Notes" className="sm:col-span-2">
                      <FormTextarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional note…"
                        rows={2}
                        className="min-h-[3.5rem] resize-none"
                      />
                    </FormField>
                  </div>
                </section>

                <section className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Package className="size-3.5" />
                      Materials
                    </span>
                    <span className="h-px min-w-[1rem] flex-1 bg-border" />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
                      disabled={!supplierId || !supplierProducts.length}
                      onClick={() => setLines((rows) => [...rows, emptyLine()])}
                    >
                      <Plus className="size-3.5" />
                      Add material
                    </Button>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {!supplierId
                      ? 'Pick a supplier to see their linked materials.'
                      : !supplierProducts.length
                        ? 'No materials linked to this supplier.'
                        : `${supplierProducts.length} linked · ${filledLines} selected`}
                  </p>

                  {!supplierId ? (
                    <div className="rounded-xl border border-dashed px-4 py-8 text-center">
                      <p className="text-sm font-medium">Select a supplier first</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Only materials linked to that supplier appear here.
                      </p>
                    </div>
                  ) : !supplierProducts.length ? (
                    <div className="rounded-xl border border-dashed px-4 py-8 text-center">
                      <p className="text-sm font-medium">No linked materials</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Attach materials on the supplier, then try again.
                      </p>
                      <Button type="button" size="sm" variant="outline" className="mt-3" asChild>
                        <Link href="/dashboard/inventory/suppliers" onClick={() => onOpenChange(false)}>
                          Open suppliers
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border">
                      <div className="hidden grid-cols-[minmax(0,1fr)_7rem_2.25rem] gap-2.5 border-b bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground sm:grid">
                        <span>
                          Material <span className="text-destructive">*</span>
                        </span>
                        <span>
                          Qty <span className="text-destructive">*</span>
                        </span>
                        <span className="sr-only">Remove</span>
                      </div>
                      <div className="divide-y">
                        {lines.map((line, index) => (
                          <div
                            key={line.key}
                            className={cn(
                              'grid grid-cols-1 gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-center sm:gap-2.5',
                              index % 2 === 1 && 'bg-muted/20',
                            )}
                          >
                            <FormField
                              label="Material"
                              required
                              className="sm:[&>div:first-child]:sr-only"
                            >
                              <FormSearchSelect
                                value={line.productId}
                                onChange={(v) => void onProductChange(line.key, v)}
                                options={productOptions}
                                placeholder="Select material…"
                                portal
                              />
                            </FormField>
                            <FormField label="Qty" required className="sm:[&>div:first-child]:sr-only">
                              <FormInput
                                type="number"
                                min={0.000001}
                                step="any"
                                value={line.quantity}
                                onChange={(e) => patchLine(line.key, { quantity: e.target.value })}
                              />
                            </FormField>
                            <div className="flex justify-end">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-9 text-muted-foreground hover:text-destructive"
                                disabled={lines.length === 1}
                                aria-label="Remove material"
                                onClick={() =>
                                  setLines((rows) => rows.filter((row) => row.key !== line.key))
                                }
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Attachment
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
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
                      onChange={(e) => {
                        const files = e.target.files;
                        if (!files?.length) return;
                        setPendingFiles((prev) =>
                          [...prev, ...Array.from(files)].slice(0, 10),
                        );
                        e.target.value = '';
                      }}
                    />
                  </div>
                  {pendingFiles.length ? (
                    <ul className="space-y-2">
                      {pendingFiles.map((file, index) => (
                        <li
                          key={`${file.name}-${index}`}
                          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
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
                            aria-label="Remove attachment"
                            onClick={() =>
                              setPendingFiles((prev) => prev.filter((_, i) => i !== index))
                            }
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                      Optional invoice or bill copy (PDF, image, Excel…).
                    </p>
                  )}
                </section>
              </>
            )}
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-muted/20 px-5 py-3.5 sm:px-6">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="add-purchase-form" disabled={saving || loading || !supplierId}>
              {saving ? 'Saving…' : 'Create purchase'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
