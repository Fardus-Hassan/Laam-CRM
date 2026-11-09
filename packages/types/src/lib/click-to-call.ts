import { z } from 'zod';

export const clickToCallSettingsSchema = z.object({
  enabled: z.boolean(),
  hasCredentials: z.boolean(),
  clickToCallUrlMasked: z.string().nullable(),
  hangupUrlMasked: z.string().nullable(),
  /** Org fallback only — preferred source is each user's dialerAgentEmail. */
  agentEmailMasked: z.string().nullable(),
  hasAuthorization: z.boolean(),
  /** Logged-in user's dialer agent email (unmasked for self-edit). */
  myDialerAgentEmail: z.string().nullable(),
  lastCalledAt: z.string().nullable(),
  lastError: z.string().nullable(),
  updatedAt: z.string(),
});
export type ClickToCallSettings = z.infer<typeof clickToCallSettingsSchema>;

export const upsertClickToCallPayloadSchema = z.object({
  enabled: z.boolean().optional(),
  /** Full click-to-call URL. Leave blank to keep. */
  clickToCallUrl: z.string().url().optional(),
  /** Full hangup URL. Leave blank to keep. */
  hangupUrl: z.string().url().optional(),
  /** Org fallback agent email if the user has none set. Leave blank to keep. */
  agentEmail: z.string().email().optional(),
  /** Authorization header value. Leave blank to keep. */
  authorization: z.string().min(1).optional(),
});
export type UpsertClickToCallPayload = z.infer<
  typeof upsertClickToCallPayloadSchema
>;

export const updateMyDialerAgentEmailPayloadSchema = z.object({
  dialerAgentEmail: z.union([z.string().email(), z.literal('')]),
});
export type UpdateMyDialerAgentEmailPayload = z.infer<
  typeof updateMyDialerAgentEmailPayloadSchema
>;

export const clickToCallDialPayloadSchema = z.object({
  phoneNumber: z.string().trim().min(8).max(32),
  orderId: z.string().min(1).optional(),
});
export type ClickToCallDialPayload = z.infer<
  typeof clickToCallDialPayloadSchema
>;

export const clickToCallDialResultSchema = z.object({
  ok: z.boolean(),
  callingHistoryId: z.number().int().positive(),
  phoneNumber: z.string(),
  message: z.string().optional(),
});
export type ClickToCallDialResult = z.infer<typeof clickToCallDialResultSchema>;

export const clickToCallHangupResultSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
});
export type ClickToCallHangupResult = z.infer<
  typeof clickToCallHangupResultSchema
>;
