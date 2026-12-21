import { z } from 'zod';

export const bizmationImportModeSchema = z.enum(['auto', 'manual']);
export type BizmationImportMode = z.infer<typeof bizmationImportModeSchema>;

export const bizmationFieldMapSchema = z.object({
  customerName: z.string(),
  customerPhone: z.string(),
  customerEmail: z.string(),
  altMobile: z.string(),
  address: z.string(),
  area: z.string(),
  district: z.string(),
  note: z.string(),
  /** Maps into Order.notes (internal). */
  cancelReturnReason: z.string(),
  /** Maps into Order.courierNote. */
  trackingLink: z.string(),
  source: z.string(),
  status: z.string(),
  deliveryCharge: z.string(),
  discount: z.string(),
  grandTotal: z.string(),
  paidAmount: z.string(),
  createdAt: z.string(),
});
export type BizmationFieldMap = z.infer<typeof bizmationFieldMapSchema>;

export const DEFAULT_BIZMATION_FIELD_MAP: BizmationFieldMap = {
  customerName: 'customer.name',
  customerPhone: 'customer.mobile',
  customerEmail: 'customer.email',
  altMobile: 'customer.alternative_mobile',
  address: 'shipping.address',
  area: 'shipping.area',
  district: 'shipping.state',
  note: 'note',
  cancelReturnReason: 'cancel_return_reason',
  trackingLink: 'courier.tracking_link',
  source: 'source',
  status: 'status',
  deliveryCharge: 'amounts.shipping_charge',
  discount: 'amounts.discount',
  grandTotal: 'amounts.grand_total',
  paidAmount: 'amounts.paid_amount',
  createdAt: 'created_at',
};

export const DEFAULT_BIZMATION_STATUS_MAP: Record<string, string> = {
  Pending: 'pending',
  'Pending 2': 'pending',
  'Pending 3': 'pending',
  'Pending Recheck': 'pending',
  Confirmed: 'confirmed',
  'Confirmed 2': 'confirmed',
  Processing: 'processing',
  'Processing 2': 'processing',
  Hold: 'hold',
  'In Courier': 'in_courier',
  Delivered: 'delivered',
  Completed: 'completed',
  Canceled: 'cancelled',
  Returned: 'returned',
  'Pending Return': 'pending_return',
  'RTS Pathao': 'rts_pathao',
  'RTS Carrybee': 'rts_carrybee',
  Damage: 'returned',
  'Hand Delivery': 'in_courier',
  'Hand Delivery Completed': 'delivered',
  Others: 'pending',
  'Others 2': 'pending',
  Special: 'pending',
  'Special 2': 'pending',
  Convert: 'confirmed',
  'Convert 2': 'confirmed',
  'Unreachable Call': 'no_response',
};

/** Maps a Bizmation line (product + variation) onto a Laam catalog product/variant. */
export const bizmationProductMapEntrySchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().nullable().optional(),
});
export type BizmationProductMapEntry = z.infer<typeof bizmationProductMapEntrySchema>;

export const bizmationProductMapSchema = z.record(z.string(), bizmationProductMapEntrySchema);
export type BizmationProductMap = z.infer<typeof bizmationProductMapSchema>;

/** Stable key from Bizmation product_id + variation_id. */
export function bizmationProductKey(
  productId: string | number | null | undefined,
  variationId: string | number | null | undefined,
): string {
  const p = productId == null || productId === '' ? '0' : String(productId);
  const v = variationId == null || variationId === '' ? '0' : String(variationId);
  return `p:${p}:v:${v}`;
}

/** Fallback key when Bizmation ids are missing — normalized title + variation label. */
export function bizmationProductNameKey(
  title: string | null | undefined,
  variation: string | null | undefined,
): string {
  const t = (title ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const v = (variation ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `n:${t}|${v}`;
}
