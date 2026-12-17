import { z } from 'zod';
import { permissionSchema } from './permission-catalog.js';
import { dashboardTemplateSchema } from './dashboard-template.js';
import { organizationBrandingSchema } from './branding.js';
import { userRoleSchema } from './roles.js';

export const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  plan: z.string().min(1),
  slug: z.string().min(1),
  branding: organizationBrandingSchema.optional(),
});

export type Organization = z.infer<typeof organizationSchema>;

export const sessionUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  email: z.string().email(),
  role: userRoleSchema,
  organizationId: z.string().uuid(),
  avatarUrl: z.string().min(1).optional(),
  customRoleId: z.string().min(1).optional(),
  /** Display name of assigned custom/preset role (e.g. "Sales Head"). */
  customRoleName: z.string().min(1).optional(),
  dashboardTemplate: dashboardTemplateSchema.optional(),
  permissionGrants: z.array(permissionSchema).optional(),
  permissionDenies: z.array(permissionSchema).optional(),
  /** @deprecated Use permissionGrants */
  permissions: z.array(z.string()).optional(),
  /**
   * Effective order status/queue ACL from the user's custom role.
   * Missing / unrestricted = see all statuses (subject to `orders.view`).
   */
  orderAccess: z
    .object({
      restricted: z.boolean(),
      allowedSlugs: z.array(z.string()),
      assignedOnly: z.boolean().optional(),
    })
    .optional(),
  /**
   * Effective customer list ACL from the user's custom role.
   * Missing / assignedOnly false = see all customers (subject to `companies.view`).
   */
  customerAccess: z
    .object({
      assignedOnly: z.boolean(),
    })
    .optional(),
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

export const authSessionSchema = z.object({
  user: sessionUserSchema,
  organization: organizationSchema,
});

export type AuthSession = z.infer<typeof authSessionSchema>;
