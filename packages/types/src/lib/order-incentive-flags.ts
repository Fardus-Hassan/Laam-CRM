import { z } from 'zod';

/** Exact line key (variant-aware) — used for inventory / line identity. */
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

/**
 * Product-level key for CS/US detection.
 * Same product, different variant (500gm → 1kg) counts as ONE product = upsell,
 * not cross-sell.
 */
export function orderProductMatchKey(line: {
  productId?: string | null;
  variantId?: string | null;
  sku?: string | null;
}): string {
  if (line.productId) return `p:${line.productId}`;
  if (line.variantId) return `v:${line.variantId}`;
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
 * Cross-sell = brand-new productId vs customer-submit snapshot.
 * Upsell = same product qty up, OR same product switched to a higher-value
 * variant (variant change alone is NOT cross-sell).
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

  const originalQtyByProduct = new Map<string, number>();
  const originalVariantsByProduct = new Map<string, Set<string>>();
  for (const line of snap.lines) {
    const key = orderProductMatchKey(line);
    if (!key) continue;
    const qty = Math.max(0, Number(line.quantity ?? 0));
    originalQtyByProduct.set(key, (originalQtyByProduct.get(key) ?? 0) + qty);
    const variants = originalVariantsByProduct.get(key) ?? new Set<string>();
    const variantKey = line.variantId?.trim() || orderLineMatchKey(line);
    if (variantKey) variants.add(variantKey);
    originalVariantsByProduct.set(key, variants);
  }

  const nextQtyByProduct = new Map<string, number>();
  const nextVariantsByProduct = new Map<string, Set<string>>();
  for (const line of input.nextLines) {
    const key = orderProductMatchKey(line);
    if (!key) continue;
    const qty = Math.max(0, Number(line.quantity ?? 0));
    nextQtyByProduct.set(key, (nextQtyByProduct.get(key) ?? 0) + qty);
    const variants = nextVariantsByProduct.get(key) ?? new Set<string>();
    const variantKey = line.variantId?.trim() || orderLineMatchKey(line);
    if (variantKey) variants.add(variantKey);
    nextVariantsByProduct.set(key, variants);
  }

  let crossSell = false;
  let upsell = false;
  for (const [key, qty] of nextQtyByProduct) {
    const originalQty = originalQtyByProduct.get(key) ?? 0;
    if (originalQty === 0 && qty > 0) {
      crossSell = true;
      continue;
    }
    if (qty > originalQty) {
      upsell = true;
      continue;
    }
    // Same product qty, but different variant(s) while order amount rose
    // (e.g. 500gm → 1kg) = upsell, not cross-sell.
    const originalVariants = originalVariantsByProduct.get(key) ?? new Set();
    const nextVariants = nextVariantsByProduct.get(key) ?? new Set();
    let variantChanged = false;
    for (const variant of nextVariants) {
      if (!originalVariants.has(variant)) {
        variantChanged = true;
        break;
      }
    }
    if (variantChanged || nextVariants.size !== originalVariants.size) {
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

/**
 * Order tag that Relationship survey structure members can set.
 * Setting this tag writes a `survey` event credit for KPI.
 */
export const SURVEY_COMPLETED_ORDER_TAG = 'Survey Completed';

export function isSurveyCompletedOrderTag(tag?: string | null): boolean {
  return (tag ?? '').trim().toLowerCase() === SURVEY_COMPLETED_ORDER_TAG.toLowerCase();
}

/** Event-level KPI credits (actor attribution). */
export const incentiveEventCreditSchema = z.object({
  userId: z.string().nullable().optional(),
  agentName: z.string(),
  at: z.string(),
  kind: z.enum(['order', 'cross_sell', 'upsell', 'recovery', 'survey']),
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
    z.enum([
      'assignee',
      'logistic',
      'credit',
      'actor',
      'cross_sell',
      'upsell',
      'recovery',
      'survey',
    ]),
  ),
  /** Best-known org team for this person on the order. */
  teamId: z.string().nullable().optional(),
  teamName: z.string().nullable().optional(),
});

export type OrderEmployeeTouch = z.infer<typeof orderEmployeeTouchSchema>;
