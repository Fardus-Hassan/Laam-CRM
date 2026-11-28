import { z } from 'zod';

export const staffPresenceStatusSchema = z.enum(['online', 'away', 'offline']);
export type StaffPresenceStatus = z.infer<typeof staffPresenceStatusSchema>;

export const staffPresenceSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  roleLabel: z.string(),
  employeeCode: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  /** online = working in front. away = tab open but idle or in another tab. */
  status: staffPresenceStatusSchema,
  online: z.boolean(),
  lastSeenAt: z.string().nullable(),
});
export type StaffPresence = z.infer<typeof staffPresenceSchema>;
