import { z } from 'zod';

const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD');

const ymdOptional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
  .nullable()
  .optional();

/** Where the person sits in the hire → permanent journey. */
export const employeeCareerTrackSchema = z.enum([
  'probation',
  'intern',
  'trainee',
  'permanent',
  'contract',
]);
export type EmployeeCareerTrack = z.infer<typeof employeeCareerTrackSchema>;

export const employeeCareerEventKindSchema = z.enum([
  'track_set',
  'track_extended',
  'made_permanent',
  'promotion_scheduled',
  'promotion_completed',
  'designation_changed',
  'note',
]);
export type EmployeeCareerEventKind = z.infer<
  typeof employeeCareerEventKindSchema
>;

export const employeeCareerEventSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  kind: employeeCareerEventKindSchema,
  effectiveDate: z.string(),
  previousTrack: employeeCareerTrackSchema.nullable().optional(),
  nextTrack: employeeCareerTrackSchema.nullable().optional(),
  previousDate: z.string().nullable().optional(),
  nextDate: z.string().nullable().optional(),
  previousDesignation: z.string().nullable().optional(),
  nextDesignation: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  createdByUserId: z.string().nullable().optional(),
  createdByName: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type EmployeeCareerEvent = z.infer<typeof employeeCareerEventSchema>;

/** Set / change career track + when it ends (permanent date, contract end, etc.). */
export const setEmployeeCareerTrackPayloadSchema = z.object({
  track: employeeCareerTrackSchema,
  /** YYYY-MM-DD — when probation/intern/trainee ends or contract ends. Null for permanent. */
  endsOn: ymdOptional,
  /** Days before endsOn to notify HR (default 14). */
  remindDaysBefore: z.number().int().min(1).max(180).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  effectiveDate: ymd.optional(),
});
export type SetEmployeeCareerTrackPayload = z.infer<
  typeof setEmployeeCareerTrackPayloadSchema
>;

/** Push the track end date further (extend probation / intern / trainee). */
export const extendEmployeeCareerTrackPayloadSchema = z.object({
  endsOn: ymd,
  remindDaysBefore: z.number().int().min(1).max(180).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type ExtendEmployeeCareerTrackPayload = z.infer<
  typeof extendEmployeeCareerTrackPayloadSchema
>;

/** Schedule or clear the next promotion review date. */
export const setEmployeePromotionReviewPayloadSchema = z.object({
  nextPromotionOn: ymdOptional,
  /** Days before nextPromotionOn to notify HR (default 30). */
  remindDaysBefore: z.number().int().min(1).max(180).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type SetEmployeePromotionReviewPayload = z.infer<
  typeof setEmployeePromotionReviewPayloadSchema
>;

/** Record that a promotion happened (updates designation + clears/reschedules next review). */
export const completeEmployeePromotionPayloadSchema = z.object({
  effectiveDate: ymd,
  newDesignation: z.string().trim().min(1).max(80),
  /** Optional next review after this promotion. */
  nextPromotionOn: ymdOptional,
  remindDaysBefore: z.number().int().min(1).max(180).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type CompleteEmployeePromotionPayload = z.infer<
  typeof completeEmployeePromotionPayloadSchema
>;

export const makeEmployeePermanentPayloadSchema = z.object({
  effectiveDate: ymd.optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type MakeEmployeePermanentPayload = z.infer<
  typeof makeEmployeePermanentPayloadSchema
>;

export const employeeCareerDueItemSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  kind: z.enum(['track_end', 'promotion_review']),
  dueOn: z.string(),
  daysRemaining: z.number().int(),
  track: employeeCareerTrackSchema.nullable().optional(),
  designation: z.string().nullable().optional(),
});
export type EmployeeCareerDueItem = z.infer<typeof employeeCareerDueItemSchema>;

export const employeeCareerDueQueueSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(employeeCareerDueItemSchema),
});
export type EmployeeCareerDueQueue = z.infer<
  typeof employeeCareerDueQueueSchema
>;
