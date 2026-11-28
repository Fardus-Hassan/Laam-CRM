import { z } from 'zod';

import { userRoleSchema } from './roles.js';

export const globalAlertKindSchema = z.enum(['alert', 'notice']);
export type GlobalAlertKind = z.infer<typeof globalAlertKindSchema>;

/** self: each person closes only their screen. locked: no one can close it.
 *  publisher: closing it removes it for everyone. */
export const globalAlertDismissModeSchema = z.enum(['self', 'locked', 'publisher']);
export type GlobalAlertDismissMode = z.infer<typeof globalAlertDismissModeSchema>;

export const globalAlertAttachmentSchema = z.object({
  url: z.string().min(1).max(2000),
  name: z.string().min(1).max(240),
  kind: z.enum(['image', 'file']),
});
export type GlobalAlertAttachment = z.infer<typeof globalAlertAttachmentSchema>;

export const globalAlertSchema = z.object({
  id: z.string(),
  kind: globalAlertKindSchema,
  title: z.string(),
  bodyHtml: z.string(),
  dismissMode: globalAlertDismissModeSchema,
  endsAt: z.string().nullable(),
  createdAt: z.string(),
  createdByName: z.string(),
  attachments: z.array(globalAlertAttachmentSchema),
  /** True when the signed-in user is allowed to end this alert for everyone. */
  canEndForEveryone: z.boolean(),
});
export type GlobalAlert = z.infer<typeof globalAlertSchema>;

/** Empty picks plus everyone=true means the whole company. Otherwise anyone
 *  who matches a team, role, built-in role, or person sees it. */
export const globalAlertAudienceSchema = z.object({
  everyone: z.boolean().default(true),
  teamIds: z.array(z.string().uuid()).max(50).default([]),
  roleIds: z.array(z.string().uuid()).max(50).default([]),
  systemRoles: z.array(userRoleSchema).max(12).default([]),
  userIds: z.array(z.string().uuid()).max(200).default([]),
});
export type GlobalAlertAudience = z.infer<typeof globalAlertAudienceSchema>;

export const createGlobalAlertPayloadSchema = z.object({
  kind: globalAlertKindSchema,
  title: z.string().trim().min(1).max(160),
  bodyHtml: z.string().trim().min(1).max(20000),
  dismissMode: globalAlertDismissModeSchema,
  /** Minutes until it closes itself. Omit or 0 for no timer. */
  durationMinutes: z.number().int().min(0).max(24 * 60).optional(),
  attachments: z.array(globalAlertAttachmentSchema).max(12).default([]),
  audience: globalAlertAudienceSchema.optional(),
});
export type CreateGlobalAlertPayload = z.infer<typeof createGlobalAlertPayloadSchema>;

export const globalAlertAudienceOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().optional(),
});

export const globalAlertAudienceOptionsSchema = z.object({
  teams: z.array(globalAlertAudienceOptionSchema),
  roles: z.array(globalAlertAudienceOptionSchema),
  systemRoles: z.array(globalAlertAudienceOptionSchema),
  members: z.array(globalAlertAudienceOptionSchema),
});
export type GlobalAlertAudienceOptions = z.infer<typeof globalAlertAudienceOptionsSchema>;

export const globalAlertLiveSchema = z.object({
  id: z.string(),
  kind: globalAlertKindSchema,
  title: z.string(),
  dismissMode: globalAlertDismissModeSchema,
  endsAt: z.string().nullable(),
  createdAt: z.string(),
  createdByName: z.string(),
  audienceLabel: z.string(),
});
export type GlobalAlertLive = z.infer<typeof globalAlertLiveSchema>;

/** A message kept for later. The timer is chosen when it is run. */
export const globalAlertTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: globalAlertKindSchema,
  title: z.string(),
  bodyHtml: z.string(),
  dismissMode: globalAlertDismissModeSchema,
  attachments: z.array(globalAlertAttachmentSchema),
  audience: globalAlertAudienceSchema,
  audienceLabel: z.string(),
  createdAt: z.string(),
});
export type GlobalAlertTemplate = z.infer<typeof globalAlertTemplateSchema>;

export const saveGlobalAlertTemplateSchema = createGlobalAlertPayloadSchema
  .omit({ durationMinutes: true })
  .extend({
    name: z.string().trim().min(1).max(80),
  });
export type SaveGlobalAlertTemplatePayload = z.infer<typeof saveGlobalAlertTemplateSchema>;

export const runGlobalAlertTemplateSchema = z.object({
  durationMinutes: z.number().int().min(0).max(24 * 60).optional(),
});
export type RunGlobalAlertTemplatePayload = z.infer<typeof runGlobalAlertTemplateSchema>;
