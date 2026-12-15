'use client';

import * as React from 'react';
import {
  isPackagingCategorySlug,
  isRawMaterialCategorySlug,
  type CreateProductPayload,
} from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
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
import { ProductImageField } from '@/features/inventory/components/create-product-page';
import { useInventoryUnits } from '@/features/inventory/hooks/use-inventory-units';
import { orgCategoriesApi } from '@/features/settings/api/org-categories-api';

export type MaterialKind = 'raw_material' | 'packaging';

type AddMaterialDialogProps = {
  open: boolean;
  kind: MaterialKind;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
};

async function resolveMaterialCategory(kind: MaterialKind) {
  const pick = (cats: Awaited<ReturnType<typeof orgCategoriesApi.list>>) => {
    const bySlug = cats.find((c) => c.slug === kind);
    if (bySlug) return bySlug;
    return cats.find((c) =>
      kind === 'packaging'
        ? isPackagingCategorySlug(c.slug, c.label)
        : isRawMaterialCategorySlug(c.slug, c.label),
    );
  };

  const first = pick(await orgCategoriesApi.list('product'));
  if (first) return first;

  // Creates or restores soft-deleted default category (slug unique even when archived).
  try {
    return await orgCategoriesApi.upsert({
      kind: 'product',
      slug: kind,
      label: kind === 'packaging' ? 'Packaging' : 'Raw material',
      isActive: true,
      isSystem: true,
      sortOrder: kind === 'packaging' ? 2 : 1,
    });
  } catch {
    // Upsert raced/restored — list again for the live category.
    const again = pick(await orgCategoriesApi.list('product'));
    if (again) return again;
    throw new Error('Could not resolve RM/PM category. Check Settings → Categories.');
  }
}

/** SKU is derived from name — operators never type it. */
export function skuFromMaterialName(name: string, kind: MaterialKind): string {
  const prefix = kind === 'packaging' ? 'PM' : 'RM';
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${base || 'ITEM'}-${suffix}`;
}

export function AddMaterialDialog({
  open,
  kind,
  onOpenChange,
  onCreated,
}: AddMaterialDialogProps) {
  const { unitOptions, defaultCode } = useInventoryUnits();
  const [name, setName] = React.useState('');
  const [unitCode, setUnitCode] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);

  const title = kind === 'packaging' ? 'Add packaging (PM)' : 'Add raw material (RM)';
  const hint =
    'Name, unit, and optional image only. Stock quantity arrives when a purchase is approved.';

  React.useEffect(() => {
    if (!open) return;
    setName('');
    setUnitCode(kind === 'packaging' ? 'pcs' : 'kg');
    setImageUrl('');
    setPendingFile(null);
  }, [open, kind]);

  async function handleSave() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error('Name is required');
      return;
    }
    const uom = unitCode || defaultCode(kind === 'packaging' ? 'pcs' : 'kg');
    const sku = skuFromMaterialName(trimmedName, kind);
    setSaving(true);
    try {
      const category = await resolveMaterialCategory(kind);
      const payload: CreateProductPayload = {
        name: trimmedName,
        sku,
        category: category.slug,
        categoryId: category.id,
        status: 'active',
        reorderLevel: 5,
        imageUrl: imageUrl.startsWith('data:') ? undefined : imageUrl.trim() || undefined,
        variants: [
          {
            id: `new-${Date.now()}`,
            label: 'Default',
            sku: `${sku}-DEF`,
            salePrice: 0,
            costPrice: 0,
            stock: 0,
            reorderLevel: 5,
            baseUomCode: uom,
          },
        ],
      };
      const product = await inventoryApi.createProduct(payload);
      if (pendingFile) {
        await inventoryApi.uploadProductImage(product.id, pendingFile);
      }
      toast.success(
        kind === 'packaging' ? 'Packaging added to Store' : 'Raw material added to Store',
      );
      onOpenChange(false);
      onCreated?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not add material');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <FormField label="Name" required>
            <FormInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === 'packaging' ? 'Glass jar 500ml' : 'Raw honey bulk'}
            />
          </FormField>
          <FormField label="Unit" required>
            <FormSearchSelect
              value={unitCode}
              onChange={setUnitCode}
              options={unitOptions}
              placeholder="Select unit…"
            />
          </FormField>
          <FormField label="Product image">
            <ProductImageField
              imageUrl={imageUrl}
              onChange={setImageUrl}
              onFileChange={setPendingFile}
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : 'Add to Store'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
