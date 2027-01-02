import { z } from 'zod';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const leaveRequestStatusSchema = z.enum([
  'pending_manager',
  'pending',
  'approved',
  'rejected',
  'cancelled',
]);
export type LeaveRequestStatus = z.infer<typeof leaveRequestStatusSchema>;

export const leaveDayPartSchema = z.enum(['full', 'am', 'pm']);
export type LeaveDayPart = z.infer<typeof leaveDayPartSchema>;

export const leaveTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string(),
  daysPerYear: z.number().int().nonnegative(),
  /** Unused days from prior year that roll into this entitlement (capped). */
  maxCarryForwardDays: z.number().int().nonnegative(),
  isPaid: z.boolean(),
  isActive: z.boolean(),
  /**
   * When false, employees cannot select this type when applying.
   * HR/manager can still assign it on review/edit (typical for LWP).
   */
  employeeVisible: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LeaveType = z.infer<typeof leaveTypeSchema>;

export const createLeaveTypePayloadSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/i, 'Use letters, numbers, _ or -'),
  daysPerYear: z.number().int().min(0).max(366),
  maxCarryForwardDays: z.number().int().min(0).max(366).optional(),
  isPaid: z.boolean().optional(),
  isActive: z.boolean().optional(),
  employeeVisible: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});
export type CreateLeaveTypePayload = z.infer<typeof createLeaveTypePayloadSchema>;

export const updateLeaveTypePayloadSchema = createLeaveTypePayloadSchema
  .omit({ code: true })
  .partial();
export type UpdateLeaveTypePayload = z.infer<typeof updateLeaveTypePayloadSchema>;

/** One slice of a leave request across leave types (e.g. 3 Sick + 2 LWP). */
export const leaveRequestAllocationSchema = z.object({
  leaveTypeId: z.string().min(1),
  leaveTypeName: z.string(),
  leaveTypeCode: z.string(),
  isPaid: z.boolean(),
  days: z.number().positive(),
  sortOrder: z.number().int().nonnegative(),
});
export type LeaveRequestAllocation = z.infer<
  typeof leaveRequestAllocationSchema
>;

export const leaveAllocationInputSchema = z.object({
  leaveTypeId: z.string().min(1),
  days: z.number().positive().max(366).multipleOf(0.5),
});
export type LeaveAllocationInput = z.infer<typeof leaveAllocationInputSchema>;

/** Org rule for LWP salary cut + live estimate helpers. */
export const leaveLwpSettingsSchema = z.object({
  /** Day-rate pool for LWP cut. */
  lwpDeductionBase: z.enum(['basic', 'gross']),
});
export type LeaveLwpSettings = z.infer<typeof leaveLwpSettingsSchema>;

export const updateLeaveLwpSettingsPayloadSchema = leaveLwpSettingsSchema;
export type UpdateLeaveLwpSettingsPayload = z.infer<
  typeof updateLeaveLwpSettingsPayloadSchema
>;

export const leaveLwpCutEstimateSchema = z.object({
  unpaidDays: z.number().nonnegative(),
  basis: z.enum(['basic', 'gross']),
  basicBdt: z.number().nonnegative(),
  allowancesBdt: z.number().nonnegative(),
  expectedWorkingDays: z.number().positive(),
  estimatedCutBdt: z.number().nonnegative(),
});
export type LeaveLwpCutEstimate = z.infer<typeof leaveLwpCutEstimateSchema>;

export const leaveBalanceSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  leaveTypeId: z.string(),
  leaveTypeName: z.string(),
  leaveTypeCode: z.string(),
  year: z.number().int(),
  entitledDays: z.number().nonnegative(),
  usedDays: z.number().nonnegative(),
  pendingDays: z.number().nonnegative(),
  remainingDays: z.number(),
  entitlementOverride: z.boolean(),
});
export type LeaveBalance = z.infer<typeof leaveBalanceSchema>;

export const listLeaveBalancesQuerySchema = z.object({
  employeeId: z.string().min(1).optional(),
  year: z.coerce.number().int().min(2000).max(2200).optional(),
  /** Employee / leave type name search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListLeaveBalancesQuery = z.infer<
  typeof listLeaveBalancesQuerySchema
>;

export const leaveBalanceListResultSchema = z.object({
  items: z.array(leaveBalanceSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type LeaveBalanceListResult = z.infer<
  typeof leaveBalanceListResultSchema
>;

/** Lightweight KPI for HR leave dashboard — no full balance dump. */
export const leaveBalancesSummarySchema = z.object({
  year: z.number().int(),
  remainingTotal: z.number(),
  balanceRows: z.number().int().nonnegative(),
});
export type LeaveBalancesSummary = z.infer<typeof leaveBalancesSummarySchema>;

export const updateLeaveBalanceEntitlementPayloadSchema = z.object({
  entitledDays: z.number().min(0).max(366),
});
export type UpdateLeaveBalanceEntitlementPayload = z.infer<
  typeof updateLeaveBalanceEntitlementPayloadSchema
>;

/** Floor / kiosk leave request (no CRM login). */
export const createPublicLeaveRequestPayloadSchema = z.object({
  devicePin: z.string().trim().min(1).max(40),
  /** Required when the employee record has an employeeCode set. */
  employeeCode: z.string().trim().max(60).optional().nullable(),
  leaveTypeId: z.string().min(1),
  fromDate: ymd,
  toDate: ymd,
  dayPart: leaveDayPartSchema.optional(),
  reason: z.string().trim().min(3).max(250),
});
export type CreatePublicLeaveRequestPayload = z.infer<
  typeof createPublicLeaveRequestPayloadSchema
>;

export const leaveReasonKindSchema = z.enum(['planned', 'unplanned']);
export type LeaveReasonKind = z.infer<typeof leaveReasonKindSchema>;

export const leaveRequestSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  /** Profile photo URL when the employee has one saved. */
  employeeImageUrl: z.string().nullable().optional(),
  devicePin: z.string(),
  employeeCode: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  designation: z.string().nullable().optional(),
  joiningDate: z.string().nullable().optional(),
  managerName: z.string().nullable().optional(),
  /** CRM user id of the employee's line manager (when assigned). */
  managerUserId: z.string().nullable().optional(),
  leaveTypeId: z.string(),
  leaveTypeName: z.string(),
  leaveTypeCode: z.string(),
  requestedByUserId: z.string(),
  fromDate: ymd,
  toDate: ymd,
  /** Set when the employee picked individual dates instead of one continuous block. */
  selectedDates: z.array(ymd).max(40).optional(),
  dayPart: leaveDayPartSchema,
  days: z.number().positive(),
  /** Frozen year→days map after approve; used on revoke. */
  daysByYear: z.record(z.string(), z.number()).nullable().optional(),
  reason: z.string(),
  reasonKind: leaveReasonKindSchema.optional(),
  lastLeaveTakenDate: z.string().nullable().optional(),
  handoverName: z.string().nullable().optional(),
  handoverDesignation: z.string().nullable().optional(),
  handoverMobile: z.string().nullable().optional(),
  leaveAddress: z.string().nullable().optional(),
  emergencyName: z.string().nullable().optional(),
  emergencyRelation: z.string().nullable().optional(),
  emergencyMobile: z.string().nullable().optional(),
  reportingRole: z.enum(['senior', 'manager', 'head']).nullable().optional(),
  recommendedDays: z.number().nonnegative().nullable().optional(),
  managerReviewerName: z.string().nullable().optional(),
  managerReviewerCode: z.string().nullable().optional(),
  managerReviewerDesignation: z.string().nullable().optional(),
  /**
   * Leave-without-pay (LWP) portion set on manager/HR review.
   * Only (days − withoutPayDays) is deducted from the leave-type balance.
   * Kept in sync with unpaid rows in `allocations`.
   */
  withoutPayDays: z.number().nonnegative().nullable().optional(),
  /** Computed: days charged to leave-type balance after LWP. */
  paidDays: z.number().nonnegative().optional(),
  /**
   * Day split across leave types (e.g. 3 Sick + 2 LWP).
   * When empty/missing, UI synthesizes from leaveType + withoutPayDays.
   */
  allocations: z.array(leaveRequestAllocationSchema).optional(),
  attachmentNames: z.array(z.string()),
  attachmentUrls: z.array(z.string()),
  status: leaveRequestStatusSchema,
  reviewNote: z.string().nullable(),
  reviewedByUserId: z.string().nullable(),
  /** Display name of the user who last reviewed (approve/reject). */
  reviewedByName: z.string().nullable().optional(),
  /** HR employee code of the reviewer when their CRM login is linked. */
  reviewedByEmployeeCode: z.string().nullable().optional(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LeaveRequest = z.infer<typeof leaveRequestSchema>;

/** Prefill payload for the digital leave application form. */
export const leaveApplicationContextSchema = z.object({
  linked: z.boolean(),
  today: ymd,
  employee: z
    .object({
      id: z.string(),
      name: z.string(),
      employeeCode: z.string().nullable(),
      department: z.string().nullable(),
      designation: z.string().nullable(),
      joiningDate: z.string().nullable(),
      managerUserId: z.string().nullable(),
      managerName: z.string().nullable(),
      managerDesignation: z.string().nullable().optional(),
      managerEmployeeCode: z.string().nullable().optional(),
      emergencyContactName: z.string().nullable(),
      emergencyContactPhone: z.string().nullable(),
      address: z.string().nullable(),
    })
    .nullable(),
  /** End date of the most recent approved leave (YYYY-MM-DD). */
  lastLeaveTakenDate: ymd.nullable(),
  /** When the employee last submitted any leave request (ISO), if any. */
  lastLeaveAppliedAt: z.string().nullable(),
  /**
   * Apply routing hint for UI copy.
   * manager_then_hr = active line manager → LM then HR.
   * hr_direct = no usable line manager → HR only.
   */
  approvalRoute: z.enum(['manager_then_hr', 'hr_direct']),
  /**
   * Weekdays that do not count as leave for this person (0=Sun … 6=Sat).
   * From their roster off days when set; otherwise the office weekend.
   * Day-specific HR roster overrides are still applied on the server.
   */
  restWeekdays: z.array(z.number().int().min(0).max(6)),
});
export type LeaveApplicationContext = z.infer<
  typeof leaveApplicationContextSchema
>;

export const listLeaveRequestsQuerySchema = z.object({
  status: z
    .union([
      leaveRequestStatusSchema,
      z.literal('all'),
      /** pending_manager + pending */
      z.literal('awaiting'),
      /** rejected + cancelled */
      z.literal('history'),
    ])
    .optional(),
  employeeId: z.string().min(1).optional(),
  /** Employee name / device pin / leave type search (server-side). */
  q: z.string().trim().max(120).optional(),
  /** Overlap window — requests touching [from, to] are returned. */
  from: ymd.optional(),
  to: ymd.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});

/** Working-day preview for picked leave dates (roster + holidays). */
export const previewLeaveDaysPayloadSchema = z.object({
  selectedDates: z.array(ymd).min(1).max(40),
  dayPart: z.enum(['full', 'am', 'pm']).optional(),
  employeeId: z.string().min(1).optional(),
});
export type PreviewLeaveDaysPayload = z.infer<
  typeof previewLeaveDaysPayloadSchema
>;

export const leaveDayOptionsQuerySchema = z.object({
  from: ymd,
  to: ymd,
  employeeId: z.string().min(1).optional(),
});
export type LeaveDayOptionsQuery = z.infer<typeof leaveDayOptionsQuerySchema>;

export const leaveDayOptionSchema = z.object({
  date: ymd,
  selectable: z.boolean(),
  reason: z.enum(['work', 'duty', 'off', 'holiday']),
});
export type LeaveDayOption = z.infer<typeof leaveDayOptionSchema>;

export const leaveDayOptionsResultSchema = z.object({
  from: ymd,
  to: ymd,
  days: z.array(leaveDayOptionSchema),
});
export type LeaveDayOptionsResult = z.infer<typeof leaveDayOptionsResultSchema>;

export const previewLeaveDaysResultSchema = z.object({
  days: z.number().nonnegative(),
  workingDates: z.array(ymd),
  skippedRestDates: z.array(ymd),
  skippedHolidayDates: z.array(ymd),
  restWeekdays: z.array(z.number().int().min(0).max(6)),
});
export type PreviewLeaveDaysResult = z.infer<
  typeof previewLeaveDaysResultSchema
>;
export type ListLeaveRequestsQuery = z.infer<
  typeof listLeaveRequestsQuerySchema
>;

export const leaveRequestListResultSchema = z.object({
  items: z.array(leaveRequestSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type LeaveRequestListResult = z.infer<
  typeof leaveRequestListResultSchema
>;

/** Compact HR / manager inbox for the dashboard — same ACL as listRequests. */
export const leaveInboxQueueItemSchema = z.object({
  id: z.string(),
  employeeName: z.string(),
  leaveTypeName: z.string(),
  fromDate: ymd,
  toDate: ymd,
  days: z.number().positive(),
  status: z.enum(['pending_manager', 'pending']),
  createdAt: z.string(),
  lastLeaveTakenDate: ymd.nullable().optional(),
});
export type LeaveInboxQueueItem = z.infer<typeof leaveInboxQueueItemSchema>;

export const leaveInboxQueueSchema = z.object({
  pendingManagerCount: z.number().int().nonnegative(),
  pendingHrCount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  items: z.array(leaveInboxQueueItemSchema),
});
export type LeaveInboxQueue = z.infer<typeof leaveInboxQueueSchema>;

const attachmentFields = {
  attachmentNames: z.array(z.string().trim().min(1).max(200)).max(5).optional(),
  attachmentUrls: z.array(z.string().trim().min(1).max(500)).max(5).optional(),
};

const requiredContact = (max: number) => z.string().trim().min(1).max(max);

const leaveFormExtraFields = {
  reasonKind: leaveReasonKindSchema.optional(),
  handoverName: requiredContact(120),
  handoverDesignation: requiredContact(120),
  handoverMobile: requiredContact(40),
  leaveAddress: requiredContact(500),
  emergencyName: requiredContact(120),
  emergencyRelation: requiredContact(80),
  emergencyMobile: requiredContact(40),
};

const leaveRequestCoreFields = {
  leaveTypeId: z.string().min(1),
  fromDate: ymd,
  toDate: ymd,
  /** Individual dates. When set, only these days count — not the days in between. */
  selectedDates: z.array(ymd).max(40).optional(),
  dayPart: leaveDayPartSchema.optional(),
  reason: z.string().trim().min(3).max(250),
  /**
   * Expected LWP at apply time. Pending balance reserves only (days − LWP).
   * Manager/HR may change this on review; final approve charges paid days only.
   */
  withoutPayDays: z
    .number()
    .min(0)
    .max(366)
    .multipleOf(0.5)
    .optional(),
  ...leaveFormExtraFields,
  ...attachmentFields,
};

const leaveRequestDateRefines = {
  dates: {
    message: 'fromDate must be on or before toDate',
    path: ['toDate'] as (string | number)[],
  },
  halfDay: {
    message: 'Half-day leave must be a single date',
    path: ['toDate'] as (string | number)[],
  },
  attachments: {
    message: 'attachmentNames and attachmentUrls must match',
    path: ['attachmentUrls'] as (string | number)[],
  },
};

export const createLeaveRequestPayloadSchema = z
  .object(leaveRequestCoreFields)
  .refine((v) => v.fromDate <= v.toDate, leaveRequestDateRefines.dates)
  .refine(
    (v) => (v.dayPart ?? 'full') === 'full' || v.fromDate === v.toDate,
    leaveRequestDateRefines.halfDay,
  )
  .refine(
    (v) =>
      (v.attachmentNames?.length ?? 0) === (v.attachmentUrls?.length ?? 0),
    leaveRequestDateRefines.attachments,
  );
export type CreateLeaveRequestPayload = z.infer<
  typeof createLeaveRequestPayloadSchema
>;

export const updateLeaveRequestPayloadSchema = createLeaveRequestPayloadSchema;
export type UpdateLeaveRequestPayload = CreateLeaveRequestPayload;

export const createLeaveRequestForEmployeePayloadSchema = z
  .object({
    employeeId: z.string().min(1),
    ...leaveRequestCoreFields,
  })
  .refine((v) => v.fromDate <= v.toDate, leaveRequestDateRefines.dates)
  .refine(
    (v) => (v.dayPart ?? 'full') === 'full' || v.fromDate === v.toDate,
    leaveRequestDateRefines.halfDay,
  )
  .refine(
    (v) =>
      (v.attachmentNames?.length ?? 0) === (v.attachmentUrls?.length ?? 0),
    leaveRequestDateRefines.attachments,
  );
export type CreateLeaveRequestForEmployeePayload = z.infer<
  typeof createLeaveRequestForEmployeePayloadSchema
>;

export const reportingRoleSchema = z.enum(['senior', 'manager', 'head']);

export const reviewLeaveRequestPayloadSchema = z.object({
  reviewNote: z.string().trim().max(500).optional(),
  reportingRole: reportingRoleSchema.optional(),
  recommendedDays: z.number().min(0).max(366).multipleOf(0.5).optional(),
  /** Optional: change the primary / sole leave type on approve. */
  leaveTypeId: z.string().min(1).optional(),
  /**
   * Split total working days across types (must sum to request days).
   * Example: [{ sick, 3 }, { lwp, 2 }].
   */
  allocations: z.array(leaveAllocationInputSchema).min(1).max(8).optional(),
  /**
   * Legacy LWP days (0.5 steps). Used when `allocations` is omitted.
   * Balance is charged for days − this on the (possibly changed) leave type.
   */
  withoutPayDays: z
    .number()
    .min(0)
    .max(366)
    .multipleOf(0.5)
    .optional(),
});
export type ReviewLeaveRequestPayload = z.infer<
  typeof reviewLeaveRequestPayloadSchema
>;

export const bulkReviewLeaveRequestsPayloadSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(50),
  decision: z.enum(['approved', 'rejected']),
  reviewNote: z.string().trim().max(500).optional(),
  /** Applied to every approved id in the bulk (optional LWP). */
  withoutPayDays: z
    .number()
    .min(0)
    .max(366)
    .multipleOf(0.5)
    .optional(),
});
export type BulkReviewLeaveRequestsPayload = z.infer<
  typeof bulkReviewLeaveRequestsPayloadSchema
>;

/**
 * HR: change type split / LWP on an already-approved request (rebalances used).
 * Prefer `allocations`; `withoutPayDays` alone keeps the current primary type.
 */
export const adjustLeaveWithoutPayPayloadSchema = z
  .object({
    leaveTypeId: z.string().min(1).optional(),
    allocations: z.array(leaveAllocationInputSchema).min(1).max(8).optional(),
    withoutPayDays: z.number().min(0).max(366).multipleOf(0.5).optional(),
    reviewNote: z.string().trim().max(500).optional(),
  })
  .refine(
    (v) =>
      v.allocations != null ||
      v.withoutPayDays != null ||
      v.leaveTypeId != null,
    { message: 'Provide allocations, leaveTypeId, or withoutPayDays' },
  );
export type AdjustLeaveWithoutPayPayload = z.infer<
  typeof adjustLeaveWithoutPayPayloadSchema
>;

export const orgHolidaySchema = z.object({
  id: z.string(),
  date: ymd,
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrgHoliday = z.infer<typeof orgHolidaySchema>;

export const createOrgHolidayPayloadSchema = z.object({
  date: ymd,
  name: z.string().trim().min(1).max(120),
});
export type CreateOrgHolidayPayload = z.infer<typeof createOrgHolidayPayloadSchema>;

export const updateOrgHolidayPayloadSchema = createOrgHolidayPayloadSchema.partial();
export type UpdateOrgHolidayPayload = z.infer<typeof updateOrgHolidayPayloadSchema>;

export const leaveCalendarItemSchema = z.object({
  date: ymd,
  kind: z.enum(['holiday', 'leave']),
  label: z.string(),
  employeeId: z.string().nullable().optional(),
  employeeName: z.string().nullable().optional(),
  leaveRequestId: z.string().nullable().optional(),
  leaveTypeId: z.string().nullable().optional(),
  leaveTypeCode: z.string().nullable().optional(),
});
export type LeaveCalendarItem = z.infer<typeof leaveCalendarItemSchema>;

export const leaveOffTodayItemSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  label: z.string(),
  leaveRequestId: z.string().nullable().optional(),
});
export type LeaveOffTodayItem = z.infer<typeof leaveOffTodayItemSchema>;

export const leaveOffTodaySchema = z.object({
  date: ymd,
  holidayName: z.string().nullable(),
  count: z.number().int().nonnegative(),
  items: z.array(leaveOffTodayItemSchema),
});
export type LeaveOffToday = z.infer<typeof leaveOffTodaySchema>;

export const leaveActivitySchema = z.object({
  id: z.string(),
  entityType: z.enum(['leave_request', 'leave_type', 'holiday']),
  entityId: z.string().nullable(),
  leaveRequestId: z.string().nullable(),
  action: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  actorUserId: z.string().nullable(),
  actorName: z.string().nullable(),
  createdAt: z.string(),
});
export type LeaveActivity = z.infer<typeof leaveActivitySchema>;

export const listLeaveActivitiesQuerySchema = z.object({
  leaveRequestId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListLeaveActivitiesQuery = z.infer<
  typeof listLeaveActivitiesQuerySchema
>;

export const leaveActivityListResultSchema = z.object({
  items: z.array(leaveActivitySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type LeaveActivityListResult = z.infer<
  typeof leaveActivityListResultSchema
>;
