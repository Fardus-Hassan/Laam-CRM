'use client';

import * as React from 'react';
import {
  deriveInboundIncentiveFlags,
  describeIncentivePreview,
  type OrderDetail,
} from '@laam/types';
import { TrendingUp } from 'lucide-react';

import type { CreateOrderFormApi } from '@/features/orders/hooks/use-create-order-form';
import { calcCreateOrderTotals } from '@/features/orders/lib/create-order-calculations';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

export function OrderIncentiveLiveBanner({
  order,
  form,
}: {
  order: OrderDetail;
  form: CreateOrderFormApi;
}) {
  const preview = React.useMemo(() => {
    const snapshot = order.inboundOriginalSnapshot;
    if (!snapshot) return null;
    const source = (order.source || '').toLowerCase();
    if (source !== 'website' && source !== 'ecommerce') return null;

    const totals = calcCreateOrderTotals(form.state);
    const nextAmount = Math.max(
      0,
      totals.subtotal - totals.orderDiscount - totals.couponDiscount + form.state.shipping,
    );
    const flags = deriveInboundIncentiveFlags({
      source: order.source,
      snapshot,
      nextLines: form.state.lineItems.map((line) => ({
        productId: line.productId,
        variantId: line.variationId || null,
        sku: null,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        productName: line.productName,
      })),
      nextAmount,
    });
    const kind = describeIncentivePreview(flags);
    if (kind === 'none' || !flags) return null;
    return { flags, kind, nextAmount };
  }, [order.inboundOriginalSnapshot, order.source, form.state]);

  if (!preview) return null;

  const original = preview.flags.originalAmount ?? 0;
  const label =
    preview.kind === 'both'
      ? 'Cross-sell + Upsell'
      : preview.kind === 'cross_sell'
        ? 'Cross-sell'
        : 'Upsell';
  const detail =
    preview.kind === 'both'
      ? 'New product added and same-product qty/variant upgraded vs customer submit'
      : preview.kind === 'cross_sell'
        ? 'New product vs customer-submit cart'
        : 'Same product qty/variant upgraded vs customer-submit cart';

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-lg border border-emerald-500/30',
        'bg-emerald-500/10 px-3 py-2.5 text-emerald-950 dark:text-emerald-50',
      )}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-emerald-500/15">
        <TrendingUp className="size-4 text-emerald-700 dark:text-emerald-300" />
      </span>
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-semibold tracking-tight">{label} detected</p>
        <p className="text-xs text-emerald-900/80 dark:text-emerald-100/80">
          {detail}. Amount {formatCurrency(original)} →{' '}
          {formatCurrency(preview.nextAmount)}.
        </p>
      </div>
    </div>
  );
}
