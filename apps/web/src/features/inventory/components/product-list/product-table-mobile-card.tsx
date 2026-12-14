'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { InventoryProductListItem, ProductStatus } from '@laam/types';
import { Package } from 'lucide-react';

import type { CrmRowContext } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { FormSelect } from '@/components/form/form-select';
import {
  resolveProductCategoryLabel,
  PRODUCT_STATUS_LABELS,
} from '@/features/inventory/config/product-filters';
import { StockStatusBadge } from '@/features/inventory/components/shared/stock-status-badge';
import { formatCurrency } from '@/lib/format';

type ProductTableMobileCardProps = {
  row: InventoryProductListItem;
  ctx: CrmRowContext<InventoryProductListItem>;
  onStatusChange?: (row: InventoryProductListItem, status: ProductStatus) => void;
  onDetailsClick?: (row: InventoryProductListItem) => void;
};

const STATUS_OPTIONS = (Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((value) => ({
  value,
  label: PRODUCT_STATUS_LABELS[value],
}));

export function ProductTableMobileCard({
  row,
  ctx,
  onStatusChange,
}: ProductTableMobileCardProps) {
  return (
    <div className="divide-y divide-border/60">
      <header className="flex items-start gap-3 p-4">
        <Checkbox
          checked={ctx.isSelected}
          onCheckedChange={(value) => ctx.toggleSelected(Boolean(value))}
          aria-label={`Select ${row.name}`}
          className="mt-1"
        />
        <div className="relative size-12 shrink-0 overflow-hidden rounded-md border bg-muted">
          {row.imageUrl ? (
            <Image
              src={row.imageUrl}
              alt={row.name}
              fill
              className="object-cover"
              sizes="48px"
              unoptimized={
                row.imageUrl.startsWith('data:') ||
                row.imageUrl.startsWith('/api/') ||
                row.imageUrl.startsWith('http') ||
                row.imageUrl.includes('localhost')
              }
            />
          ) : (
            <div className="flex size-full items-center justify-center">
              <Package className="size-5 text-muted-foreground" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={`/dashboard/inventory/products/${row.id}`}
            className="text-base font-semibold text-primary hover:underline"
          >
            {row.name}
          </Link>
          <p className="font-mono text-xs text-muted-foreground">{row.sku}</p>
          <div className="flex flex-wrap gap-1">
            {row.brandName ? (
              <Badge variant="secondary" className="text-[10px]">
                {row.brandName}
              </Badge>
            ) : null}
            <Badge variant="outline" className="text-[10px]">
              {row.categoryLabel ?? resolveProductCategoryLabel(row.category)}
            </Badge>
            <StockStatusBadge status={row.stockStatus} />
          </div>
        </div>
      </header>

      <div className="space-y-3 px-4 py-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Stock (FG)</p>
            <p className="text-right text-xs text-muted-foreground">
              Sale {formatCurrency(row.salePriceMin)}
              {row.costPrice != null ? ` · Cost ${formatCurrency(row.costPrice)}` : ''}
            </p>
          </div>
          <ul className="space-y-1">
            {(row.variantStocks?.length
              ? row.variantStocks
              : [{ id: row.id, label: 'Total', sku: row.sku, stock: row.stock }]
            ).map((variant) => (
              <li key={variant.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-muted-foreground">{variant.label}</span>
                <span className="shrink-0 font-semibold tabular-nums">{variant.stock}</span>
              </li>
            ))}
          </ul>
          {row.variantStocks && row.variantStocks.length > 1 ? (
            <p className="text-[11px] text-muted-foreground">Total {row.stock}</p>
          ) : null}
        </div>
        <FormSelect
          value={row.status}
          onChange={(value) => onStatusChange?.(row, value as ProductStatus)}
          options={STATUS_OPTIONS}
          searchable={false}
        />
      </div>

      <footer className="px-4 py-3">
        <Button type="button" size="sm" className="h-7" asChild>
          <Link href={`/dashboard/inventory/products/${row.id}`}>View product</Link>
        </Button>
      </footer>
    </div>
  );
}
