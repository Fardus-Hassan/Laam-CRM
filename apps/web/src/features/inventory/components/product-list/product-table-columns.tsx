'use client';

import Link from 'next/link';
import type { InventoryProductListItem, ProductStatus } from '@laam/types';
import { MessageSquarePlus, Package } from 'lucide-react';
import Image from 'next/image';

import type { CrmColumnDef } from '@/components/data-table';
import { DataTableEmptyValue } from '@/components/data-table/cells';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FormSelect } from '@/components/form/form-select';
import {
  resolveProductCategoryLabel,
  PRODUCT_STATUS_LABELS,
} from '@/features/inventory/config/product-filters';
import { StockStatusBadge } from '@/features/inventory/components/shared/stock-status-badge';
import { formatCurrency } from '@/lib/format';

export const PRODUCT_TABLE_PINNED = {
  left: ['select', 'product'],
  right: [] as string[],
};

const STATUS_OPTIONS = (Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((value) => ({
  value,
  label: PRODUCT_STATUS_LABELS[value],
}));

export function buildProductTableColumns(options?: {
  onStatusChange?: (row: InventoryProductListItem, status: ProductStatus) => void;
  onDetailsClick?: (row: InventoryProductListItem) => void;
}): CrmColumnDef<InventoryProductListItem>[] {
  return [
    {
      id: 'product',
      header: 'Product',
      size: 240,
      meta: { label: 'Product', priority: 'primary', align: 'top' },
      cell: ({ row }) => (
        <div className="flex gap-2">
          <div className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-muted">
            {row.original.imageUrl ? (
              <Image
                src={row.original.imageUrl}
                alt={row.original.name}
                fill
                className="object-cover"
                sizes="40px"
                unoptimized={
                  row.original.imageUrl.startsWith('data:') ||
                  row.original.imageUrl.startsWith('/api/') ||
                  row.original.imageUrl.startsWith('http') ||
                  row.original.imageUrl.includes('localhost')
                }
              />
            ) : (
              <div className="flex size-full items-center justify-center">
                <Package className="size-4 text-muted-foreground" />
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <button
              type="button"
              className="text-left font-medium text-primary hover:underline"
              onClick={() => options?.onDetailsClick?.(row.original)}
            >
              {row.original.name}
            </button>
            <p className="font-mono text-[10px] text-muted-foreground">{row.original.sku}</p>
            <div className="flex flex-wrap gap-1">
              {row.original.brandName ? (
                <Badge variant="secondary" className="text-[10px]">
                  {row.original.brandName}
                </Badge>
              ) : null}
              <Badge variant="outline" className="text-[10px]">
                {row.original.categoryLabel ?? resolveProductCategoryLabel(row.original.category)}
              </Badge>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'stock',
      header: 'Stock (FG)',
      size: 180,
      meta: { label: 'Stock (FG)', priority: 'primary', align: 'top' },
      cell: ({ row }) => {
        const variants =
          row.original.variantStocks?.length > 0
            ? row.original.variantStocks
            : [
                {
                  id: row.original.primaryVariantId ?? row.original.id,
                  label: 'Total',
                  sku: row.original.sku,
                  stock: row.original.stock,
                },
              ];
        return (
          <div className="space-y-1.5">
            <ul className="space-y-1">
              {variants.map((variant) => (
                <li key={variant.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-muted-foreground" title={variant.label}>
                    {variant.label}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{variant.stock}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-1.5">
              <StockStatusBadge status={row.original.stockStatus} />
              {variants.length > 1 ? (
                <span className="text-[10px] text-muted-foreground">
                  Total {row.original.stock}
                </span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      id: 'price',
      header: 'Sale / cost',
      size: 130,
      meta: { label: 'Sale / cost', priority: 'primary', align: 'middle' },
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="font-medium">
            {row.original.salePriceMin === row.original.salePriceMax
              ? formatCurrency(row.original.salePriceMin)
              : `${formatCurrency(row.original.salePriceMin)} – ${formatCurrency(row.original.salePriceMax)}`}
          </p>
          <p className="text-muted-foreground">
            Cost{' '}
            {row.original.costPrice != null ? formatCurrency(row.original.costPrice) : '—'}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      size: 120,
      meta: { label: 'Status', priority: 'primary', align: 'middle' },
      cell: ({ row }) => (
        <FormSelect
          value={row.original.status}
          onChange={(value) => options?.onStatusChange?.(row.original, value as ProductStatus)}
          options={STATUS_OPTIONS}
          searchable={false}
          className="h-8 min-w-[100px] text-xs"
        />
      ),
    },
    {
      id: 'tags',
      header: 'Tags',
      size: 90,
      meta: { label: 'Tags', priority: 'secondary', align: 'middle' },
      cell: ({ row }) =>
        row.original.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {row.original.tags.map((tag) => (
              <Badge key={tag} variant="secondary" className="text-[10px]">
                {tag}
              </Badge>
            ))}
          </div>
        ) : (
          <DataTableEmptyValue />
        ),
    },
    {
      id: 'actions',
      header: 'Actions',
      size: 90,
      meta: { label: 'Actions', priority: 'primary', align: 'middle' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" asChild>
            <Link href={`/dashboard/inventory/products/${row.original.id}`}>View</Link>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => options?.onDetailsClick?.(row.original)}
          >
            <MessageSquarePlus className="size-3" />
            Quick
          </Button>
        </div>
      ),
    },
  ];
}
