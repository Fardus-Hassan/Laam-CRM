import { z } from 'zod';

const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD');

const ymdOptional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
  .nullable()
  .optional();

export const employeeAssetCategorySchema = z.enum([
  'laptop',
  'phone',
  'sim',
  'id_card',
  'accessory',
  'other',
]);
export type EmployeeAssetCategory = z.infer<typeof employeeAssetCategorySchema>;

export const employeeAssetStatusSchema = z.enum([
  'assigned',
  'returned',
  'lost',
]);
export type EmployeeAssetStatus = z.infer<typeof employeeAssetStatusSchema>;

export const employeeAssetSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  name: z.string(),
  category: employeeAssetCategorySchema,
  serialNumber: z.string().nullable().optional(),
  assignedOn: z.string(),
  returnedOn: z.string().nullable().optional(),
  status: employeeAssetStatusSchema,
  notes: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EmployeeAsset = z.infer<typeof employeeAssetSchema>;

export const createEmployeeAssetPayloadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: employeeAssetCategorySchema.default('other'),
  serialNumber: z.string().trim().max(120).optional().nullable(),
  assignedOn: ymd,
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CreateEmployeeAssetPayload = z.infer<
  typeof createEmployeeAssetPayloadSchema
>;

export const updateEmployeeAssetPayloadSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: employeeAssetCategorySchema.optional(),
  serialNumber: z.string().trim().max(120).optional().nullable(),
  assignedOn: ymd.optional(),
  returnedOn: ymdOptional,
  status: employeeAssetStatusSchema.optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type UpdateEmployeeAssetPayload = z.infer<
  typeof updateEmployeeAssetPayloadSchema
>;
