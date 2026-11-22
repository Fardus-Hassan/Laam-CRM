import { z } from 'zod';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const hrAttendanceStatusSchema = z.object({
  date: ymd,
  present: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  earlyLeave: z.number().int().nonnegative(),
  onLeave: z.number().int().nonnegative(),
  /** Approved late-considerations covering this date. */
  lateConsidered: z.number().int().nonnegative(),
  /** Leave requests still waiting (manager + HR). */
  leavePending: z.number().int().nonnegative(),
  /** Late-consider requests still waiting. */
  lateConsiderPending: z.number().int().nonnegative(),
  /** Punch correction requests still waiting. */
  correctionPending: z.number().int().nonnegative(),
  expected: z.number().int().nonnegative(),
});
export type HrAttendanceStatus = z.infer<typeof hrAttendanceStatusSchema>;

export const hrAttendanceTrendPointSchema = z.object({
  date: ymd,
  label: z.string(),
  present: z.number().int().nonnegative(),
  absent: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  leave: z.number().int().nonnegative(),
  duty: z.number().int().nonnegative(),
  /** Present / duty × 100 (0 when duty is 0). */
  presentRate: z.number().nonnegative(),
  absentRate: z.number().nonnegative(),
  lateRate: z.number().nonnegative(),
});
export type HrAttendanceTrendPoint = z.infer<typeof hrAttendanceTrendPointSchema>;

export const hrAttendanceTrendSchema = z.object({
  from: ymd,
  to: ymd,
  points: z.array(hrAttendanceTrendPointSchema),
  totals: z.object({
    present: z.number().int().nonnegative(),
    absent: z.number().int().nonnegative(),
    late: z.number().int().nonnegative(),
    leave: z.number().int().nonnegative(),
    duty: z.number().int().nonnegative(),
  }),
  sample: z.boolean().optional(),
});
export type HrAttendanceTrend = z.infer<typeof hrAttendanceTrendSchema>;

export const hrRequestKindSchema = z.enum([
  'leave',
  'late_consider',
  'correction',
  'manual_punch',
]);
export type HrRequestKind = z.infer<typeof hrRequestKindSchema>;

export const hrRequestActivityItemSchema = z.object({
  id: z.string(),
  kind: hrRequestKindSchema,
  kindLabel: z.string(),
  employeeId: z.string().nullable(),
  employeeName: z.string(),
  summary: z.string(),
  /** Reason / remark for the view dialog (null when none). */
  detail: z.string().nullable().optional(),
  status: z.string(),
  createdAt: z.string(),
  href: z.string(),
});
export type HrRequestActivityItem = z.infer<typeof hrRequestActivityItemSchema>;

export const hrRequestSectionSchema = z.object({
  id: hrRequestKindSchema,
  label: z.string(),
  total: z.number().int().nonnegative(),
  href: z.string(),
  items: z.array(hrRequestActivityItemSchema),
});
export type HrRequestSection = z.infer<typeof hrRequestSectionSchema>;

export const hrRequestsOverviewSchema = z.object({
  from: ymd,
  to: ymd,
  sections: z.array(hrRequestSectionSchema),
  sample: z.boolean().optional(),
});
export type HrRequestsOverview = z.infer<typeof hrRequestsOverviewSchema>;

/** Combined payload for HR dashboard widgets (one round-trip). */
export const hrAttendanceDashboardSchema = z.object({
  status: hrAttendanceStatusSchema,
  trend: hrAttendanceTrendSchema,
  requests: hrRequestsOverviewSchema,
});
export type HrAttendanceDashboard = z.infer<typeof hrAttendanceDashboardSchema>;
