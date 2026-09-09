import { z } from 'zod';
import { permissionSchema } from './permission-catalog.js';
import { dashboardTemplateSchema } from './dashboard-template.js';

/** Per-role order status / queue visibility. Unrestricted when `restricted` is false. */
export const orderAccessAclSchema = z.object({
  restricted: z.boolean().default(false),
  /** Order status slugs and/or queue page slugs (e.g. pending, processing, pendings). */
  allowedSlugs: z.array(z.string().min(1)).default([]),
});

export type OrderAccessAcl = z.infer<typeof orderAccessAclSchema>;

export const UNRESTRICTED_ORDER_ACCESS: OrderAccessAcl = {
  restricted: false,
  allowedSlugs: [],
};

export function canAccessOrderSlug(
  acl: OrderAccessAcl | null | undefined,
  slug: string | null | undefined,
): boolean {
  if (!slug) return true;
  if (!acl || !acl.restricted) return true;
  return acl.allowedSlugs.includes(slug);
}

export const customRoleSchema = z.object({
  id: z.string().min(1),
  organizationId: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  permissions: z.array(permissionSchema),
  dashboardTemplate: dashboardTemplateSchema.optional(),
  orderAccess: orderAccessAclSchema.default(UNRESTRICTED_ORDER_ACCESS),
  isSystem: z.boolean().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type CustomRole = z.infer<typeof customRoleSchema>;

export const permissionPresetSchema = z.object({
  id: z.string(),
  organizationId: z.string().uuid().optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  permissions: z.array(permissionSchema),
  dashboardTemplate: dashboardTemplateSchema.optional(),
  isSystem: z.boolean().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type PermissionPreset = z.infer<typeof permissionPresetSchema>;

export const userAclSchema = z.object({
  customRoleId: z.string().min(1).optional(),
  permissionGrants: z.array(permissionSchema).default([]),
  permissionDenies: z.array(permissionSchema).default([]),
});

export type UserAcl = z.infer<typeof userAclSchema>;
