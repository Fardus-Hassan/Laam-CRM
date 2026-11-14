'use client';

import * as React from 'react';
import Link from 'next/link';
import { Lock, Package } from 'lucide-react';
import type { OrderListProductPreview } from '@laam/types';

import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

function CourierEditLock() {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className="inline-flex size-4 items-center justify-center text-muted-foreground"
            aria-label="With courier, cannot edit"
          >
            <Lock className="size-3.5" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-[220px] text-xs">
          With the courier. This order can no longer be edited.
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ViewingLock({ viewerNames }: { viewerNames: string[] }) {
  const label =
    viewerNames.length === 0
      ? 'Someone is viewing this order'
      : viewerNames.length === 1
        ? `${viewerNames[0]} is viewing this order`
        : `${viewerNames.join(', ')} are viewing this order`;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className="inline-flex size-4 items-center justify-center text-amber-600 dark:text-amber-400"
            aria-label={label}
          >
            <Lock className="size-3.5" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-[240px] text-xs">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ProductThumb({ imageUrl, name }: { imageUrl?: string; name: string }) {
  const [failed, setFailed] = React.useState(false);

  if (!imageUrl || failed) {
    return (
      <div className="flex size-8 shrink-0 items-center justify-center rounded border border-border bg-muted text-muted-foreground">
        <Package className="size-3.5" />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={name}
      className="size-8 shrink-0 rounded border border-border object-cover"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function DataTableProductList({
  orderNumber,
  orderHref,
  products,
  className,
  maxItems = 2,
  compact = false,
  locked = false,
  viewingBy = [],
}: {
  orderNumber: string;
  orderHref: string;
  products: OrderListProductPreview[];
  className?: string;
  maxItems?: number;
  compact?: boolean;
  /** Courier already has this parcel, so the order can no longer be edited. */
  locked?: boolean;
  /** Soft lock — members currently on the order detail page. */
  viewingBy?: string[];
}) {
  const displayId = orderNumber.replace(/^ORD-/, '');
  const visible = products.slice(0, maxItems);
  const hiddenCount = Math.max(0, products.length - maxItems);

  return (
    <div className={cn(compact ? 'space-y-1' : 'space-y-1.5', className)}>
      <span className="inline-flex items-center gap-1">
        <Link
          href={orderHref}
          className="inline-flex items-center text-sm font-semibold text-primary hover:underline"
        >
          #{displayId}
        </Link>
        {viewingBy.length > 0 ? <ViewingLock viewerNames={viewingBy} /> : null}
        {locked ? <CourierEditLock /> : null}
      </span>
      <div className={cn('space-y-1', compact && 'space-y-0.5')}>
        {visible.map((product, index) => (
          <div
            key={`${product.name}-${index}`}
            className={cn('flex items-start', compact ? 'gap-1.5' : 'gap-2')}
          >
            <ProductThumb imageUrl={product.imageUrl} name={product.name} />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-xs leading-snug font-medium">{product.name}</p>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0">
                {product.variationLabel ? (
                  <span className="text-[10px] text-muted-foreground">{product.variationLabel}</span>
                ) : null}
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  ×{product.quantity ?? 1} · {formatCurrency(product.price)}
                </span>
                {product.sku && !compact ? (
                  <span className="text-[10px] text-muted-foreground/80">{product.sku}</span>
                ) : null}
                {!compact ? (
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto px-0 py-0 text-[10px]"
                  >
                    Stock
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ))}
        {hiddenCount > 0 ? (
          <p className="text-[10px] text-muted-foreground">+{hiddenCount} more</p>
        ) : null}
      </div>
    </div>
  );
}
