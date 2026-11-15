import { z } from 'zod';

/** Line key for comparing original inbound cart vs current cart. */
export function orderLineMatchKey(line: {
  productId?: string | null;
  variantId?: string | null;
  sku?: string | null;
}): string {
  if (line.variantId) return `v:${line.variantId}`;
  if (line.productId) return `p:${line.productId}`;
  const sku = line.sku?.trim().toLowerCase();
  return sku ? `s:${sku}` : '';
}

export const inboundOriginalSnapshotSchema = z.object({
  amount: z.number(),
  lines: z.array(
    z.object({
      productId: z.string().nullable().optional(),
      variantId: z.string().nullable().optional(),
      sku: z.string().nullable().optional(),
      quantity: z.number().optional(),
      productName: z.string().optional(),
    }),
  ),
});

export type InboundOriginalSnapshot = z.infer<
  typeof inboundOriginalSnapshotSchema
>;

export const orderIncentiveFlagsSchema = z.object({
  crossSell: z.boolean().optional(),
  upsell: z.boolean().optional(),
  originalAmount: z.number().optional(),
  currentAmount: z.number().optional(),
});

export type OrderIncentiveFlags = z.infer<typeof orderIncentiveFlagsSchema>;

export type DeriveIncentiveFlagsInput = {
  source?: string | null;
  snapshot?: unknown;
  nextLines: Array<{
    productId?: string | null;
    variantId?: string | null;
    sku?: string | null;
    quantity: number;
    unitPrice?: number;
    productName?: string;
  }>;
  nextAmount: number;
};

/**
 * Cross-sell = new product/variant vs customer-submit snapshot.
 * Upsell = same product qty increased (not a brand-new line).
 * Only when current amount > original amount (website/ecommerce).
 */
export function deriveInboundIncentiveFlags(
  input: DeriveIncentiveFlagsInput,
): OrderIncentiveFlags | null {
  const source = (input.source || '').toLowerCase();
  if (source !== 'website' && source !== 'ecommerce') return null;

  const parsed = inboundOriginalSnapshotSchema.safeParse(input.snapshot);
  if (!parsed.success) return null;
  const snap = parsed.data;
  const originalAmount = Number(snap.amount ?? 0);
  if (!(input.nextAmount > originalAmount)) {
    return {
      crossSell: false,
      upsell: false,
      originalAmount,
      currentAmount: input.nextAmount,
    };
  }

  const originalMap = new Map<string, number>();
  for (const line of snap.lines) {
    const key = orderLineMatchKey(line);
    if (!key) continue;
    originalMap.set(
      key,
      (originalMap.get(key) ?? 0) + Math.max(0, Number(line.quantity ?? 0)),
    );
  }

  let crossSell = false;
  let upsell = false;
  for (const line of input.nextLines) {
    const key = orderLineMatchKey(line);
    if (!key) continue;
    const qty = Math.max(0, Number(line.quantity ?? 0));
    const originalQty = originalMap.get(key) ?? 0;
    if (originalQty === 0 && qty > 0) {
      crossSell = true;
      continue;
    }
    if (originalQty > 0 && qty > originalQty) {
      upsell = true;
    }
  }

  return {
    crossSell,
    upsell,
    originalAmount,
    currentAmount: input.nextAmount,
  };
}

/** Live preview label for agents editing products before save. */
export function describeIncentivePreview(
  flags: OrderIncentiveFlags | null | undefined,
): 'cross_sell' | 'upsell' | 'both' | 'none' {
  if (!flags) return 'none';
  if (flags.crossSell && flags.upsell) return 'both';
  if (flags.crossSell) return 'cross_sell';
  if (flags.upsell) return 'upsell';
  return 'none';
}

/** Event-level KPI credits (actor attribution). */
export const incentiveEventCreditSchema = z.object({
  userId: z.string().nullable().optional(),
  agentName: z.string(),
  at: z.string(),
  kind: z.enum(['order', 'cross_sell', 'upsell', 'recovery']),
  /** Org Team at credit time (survives later team leave/join). */
  teamId: z.string().nullable().optional(),
  teamName: z.string().nullable().optional(),
});

export type IncentiveEventCredit = z.infer<typeof incentiveEventCreditSchema>;

/** Compact employee touch for list column. */
export const orderEmployeeTouchSchema = z.object({
  userId: z.string().nullable().optional(),
  name: z.string(),
  roles: z.array(
    z.enum(['assignee', 'logistic', 'credit', 'actor', 'cross_sell', 'upsell', 'recovery']),
  ),
  /** Best-known org team for this person on the order. */
  teamId: z.string().nullable().optional(),
  teamName: z.string().nullable().optional(),
});

export type OrderEmployeeTouch = z.infer<typeof orderEmployeeTouchSchema>;
