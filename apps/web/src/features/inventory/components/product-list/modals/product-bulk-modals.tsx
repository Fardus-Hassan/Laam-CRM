'use client';

import * as React from 'react';

import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ProductBulkActionId } from '@/features/inventory/config/product-bulk-actions';
import {
  PRODUCT_STATUS_LABELS,
} from '@/features/inventory/config/product-filters';
import { useOrgCategoryOptions } from '@/features/settings/hooks/use-org-categories';
import type { InventoryApi } from '@/features/inventory/api/inventory-api';
import { useProductMutations } from '@/features/inventory/hooks/use-product-mutations';
import type { ProductStatus } from '@laam/types';

type ProductBulkModalState =
  | { type: 'set_status'; productIds: string[] }
  | { type: 'set_category'; productIds: string[] }
  | null;

export function bulkActionToModal(
  actionId: ProductBulkActionId,
  productIds: string[],
): ProductBulkModalState {
  if (actionId === 'set_status') return { type: 'set_status', productIds };
  if (actionId === 'set_category') return { type: 'set_category', productIds };
  return null;
}

const STATUS_OPTIONS = (Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((value) => ({
  value,
  label: PRODUCT_STATUS_LABELS[value],
}));

export function ProductBulkModals({
  state,
  onClose,
  onSuccess,
}: {
  state: ProductBulkModalState;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { bulkAction, isLoading } = useProductMutations();
  const categoryOptions = useOrgCategoryOptions('product', 'sellable');
  const [status, setStatus] = React.useState<ProductStatus>('active');
  const [category, setCategory] = React.useState('other');

  if (!state) return null;

  async function handleStatus() {
    if (state?.type !== 'set_status') return;
    await bulkAction({ productIds: state.productIds, status });
    onSuccess?.();
    onClose();
  }

  async function handleCategory() {
    if (state?.type !== 'set_category') return;
    await bulkAction({ productIds: state.productIds, category });
    onSuccess?.();
    onClose();
  }

  if (state.type === 'set_status') {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set status ({state.productIds.length})</DialogTitle>
          </DialogHeader>
          <FormField label="Status">
            <FormSearchSelect
              value={status}
              onChange={(v) => setStatus(v as ProductStatus)}
              options={STATUS_OPTIONS}
              searchable={false}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={isLoading} onClick={() => void handleStatus()}>Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  if (state.type === 'set_category') {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Set category ({state.productIds.length})</DialogTitle>
          </DialogHeader>
          <FormField label="Category">
            <FormSearchSelect
              value={category}
              onChange={(v) => setCategory(v)}
              options={categoryOptions}
              searchable={false}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={isLoading} onClick={() => void handleCategory()}>Update</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return null;
}

export function runProductBulkAction(
  actionId: ProductBulkActionId,
  productIds: string[],
  handlers: {
    openModal: (state: ProductBulkModalState) => void;
    bulkAction: (payload: Parameters<InventoryApi['bulkProductAction']>[0]) => Promise<void>;
    exportRows: () => void;
  },
) {
  if (actionId === 'export') {
    handlers.exportRows();
    return;
  }
  const modal = bulkActionToModal(actionId, productIds);
  if (modal) handlers.openModal(modal);
}
