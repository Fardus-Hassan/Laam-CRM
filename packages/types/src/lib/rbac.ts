import { z } from 'zod';
import { permissionSchema } from './permission-catalog.js';
import { dashboardTemplateSchema } from './dashboard-template.js';

/** Per-role order status / queue visibility. Unrestricted when `restricted` is false. */
export const orderAccessAclSchema = z.object({
  restricted: z.boolean().default(false),
  /** Order status slugs and/or queue page slugs (e.g. pending, processing, pendings). */
  allowedSlugs: z.array(z.string().min(1)).default([]),
  /** Only orders where the member is the sales or logistic assignee. */
  assignedOnly: z.boolean().optional(),
});

export type OrderAccessAcl = z.infer<typeof orderAccessAclSchema>;

export const UNRESTRICTED_ORDER_ACCESS: OrderAccessAcl = {
  restricted: false,
  allowedSlugs: [],
};

/** Per-role customer list visibility. */
export const customerAccessAclSchema = z.object({
  /** Only customers assigned to this member. */
  assignedOnly: z.boolean().default(false),
});

export type CustomerAccessAcl = z.infer<typeof customerAccessAclSchema>;

export const UNRESTRICTED_CUSTOMER_ACCESS: CustomerAccessAcl = {
  assignedOnly: false,
};

/**
 * Queue pages (e.g. pendings / Call confirm) and their child status slugs
 * (e.g. pending) are treated as the same inbox for ACL checks.
 */
const ORDER_ACCESS_ALIASES: Record<string, string[]> = {
  pendings: ['pending'],
  pending: ['pendings'],
};

export function canAccessOrderSlug(
  acl: OrderAccessAcl | null | undefined,
  slug: string | null | undefined,
): boolean {
  if (!slug) return true;
  if (!acl || !acl.restricted) return true;
  if (acl.allowedSlugs.includes(slug)) return true;
  const aliases = ORDER_ACCESS_ALIASES[slug];
  if (!aliases?.length) return false;
  return aliases.some((alias) => acl.allowedSlugs.includes(alias));
}

export const customRoleSchema = z.object({
  id: z.string().min(1),
  organizationId: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  permissions: z.array(permissionSchema),
  dashboardTemplate: dashboardTemplateSchema.optional(),
  orderAccess: orderAccessAclSchema.default(UNRESTRICTED_ORDER_ACCESS),
  customerAccess: customerAccessAclSchema.default(UNRESTRICTED_CUSTOMER_ACCESS),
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
