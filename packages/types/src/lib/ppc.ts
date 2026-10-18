import { z } from 'zod';

const yearMonth = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM');
const money = z.number().finite().min(0).max(10_000_000);

export const staffProductPurchaseStatusSchema = z.enum([
  'draft',
  'approved',
  'cancelled',
  'deducted',
]);
export type StaffProductPurchaseStatus = z.infer<
  typeof staffProductPurchaseStatusSchema
>;

export const staffProductPurchaseDiscountTypeSchema = z.enum([
  'flat',
  'percent',
]);
export type StaffProductPurchaseDiscountType = z.infer<
  typeof staffProductPurchaseDiscountTypeSchema
>;

export const staffProductPurchaseLineSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional().nullable(),
  productName: z.string().trim().min(1).max(200),
  variantLabel: z.string().trim().max(120).optional().nullable(),
  unitPriceBdt: money,
  qty: z.number().finite().min(0.001).max(100_000),
  discountType: staffProductPurchaseDiscountTypeSchema,
  discountValue: money,
  lineTotalBdt: money,
});
export type StaffProductPurchaseLine = z.infer<
  typeof staffProductPurchaseLineSchema
>;

export const staffProductPurchaseSchema = z.object({
  id: z.string(),
  organizationId: z.string().optional(),
  employeeId: z.string(),
  employeeName: z.string(),
  employeeCode: z.string().nullable().optional(),
  yearMonth: yearMonth,
  status: staffProductPurchaseStatusSchema,
  lines: z.array(staffProductPurchaseLineSchema),
  subtotalBdt: money,
  discountTotalBdt: money,
  totalBdt: money,
  notes: z.string().nullable().optional(),
  createdByUserId: z.string(),
  approvedByUserId: z.string().nullable().optional(),
  approvedAt: z.string().nullable().optional(),
  stockAdjusted: z.boolean().optional().default(false),
  /** Set on cancel when a draft payroll exists for the month */
  requiresPayrollRegenerate: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StaffProductPurchase = z.infer<typeof staffProductPurchaseSchema>;

export const createStaffProductPurchasePayloadSchema = z.object({
  employeeId: z.string().min(1),
  yearMonth: yearMonth,
  lines: z.array(staffProductPurchaseLineSchema).min(1).max(100),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CreateStaffProductPurchasePayload = z.infer<
  typeof createStaffProductPurchasePayloadSchema
>;

export const updateStaffProductPurchasePayloadSchema = z.object({
  employeeId: z.string().min(1).optional(),
  yearMonth: yearMonth.optional(),
  lines: z.array(staffProductPurchaseLineSchema).min(1).max(100).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type UpdateStaffProductPurchasePayload = z.infer<
  typeof updateStaffProductPurchasePayloadSchema
>;

export const listStaffProductPurchasesQuerySchema = z.object({
  yearMonth: yearMonth.optional(),
  employeeId: z.string().min(1).optional(),
  status: staffProductPurchaseStatusSchema.optional(),
  /** Employee name / code search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListStaffProductPurchasesQuery = z.infer<
  typeof listStaffProductPurchasesQuerySchema
>;

export const staffProductPurchaseListResultSchema = z.object({
  items: z.array(staffProductPurchaseSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type StaffProductPurchaseListResult = z.infer<
  typeof staffProductPurchaseListResultSchema
>;

export const staffPurchaseQueueItemSchema = z.object({
  id: z.string(),
  employeeName: z.string(),
  yearMonth: yearMonth,
  totalBdt: money,
  createdAt: z.string(),
});
export type StaffPurchaseQueueItem = z.infer<typeof staffPurchaseQueueItemSchema>;

export const staffPurchaseQueueSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
  items: z.array(staffPurchaseQueueItemSchema),
});
export type StaffPurchaseQueue = z.infer<typeof staffPurchaseQueueSchema>;

/** Compute line total from unit/qty/discount. */
export function calcStaffPurchaseLineTotal(input: {
  unitPriceBdt: number;
  qty: number;
  discountType: StaffProductPurchaseDiscountType;
  discountValue: number;
}): number {
  const gross = Math.max(0, input.unitPriceBdt) * Math.max(0, input.qty);
  const discount =
    input.discountType === 'percent'
      ? (gross * Math.min(100, Math.max(0, input.discountValue))) / 100
      : Math.max(0, input.discountValue);
  return Math.round((Math.max(0, gross - discount) + Number.EPSILON) * 100) / 100;
}
