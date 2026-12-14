'use client';

import * as React from 'react';
import type { Warehouse } from '@laam/types';

import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { inventoryApi } from '@/features/inventory/api/inventory-api';

export type FulfillmentWarehouseChangeMeta = {
  /** Sole active warehouse auto-picked on first open — not a manual edit. */
  autoDefault?: boolean;
};

type FulfillmentWarehouseSelectProps = {
  value?: string;
  onChange: (
    warehouseId: string,
    meta?: FulfillmentWarehouseChangeMeta,
  ) => void;
  disabled?: boolean;
  required?: boolean;
  label?: string;
  hint?: string;
  className?: string;
  /**
   * Hide the picker (default true). Warehouse UI is retired — stock always uses
   * org default; this component still auto-selects default for callers that persist the id.
   */
  hideWhenSingle?: boolean;
};

export function FulfillmentWarehouseSelect({
  value = '',
  onChange,
  disabled,
  required = true,
  label = 'Fulfillment warehouse',
  hint = 'Stock will be cut from this warehouse on confirm / courier book.',
  className,
  hideWhenSingle = true,
}: FulfillmentWarehouseSelectProps) {
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const autoDefaultSent = React.useRef(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void inventoryApi
      .listWarehouses()
      .then((res) => {
        if (cancelled) return;
        const items = (res.items ?? []).filter((w) => w.isActive !== false);
        setWarehouses(items);
        if (!value && items.length > 0 && !autoDefaultSent.current) {
          const preferred =
            items.find((w) => w.isDefault) ?? items[0];
          if (preferred) {
            autoDefaultSent.current = true;
            onChange(preferred.id, { autoDefault: true });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setWarehouses([]);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  // Warehouse pickers are hidden — backend falls back to org default if unset.
  if (hideWhenSingle) {
    return null;
  }
  if (!loaded) {
    return null;
  }

  return (
    <FormField label={label} required={required} className={className} hint={hint}>
      <FormSearchSelect
        value={value}
        onChange={(warehouseId) => onChange(warehouseId)}
        options={warehouses.map((w) => ({
          value: w.id,
          label: w.isDefault ? `${w.name} (default)` : w.name,
        }))}
        placeholder={loading ? 'Loading warehouses…' : 'Select warehouse'}
        disabled={disabled || loading}
        searchable={warehouses.length > 6}
      />
    </FormField>
  );
}

/** Statuses that cut FG stock on enter — courier send only (not confirm). */
export const STOCK_CUT_STATUS_SET = new Set(['in_courier']);
