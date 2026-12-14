'use client';

import * as React from 'react';
import type { InventoryProductListItem } from '@laam/types';
import { ArrowUpFromLine, Package, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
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
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

type IssueLine = {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  unit?: string;
  stock: number;
  /** Catalog / last purchase unit cost (৳). */
  costPrice: number;
  qty: string;
};

function lineTotal(qtyText: string, unitCost: number) {
  const qty = Number(qtyText);
  if (!Number.isFinite(qty) || qty <= 0 || unitCost <= 0) return 0;
  return Math.round(qty * unitCost * 100) / 100;
}

type IssueStoreMaterialsDialogProps = {
  open: boolean;
  materials: InventoryProductListItem[];
  kindLabel: string;
  onOpenChange: (open: boolean) => void;
  onIssued?: () => void;
};

export function IssueStoreMaterialsDialog({
  open,
  materials,
  kindLabel,
  onOpenChange,
  onIssued,
}: IssueStoreMaterialsDialogProps) {
  const [pickId, setPickId] = React.useState('');
  const [lines, setLines] = React.useState<IssueLine[]>([]);
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setPickId('');
      setLines([]);
      setNote('');
      setSaving(false);
    }
  }, [open]);

  const materialById = React.useMemo(() => {
    const map = new Map<string, InventoryProductListItem>();
    for (const m of materials) map.set(m.id, m);
    return map;
  }, [materials]);

  const pickOptions = React.useMemo(() => {
    const added = new Set(lines.map((l) => l.productId));
    return materials
      .filter((m) => m.stock > 0 && !added.has(m.id))
      .map((m) => {
        const unit = (m.primaryBaseUomCode ?? '').toUpperCase();
        const cost = m.costPrice != null && m.costPrice > 0 ? m.costPrice : 0;
        const costPart =
          cost > 0
            ? ` · ${formatCurrency(cost)}${unit ? `/${unit}` : ''}`
            : '';
        return {
          value: m.id,
          label: `${m.name} · ${m.stock}${unit ? ` ${unit}` : ''} on hand${costPart}`,
        };
      });
  }, [materials, lines]);

  const issueTotal = React.useMemo(
    () => lines.reduce((sum, line) => sum + lineTotal(line.qty, line.costPrice), 0),
    [lines],
  );

  const addMaterial = () => {
    if (!pickId) {
      toast.error(`Select a ${kindLabel.replace(/s$/, '')} first`);
      return;
    }
    const item = materialById.get(pickId);
    if (!item) {
      toast.error('Material not found');
      return;
    }
    if (lines.some((l) => l.productId === item.id)) {
      toast.error('Already added');
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        key: `${item.id}-${Date.now()}`,
        productId: item.id,
        variantId: item.primaryVariantId,
        name: item.name,
        unit: item.primaryBaseUomCode ?? undefined,
        stock: item.stock,
        costPrice: item.costPrice ?? 0,
        qty: '',
      },
    ]);
    setPickId('');
  };

  const onSubmit = async () => {
    if (!lines.length) {
      toast.error('Add at least one material');
      return;
    }

    const payloadLines: Array<{
      productId: string;
      variantId?: string;
      quantity: number;
      uomCode?: string;
      name: string;
    }> = [];

    for (const line of lines) {
      const quantity = Number(line.qty);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        toast.error(`Enter quantity for ${line.name}`);
        return;
      }
      if (quantity > line.stock) {
        toast.error(`${line.name}: only ${line.stock} on hand`);
        return;
      }
      payloadLines.push({
        productId: line.productId,
        variantId: line.variantId,
        quantity,
        uomCode: line.unit,
        name: line.name,
      });
    }

    setSaving(true);
    try {
      const result = await inventoryApi.issueStoreMaterials({
        lines: payloadLines.map(({ productId, variantId, quantity, uomCode }) => ({
          productId,
          variantId,
          quantity,
          uomCode,
        })),
        note: note.trim() || undefined,
      });
      toast.success(`Issued ${result.totalQty} units · ${result.issueNumber}`);
      onOpenChange(false);
      onIssued?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not issue materials');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(90vh,40rem)] max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 text-left">
          <DialogTitle>Issue to production</DialogTitle>
          <DialogDescription>
            Add materials one by one — stock moves to the Production floor. Unit cost and
            line totals use the last purchase / catalog cost.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-4">
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-end">
            <FormField label={`Select ${kindLabel}`} className="min-w-0 flex-1">
              <FormSearchSelect
                value={pickId}
                onChange={setPickId}
                options={pickOptions}
                placeholder={
                  pickOptions.length
                    ? `Choose ${kindLabel.replace(/s$/, '')}…`
                    : `No ${kindLabel} left to add`
                }
                disabled={!pickOptions.length}
              />
            </FormField>
            <Button
              type="button"
              variant="outline"
              className="shrink-0 sm:mb-0.5"
              onClick={addMaterial}
              disabled={!pickId}
            >
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>

          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto rounded-xl border">
            {!lines.length ? (
              <div className="flex h-full min-h-[8rem] flex-col items-center justify-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                <Package className="size-5 opacity-60" />
                Select a material and tap Add
              </div>
            ) : (
              <ul className="divide-y divide-border/50">
                {lines.map((line) => {
                  const unit = (line.unit ?? '').toUpperCase();
                  const total = lineTotal(line.qty, line.costPrice);
                  return (
                    <li
                      key={line.key}
                      className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{line.name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          On hand{' '}
                          <span className="tabular-nums font-medium text-foreground">
                            {line.stock}
                          </span>
                          {unit ? ` ${unit}` : ''}
                          {line.costPrice > 0 ? (
                            <>
                              {' '}
                              ·{' '}
                              <span className="tabular-nums font-medium text-foreground">
                                {formatCurrency(line.costPrice)}
                              </span>
                              {unit ? `/${unit}` : ''}
                            </>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400"> · No cost set</span>
                          )}
                        </div>
                      </div>
                      <FormInput
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        placeholder="Qty"
                        value={line.qty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row) =>
                              row.key === line.key ? { ...row, qty: e.target.value } : row,
                            ),
                          )
                        }
                        className="h-9 w-20 shrink-0 border-border/70 text-right tabular-nums shadow-none sm:w-24"
                        aria-label={`Issue qty for ${line.name}`}
                      />
                      {unit ? (
                        <span className="w-8 shrink-0 text-[11px] font-medium uppercase text-muted-foreground">
                          {unit}
                        </span>
                      ) : null}
                      <span className="hidden w-[4.75rem] shrink-0 text-right text-xs font-semibold tabular-nums sm:block">
                        {total > 0 ? formatCurrency(total) : '—'}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setLines((prev) => prev.filter((row) => row.key !== line.key))
                        }
                        aria-label={`Remove ${line.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <FormField label="Note (optional)" className="shrink-0">
            <FormTextarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Batch / floor / reason…"
              rows={2}
              className="resize-none border-border/70 shadow-none"
              maxLength={500}
            />
          </FormField>
        </div>

        <DialogFooter
          className={cn(
            'shrink-0 flex-col gap-3 border-t px-5 py-3 sm:flex-row sm:items-center sm:justify-between',
          )}
        >
          <div className="min-w-0 text-left text-sm">
            <p className="text-[11px] text-muted-foreground">Issue total at cost</p>
            <p className="font-semibold tabular-nums text-foreground">
              {issueTotal > 0 ? formatCurrency(issueTotal) : '—'}
            </p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void onSubmit()}
              disabled={saving || !lines.length}
            >
              <ArrowUpFromLine className="size-3.5" />
              {saving ? 'Issuing…' : 'Issue to production'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
