import { z } from 'zod';

/** Soft-deleted rows stay restorible for this many days, then are purged. */
export const RECYCLE_BIN_RETENTION_DAYS = 30;

export const recycleEntityTypeSchema = z.enum([
  'order',
  'customer',
  'product',
  'brand',
  'category',
  'lead',
  'contact',
]);
export type RecycleEntityType = z.infer<typeof recycleEntityTypeSchema>;

export const recycleBinItemSchema = z.object({
  id: z.string(),
  entityType: recycleEntityTypeSchema,
  entityId: z.string(),
  title: z.string(),
  subtitle: z.string().optional(),
  deletedBy: z.string(),
  deletedAt: z.string(),
  purgeAt: z.string(),
});
export type RecycleBinItem = z.infer<typeof recycleBinItemSchema>;

export const recycleListQuerySchema = z.object({
  entityType: recycleEntityTypeSchema.optional(),
  search: z.string().optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(100).optional(),
});
export type RecycleListQuery = z.infer<typeof recycleListQuerySchema>;

export const recycleListResponseSchema = z.object({
  items: z.array(recycleBinItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});
export type RecycleListResponse = z.infer<typeof recycleListResponseSchema>;

export const recycleBulkIdsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
});
export type RecycleBulkIds = z.infer<typeof recycleBulkIdsSchema>;
