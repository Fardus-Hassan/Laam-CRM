import { z } from 'zod';

import {
  employeeCareerTrackSchema,
  type EmployeeCareerTrack,
} from './employee-career.js';
import { userRoleSchema } from './roles.js';

export const attendanceDeviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortName: z.string().nullable().optional(),
  serialNumber: z.string(),
  brandName: z.string(),
  deviceModel: z.string().nullable().optional(),
  locationName: z.string().nullable().optional(),
  enabled: z.boolean(),
  lastSeenAt: z.string().nullable().optional(),
  lastError: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AttendanceDevice = z.infer<typeof attendanceDeviceSchema>;

export const createAttendanceDevicePayloadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  shortName: z.string().trim().max(40).optional().nullable(),
  serialNumber: z.string().trim().min(3).max(80),
  brandName: z.string().trim().max(60).optional(),
  deviceModel: z.string().trim().max(80).optional().nullable(),
  locationName: z.string().trim().max(120).optional().nullable(),
  enabled: z.boolean().optional(),
});
export type CreateAttendanceDevicePayload = z.infer<
  typeof createAttendanceDevicePayloadSchema
>;

export const updateAttendanceDevicePayloadSchema =
  createAttendanceDevicePayloadSchema.partial();
export type UpdateAttendanceDevicePayload = z.infer<
  typeof updateAttendanceDevicePayloadSchema
>;

const ymdOptional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .optional()
  .nullable();

export const employmentTypeSchema = z.enum([
  'full_time',
  'part_time',
  'contract',
  'intern',
  'trainee',
]);
export type EmploymentType = z.infer<typeof employmentTypeSchema>;

export { employeeCareerTrackSchema, type EmployeeCareerTrack };

export const employeeGenderSchema = z.enum([
  'male',
  'female',
  'other',
  'prefer_not_to_say',
]);
export type EmployeeGender = z.infer<typeof employeeGenderSchema>;

export const salaryPaymentMethodSchema = z.enum(['bank', 'bkash', 'nagad', 'rocket', 'cash']);
export type SalaryPaymentMethod = z.infer<typeof salaryPaymentMethodSchema>;

export const SALARY_PAYMENT_METHOD_LABEL: Record<SalaryPaymentMethod, string> = {
  bank: 'Bank transfer',
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  cash: 'Cash',
};

export const attendanceEmployeeSchema = z.object({
  id: z.string(),
  devicePin: z.string(),
  name: z.string(),
  employeeCode: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  designation: z.string().nullable().optional(),
  joiningDate: z.string().nullable().optional(),
  /**
   * Last day on payroll (resigned / terminated). Null = still employed.
   * After this date (Asia/Dhaka), HR marks inactive and linked CRM login is auto-suspended.
   */
  lastWorkingDate: z.string().nullable().optional(),
  employmentType: employmentTypeSchema.nullable().optional(),
  dateOfBirth: z.string().nullable().optional(),
  gender: employeeGenderSchema.nullable().optional(),
  nid: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  emergencyContactName: z.string().nullable().optional(),
  emergencyContactPhone: z.string().nullable().optional(),
  paymentMethod: salaryPaymentMethodSchema.nullable().optional(),
  bankName: z.string().nullable().optional(),
  bankBranch: z.string().nullable().optional(),
  bankRoutingNumber: z.string().nullable().optional(),
  /** Account or wallet number. Masked (last 4) unless the viewer has payroll access. */
  bankAccount: z.string().nullable().optional(),
  /** True when bankAccount is masked for this viewer. */
  bankAccountMasked: z.boolean().optional(),
  imageUrl: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  userName: z.string().nullable().optional(),
  userEmail: z.string().nullable().optional(),
  /** Linked CRM user status: active | invited | suspended */
  userStatus: z.string().nullable().optional(),
  managerUserId: z.string().nullable().optional(),
  managerName: z.string().nullable().optional(),
  managerEmail: z.string().nullable().optional(),
  /** probation | intern | trainee | permanent | contract */
  careerTrack: employeeCareerTrackSchema.nullable().optional(),
  /** When track ends (become permanent / contract end). YYYY-MM-DD */
  careerTrackEndsOn: z.string().nullable().optional(),
  careerRemindDaysBefore: z.number().int().nullable().optional(),
  /** Next promotion review date YYYY-MM-DD */
  nextPromotionOn: z.string().nullable().optional(),
  promotionRemindDaysBefore: z.number().int().nullable().optional(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AttendanceEmployee = z.infer<typeof attendanceEmployeeSchema>;

const employeeProfileFields = {
  employeeCode: z.string().trim().max(60).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().email().max(160).optional().nullable().or(z.literal('')),
  department: z.string().trim().max(80).optional().nullable(),
  designation: z.string().trim().max(80).optional().nullable(),
  joiningDate: ymdOptional,
  lastWorkingDate: ymdOptional,
  employmentType: employmentTypeSchema.optional().nullable(),
  dateOfBirth: ymdOptional,
  gender: employeeGenderSchema.optional().nullable(),
  nid: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  emergencyContactName: z.string().trim().max(120).optional().nullable(),
  emergencyContactPhone: z.string().trim().max(30).optional().nullable(),
  paymentMethod: salaryPaymentMethodSchema.optional().nullable(),
  bankName: z.string().trim().max(80).optional().nullable(),
  bankBranch: z.string().trim().max(80).optional().nullable(),
  bankRoutingNumber: z
    .string()
    .trim()
    .regex(/^(\d{9})?$/, 'Routing number is 9 digits')
    .optional()
    .nullable(),
  bankAccount: z
    .string()
    .trim()
    .max(40)
    .regex(/^[0-9A-Za-z\- ]*$/, 'Account number: digits, letters, dashes only')
    .optional()
    .nullable(),
  userId: z.string().uuid().optional().nullable(),
  managerUserId: z.string().uuid().optional().nullable(),
  careerTrack: employeeCareerTrackSchema.optional().nullable(),
  careerTrackEndsOn: ymdOptional,
  careerRemindDaysBefore: z
    .number()
    .int()
    .min(1)
    .max(180)
    .optional()
    .nullable(),
  nextPromotionOn: ymdOptional,
  promotionRemindDaysBefore: z
    .number()
    .int()
    .min(1)
    .max(180)
    .optional()
    .nullable(),
  isActive: z.boolean().optional(),
};

/** Optional CRM invite when creating an employee (central people entry). */
export const inviteCrmLoginPayloadSchema = z.object({
  email: z.string().email(),
  customRoleId: z.string().min(1),
  systemRole: userRoleSchema.optional(),
});
export type InviteCrmLoginPayload = z.infer<typeof inviteCrmLoginPayloadSchema>;

export const createAttendanceEmployeePayloadSchema = z
  .object({
    /** Optional — auto-allocated when empty. */
    devicePin: z.string().trim().max(40).optional().nullable(),
    name: z.string().trim().max(120).optional().nullable(),
    ...employeeProfileFields,
    inviteCrmLogin: inviteCrmLoginPayloadSchema.optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.userId && value.inviteCrmLogin) {
      ctx.addIssue({
        code: 'custom',
        message: 'Link an existing user or invite a new login — not both',
        path: ['inviteCrmLogin'],
      });
    }
    if (!value.userId && !value.inviteCrmLogin && !value.name?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Name is required when no CRM user is linked or invited',
        path: ['name'],
      });
    }
    if (
      value.inviteCrmLogin &&
      !value.email?.trim() &&
      !value.inviteCrmLogin.email
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Email is required to invite CRM login',
        path: ['email'],
      });
    }
  });
export type CreateAttendanceEmployeePayload = z.infer<
  typeof createAttendanceEmployeePayloadSchema
>;

export const updateAttendanceEmployeePayloadSchema = z
  .object({
    devicePin: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().max(120).optional().nullable(),
    ...employeeProfileFields,
    inviteCrmLogin: inviteCrmLoginPayloadSchema.optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.userId && value.inviteCrmLogin) {
      ctx.addIssue({
        code: 'custom',
        message: 'Link an existing user or invite a new login — not both',
        path: ['inviteCrmLogin'],
      });
    }
  });
export type UpdateAttendanceEmployeePayload = z.infer<
  typeof updateAttendanceEmployeePayloadSchema
>;

export const syncEmployeesFromUsersResultSchema = z.object({
  created: z.number().int(),
  alreadyLinked: z.number().int(),
  linkedByEmail: z.number().int().optional(),
});
export type SyncEmployeesFromUsersResult = z.infer<
  typeof syncEmployeesFromUsersResultSchema
>;

export const hrOrgOptionKindSchema = z.enum(['department', 'designation']);
export type HrOrgOptionKind = z.infer<typeof hrOrgOptionKindSchema>;

export const hrOrgOptionSchema = z.object({
  id: z.string(),
  kind: hrOrgOptionKindSchema,
  label: z.string(),
  slug: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type HrOrgOption = z.infer<typeof hrOrgOptionSchema>;

export const createHrOrgOptionPayloadSchema = z.object({
  kind: hrOrgOptionKindSchema,
  label: z.string().trim().min(1).max(80),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});
export type CreateHrOrgOptionPayload = z.infer<
  typeof createHrOrgOptionPayloadSchema
>;

export const updateHrOrgOptionPayloadSchema = z.object({
  label: z.string().trim().min(1).max(80).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});
export type UpdateHrOrgOptionPayload = z.infer<
  typeof updateHrOrgOptionPayloadSchema
>;

export const listAttendanceEmployeesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'active', 'inactive']).optional(),
  department: z.string().trim().max(80).optional(),
  designation: z.string().trim().max(80).optional(),
  /** CRM login linkage filter */
  crmAccess: z
    .enum(['all', 'hr_only', 'invited', 'active', 'suspended', 'linked'])
    .optional(),
  /** Inclusive joining-date window (YYYY-MM-DD). */
  joinedFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
    .optional(),
  joinedTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(2_000).optional(),
  sortBy: z
    .enum([
      'employeeId',
      'name',
      'joiningDate',
      'tenure',
      'status',
      'department',
      'designation',
    ])
    .optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});
export type ListAttendanceEmployeesQuery = z.infer<
  typeof listAttendanceEmployeesQuerySchema
>;

export const attendanceEmployeeListResultSchema = z.object({
  items: z.array(attendanceEmployeeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AttendanceEmployeeListResult = z.infer<
  typeof attendanceEmployeeListResultSchema
>;

export const attendanceEmployeeCountsSchema = z.object({
  total: z.number().int(),
  active: z.number().int(),
  inactive: z.number().int(),
});
export type AttendanceEmployeeCounts = z.infer<
  typeof attendanceEmployeeCountsSchema
>;

export const attendancePunchSchema = z.object({
  id: z.string(),
  serialNumber: z.string(),
  devicePin: z.string(),
  deviceId: z.string().nullable().optional(),
  deviceName: z.string().nullable().optional(),
  locationName: z.string().nullable().optional(),
  employeeId: z.string().nullable().optional(),
  employeeName: z.string().nullable().optional(),
  punchedAt: z.string(),
  statusCode: z.number().nullable().optional(),
  verifyType: z.number().nullable().optional(),
  createdAt: z.string(),
});
export type AttendancePunch = z.infer<typeof attendancePunchSchema>;

export const attendanceConnectionInfoSchema = z.object({
  admsBaseUrl: z.string(),
  admsPathHint: z.string(),
  instructions: z.array(z.string()),
  deviceCount: z.number().int().nonnegative(),
  enabledDeviceCount: z.number().int().nonnegative(),
});
export type AttendanceConnectionInfo = z.infer<
  typeof attendanceConnectionInfoSchema
>;

export const simulateAttendancePunchPayloadSchema = z.object({
  devicePin: z.string().trim().min(1).max(40),
  punchedAt: z.string().optional(),
  statusCode: z.number().int().optional(),
  verifyType: z.number().int().optional(),
});
export type SimulateAttendancePunchPayload = z.infer<
  typeof simulateAttendancePunchPayloadSchema
>;

export const createManualAttendancePunchPayloadSchema = z.object({
  employeeId: z.string().min(1),
  /** Bangladesh local calendar date YYYY-MM-DD */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
  /** Bangladesh local time HH:mm (24h storage) */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm'),
  note: z.string().trim().min(3).max(300),
});
export type CreateManualAttendancePunchPayload = z.infer<
  typeof createManualAttendancePunchPayloadSchema
>;

export const updateManualAttendancePunchPayloadSchema = z.object({
  /** Bangladesh local calendar date YYYY-MM-DD */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
  /** Bangladesh local time HH:mm (24h storage) */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm'),
  note: z.string().trim().min(3).max(300),
});
export type UpdateManualAttendancePunchPayload = z.infer<
  typeof updateManualAttendancePunchPayloadSchema
>;

const hhMmOptional = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm')
  .optional()
  .nullable();

export const attendanceCorrectionRequestSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  requestedByUserId: z.string(),
  date: z.string(),
  checkInTime: z.string().nullable(),
  checkOutTime: z.string().nullable(),
  reason: z.string(),
  status: z.enum([
    'pending_manager',
    'pending',
    'approved',
    'rejected',
    'cancelled',
  ]),
  reviewNote: z.string().nullable().optional(),
  reviewedByUserId: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AttendanceCorrectionRequest = z.infer<
  typeof attendanceCorrectionRequestSchema
>;

export const listAttendanceCorrectionRequestsQuerySchema = z.object({
  status: z
    .enum([
      'pending_manager',
      'pending',
      'approved',
      'rejected',
      'cancelled',
    ])
    .optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListAttendanceCorrectionRequestsQuery = z.infer<
  typeof listAttendanceCorrectionRequestsQuerySchema
>;

export const attendanceCorrectionRequestListResultSchema = z.object({
  items: z.array(attendanceCorrectionRequestSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AttendanceCorrectionRequestListResult = z.infer<
  typeof attendanceCorrectionRequestListResultSchema
>;

/** Compact HR inbox for the dashboard — pending punch fixes only. */
export const attendanceCorrectionQueueItemSchema = z.object({
  id: z.string(),
  employeeName: z.string(),
  date: z.string(),
  checkInTime: z.string().nullable(),
  checkOutTime: z.string().nullable(),
  createdAt: z.string(),
});
export type AttendanceCorrectionQueueItem = z.infer<
  typeof attendanceCorrectionQueueItemSchema
>;

export const attendanceCorrectionQueueSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
  items: z.array(attendanceCorrectionQueueItemSchema),
});
export type AttendanceCorrectionQueue = z.infer<
  typeof attendanceCorrectionQueueSchema
>;

export const attendanceLateConsiderationStatusSchema = z.enum([
  'pending_manager',
  'pending',
  'approved',
  'rejected',
]);
export type AttendanceLateConsiderationStatus = z.infer<
  typeof attendanceLateConsiderationStatusSchema
>;

const lateConsiderAttachmentFields = {
  attachmentNames: z.array(z.string().trim().min(1).max(200)).max(5).optional(),
  attachmentUrls: z.array(z.string().trim().min(1).max(500)).max(5).optional(),
};

const lateConsiderAttachmentsMatch = {
  message: 'attachmentNames and attachmentUrls must match',
  path: ['attachmentUrls'] as (string | number)[],
};

export const attendanceLateConsiderationSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  date: z.string(),
  remark: z.string(),
  status: attendanceLateConsiderationStatusSchema,
  createdByUserId: z.string(),
  reviewedByUserId: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
  reviewNote: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  attachmentNames: z.array(z.string()).default([]),
  attachmentUrls: z.array(z.string()).default([]),
  /** Check-in label when joined from daily (HR queue). */
  checkInAt: z.string().nullable().optional(),
  lateMinutes: z.number().nullable().optional(),
});
export type AttendanceLateConsideration = z.infer<
  typeof attendanceLateConsiderationSchema
>;

export const attendanceLateConsiderationListResultSchema = z.object({
  items: z.array(attendanceLateConsiderationSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AttendanceLateConsiderationListResult = z.infer<
  typeof attendanceLateConsiderationListResultSchema
>;

/** Employee self-service apply (own late day). */
export const createMyLateConsiderationPayloadSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
    remark: z.string().trim().min(3).max(500),
    ...lateConsiderAttachmentFields,
  })
  .refine(
    (v) =>
      (v.attachmentNames?.length ?? 0) === (v.attachmentUrls?.length ?? 0),
    lateConsiderAttachmentsMatch,
  );
export type CreateMyLateConsiderationPayload = z.infer<
  typeof createMyLateConsiderationPayloadSchema
>;

/** HR may still create an approved waiver directly (rare / admin). */
export const createAttendanceLateConsiderationPayloadSchema = z
  .object({
    employeeId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
    remark: z.string().trim().min(3).max(500),
    /** Default approved for HR create; employees use my endpoint (pending). */
    status: attendanceLateConsiderationStatusSchema.optional(),
    ...lateConsiderAttachmentFields,
  })
  .refine(
    (v) =>
      (v.attachmentNames?.length ?? 0) === (v.attachmentUrls?.length ?? 0),
    lateConsiderAttachmentsMatch,
  );
export type CreateAttendanceLateConsiderationPayload = z.infer<
  typeof createAttendanceLateConsiderationPayloadSchema
>;

export const reviewAttendanceLateConsiderationPayloadSchema = z.object({
  reviewNote: z.string().trim().max(500).nullable().optional(),
});
export type ReviewAttendanceLateConsiderationPayload = z.infer<
  typeof reviewAttendanceLateConsiderationPayloadSchema
>;

export const listAttendanceLateConsiderationsQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  employeeId: z.string().min(1).optional(),
  status: attendanceLateConsiderationStatusSchema.optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
export type ListAttendanceLateConsiderationsQuery = z.infer<
  typeof listAttendanceLateConsiderationsQuerySchema
>;

/** Shared HR scope: everyone, one department, one CRM team, or selected employees. */
export const attendanceBulkScopeSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
    department: z.string().trim().min(1).max(120).optional(),
    teamId: z.string().min(1).optional(),
    employeeIds: z.array(z.string().min(1)).max(500).optional(),
  })
  .superRefine((v, ctx) => {
    const scopes = [
      Boolean(v.department),
      Boolean(v.teamId),
      Boolean(v.employeeIds?.length),
    ].filter(Boolean).length;
    if (scopes > 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'Pick only one of: department, team, or specific employees',
        path: ['department'],
      });
    }
  });

export const bulkLateConsiderPayloadSchema = attendanceBulkScopeSchema.and(
  z.object({
    remark: z.string().trim().min(3).max(500),
  }),
);
export type BulkLateConsiderPayload = z.infer<
  typeof bulkLateConsiderPayloadSchema
>;

export const bulkMarkPresentPayloadSchema = attendanceBulkScopeSchema.and(
  z.object({
    note: z.string().trim().min(3).max(300),
    /** Defaults to policy work start / end when omitted. */
    checkInTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm')
      .optional(),
    checkOutTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm')
      .optional(),
  }),
);
export type BulkMarkPresentPayload = z.infer<
  typeof bulkMarkPresentPayloadSchema
>;

export const attendanceBulkActionResultSchema = z.object({
  date: z.string(),
  matched: z.number().int().nonnegative(),
  applied: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  skippedReasons: z
    .array(z.object({ employeeId: z.string(), reason: z.string() }))
    .optional(),
});
export type AttendanceBulkActionResult = z.infer<
  typeof attendanceBulkActionResultSchema
>;

export const createAttendanceCorrectionRequestPayloadSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
    checkInTime: hhMmOptional,
    checkOutTime: hhMmOptional,
    reason: z.string().trim().min(3).max(300),
  })
  .superRefine((value, ctx) => {
    if (!value.checkInTime && !value.checkOutTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'Provide check-in and/or check-out time',
        path: ['checkInTime'],
      });
    }
  });
export type CreateAttendanceCorrectionRequestPayload = z.infer<
  typeof createAttendanceCorrectionRequestPayloadSchema
>;

export const updateAttendanceCorrectionRequestPayloadSchema =
  createAttendanceCorrectionRequestPayloadSchema;
export type UpdateAttendanceCorrectionRequestPayload = z.infer<
  typeof updateAttendanceCorrectionRequestPayloadSchema
>;

export const reviewAttendanceCorrectionRequestPayloadSchema = z.object({
  reviewNote: z.string().trim().max(300).optional().nullable(),
});
export type ReviewAttendanceCorrectionRequestPayload = z.infer<
  typeof reviewAttendanceCorrectionRequestPayloadSchema
>;

const hhMm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24h)');

export const attendancePolicySchema = z.object({
  workStartTime: hhMm,
  workEndTime: hhMm,
  lateGraceMinutes: z.number().int().min(0).max(180),
  earlyLeaveGraceMinutes: z.number().int().min(0).max(180),
  /** 0=Sun … 6=Sat */
  weekendDays: z.array(z.number().int().min(0).max(6)).max(7),
  timezone: z.string().min(1).max(80),
  updatedAt: z.string().optional(),
});
export type AttendancePolicy = z.infer<typeof attendancePolicySchema>;

export const updateAttendancePolicyPayloadSchema = attendancePolicySchema
  .omit({ updatedAt: true })
  .partial();
export type UpdateAttendancePolicyPayload = z.infer<
  typeof updateAttendancePolicyPayloadSchema
>;

export const attendanceDayStatusSchema = z.enum([
  'present',
  'absent',
  'weekend',
  'holiday',
  'leave',
  'no_shift',
  /** Future duty day in month view — not absent yet */
  'upcoming',
  /** Before joining date or after last working date — not a duty day */
  'not_employed',
]);
export type AttendanceDayStatus = z.infer<typeof attendanceDayStatusSchema>;

export const attendanceLeaveRequestStatusSchema = z.enum([
  'approved',
  'pending',
]);
export type AttendanceLeaveRequestStatus = z.infer<
  typeof attendanceLeaveRequestStatusSchema
>;

export const attendanceLeaveDayPartSchema = z.enum(['full', 'am', 'pm']);
export type AttendanceLeaveDayPart = z.infer<
  typeof attendanceLeaveDayPartSchema
>;

/** Per-day leave overlay for attendance daily rows (approved + pending). */
export const attendanceLeaveDayMetaSchema = z.object({
  dayPart: attendanceLeaveDayPartSchema,
  leaveTypeName: z.string(),
  leaveTypeCode: z.string().nullable().optional(),
  isUnpaid: z.boolean(),
  requestStatus: attendanceLeaveRequestStatusSchema,
});
export type AttendanceLeaveDayMeta = z.infer<
  typeof attendanceLeaveDayMetaSchema
>;

export const attendanceDailyRowSchema = z.object({
  date: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  scheduleLabel: z.string(),
  status: attendanceDayStatusSchema,
  checkInAt: z.string().nullable(),
  checkOutAt: z.string().nullable(),
  workedMinutes: z.number().int().nonnegative(),
  lateMinutes: z.number().int().nonnegative(),
  earlyLeaveMinutes: z.number().int().nonnegative(),
  overtimeMinutes: z.number().int().nonnegative().optional().default(0),
  isLate: z.boolean(),
  isEarlyLeave: z.boolean(),
  isOvertime: z.boolean().optional().default(false),
  punchCount: z.number().int().nonnegative(),
  leaveTypeName: z.string().nullable().optional(),
  leaveTypeCode: z.string().nullable().optional(),
  leaveRequestStatus: attendanceLeaveRequestStatusSchema.nullable().optional(),
  leaveDayPart: attendanceLeaveDayPartSchema.nullable().optional(),
  leaveIsUnpaid: z.boolean().optional(),
  /** Half-day leave but no punch in the other half → 0.5 day absent. */
  halfDayAbsent: z.boolean().optional(),
  /** Server-computed label for UI, e.g. "Out · Sick Leave · Approved". */
  displayStatus: z.string().optional(),
  /**
   * Late still happened (check-in time unchanged) but HR waived the salary cut.
   * Payroll / late-SMS treat this day as not late.
   */
  lateConsidered: z.boolean().optional().default(false),
  lateConsiderationRemark: z.string().nullable().optional(),
  lateConsiderationId: z.string().nullable().optional(),
});
export type AttendanceDailyRow = z.infer<typeof attendanceDailyRowSchema>;

/** Day status plus derived late / early-leave flags, or 'all' for no filter. */
export const attendanceDailyStatusFilterSchema = z.enum([
  'all',
  'present',
  'absent',
  'weekend',
  'holiday',
  'leave',
  'no_shift',
  'upcoming',
  'not_employed',
  'late',
  'early_leave',
]);
export type AttendanceDailyStatusFilter = z.infer<
  typeof attendanceDailyStatusFilterSchema
>;

export const listAttendanceDailyQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  employeeId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
  customRoleId: z.string().min(1).optional(),
  /** Exact department label (AttendanceEmployees.department). */
  department: z.string().trim().min(1).max(120).optional(),
  /** Employee name / device pin / department search (server-side). */
  q: z.string().trim().max(120).optional(),
  status: attendanceDailyStatusFilterSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(500).optional(),
  /**
   * Primary sort field. Default `date`.
   * `employeeId` uses employee code, then device PIN.
   */
  sortBy: z.enum(['date', 'name', 'employeeId']).optional(),
  /** Sort direction (default: date=desc, name/employeeId=asc). */
  sortDir: z.enum(['asc', 'desc']).optional(),
});
export type ListAttendanceDailyQuery = z.infer<
  typeof listAttendanceDailyQuerySchema
>;

const attendanceReportFilterListSchema = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (value == null || value === '') return undefined;
    const items = (Array.isArray(value) ? value : [value])
      .map((item) => item.trim())
      .filter(Boolean);
    const unique = [...new Set(items)].slice(0, 50);
    return unique.length ? unique : undefined;
  });

/** Longest attendance range the API will compute in one request. */
export const ATTENDANCE_MAX_RANGE_DAYS = 366;

export const attendanceReportQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD'),
  teamIds: attendanceReportFilterListSchema,
  departments: attendanceReportFilterListSchema,
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(2000).optional(),
});
export type AttendanceReportQuery = z.infer<typeof attendanceReportQuerySchema>;

export const attendanceReportTotalsSchema = z.object({
  present: z.number().nonnegative(),
  late: z.number().int().nonnegative(),
  absent: z.number().nonnegative(),
  leave: z.number().nonnegative(),
  off: z.number().int().nonnegative(),
});
export type AttendanceReportTotals = z.infer<typeof attendanceReportTotalsSchema>;

export const attendanceReportEmployeeSchema = z.object({
  serial: z.number().int().positive(),
  employeeId: z.string(),
  idNo: z.string(),
  name: z.string(),
  designation: z.string().nullable(),
  joiningDate: z.string().nullable(),
  team: z.string().nullable(),
  department: z.string().nullable(),
  days: z.array(attendanceDailyRowSchema),
  totals: attendanceReportTotalsSchema,
});
export type AttendanceReportEmployee = z.infer<
  typeof attendanceReportEmployeeSchema
>;

export const attendanceReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  dates: z.array(z.string()),
  employees: z.array(attendanceReportEmployeeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;

export const attendanceDailyListResultSchema = z.object({
  items: z.array(attendanceDailyRowSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AttendanceDailyListResult = z.infer<
  typeof attendanceDailyListResultSchema
>;

export const attendancePeriodSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  employeeId: z.string().nullable().optional(),
  /** @deprecated Prefer totalPresent (TP). */
  presentDays: z.number().int().nonnegative(),
  /** @deprecated Prefer totalAbsent (TA). */
  absentDays: z.number().nonnegative(),
  weekendDays: z.number().int().nonnegative(),
  /** @deprecated Prefer totalLate (TL). */
  lateCheckIns: z.number().int().nonnegative(),
  /** @deprecated Prefer totalEarlyLeave / earlyLeaveDays. */
  earlyCheckOuts: z.number().int().nonnegative(),
  totalWorkedMinutes: z.number().int().nonnegative(),
  /** @deprecated Prefer totalWorkingDays (TWD). Legacy = present + absent. */
  workingDays: z.number().nonnegative(),
  /** TWD — duty days excluding weekend / holiday / no_shift / not employed. */
  totalWorkingDays: z.number().int().nonnegative(),
  /** TP */
  totalPresent: z.number().int().nonnegative(),
  /** TA — unauthorized absent (no approved leave); half-day gap = 0.5. */
  totalAbsent: z.number().nonnegative(),
  /** TAL — approved paid leave days (full=1, half=0.5). */
  totalApprovedLeave: z.number().nonnegative(),
  /** TUL — approved unpaid leave days. */
  totalUnpaidLeave: z.number().nonnegative(),
  /** THDL — count of half-day leave occurrences. */
  totalHalfDayLeave: z.number().int().nonnegative(),
  /** TL */
  totalLate: z.number().int().nonnegative(),
  /** Early leave count (EL). */
  totalEarlyLeave: z.number().int().nonnegative(),
  earlyLeaveDays: z.number().int().nonnegative(),
  /** Overtime days (checkout after schedule end). */
  overtimeDays: z.number().int().nonnegative().optional().default(0),
  totalOvertimeMinutes: z.number().int().nonnegative().optional().default(0),
  /** @deprecated Prefer overtimeDays — was Extra Duty stub. */
  extraDutyDays: z.number().nonnegative(),
});
export type AttendancePeriodSummary = z.infer<
  typeof attendancePeriodSummarySchema
>;

export const attendanceAlertKindSchema = z.enum([
  'late',
  'absent',
  'early_leave',
]);
export type AttendanceAlertKind = z.infer<typeof attendanceAlertKindSchema>;

export const attendanceAlertItemSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  kind: attendanceAlertKindSchema,
  lateMinutes: z.number().int().nonnegative().optional(),
  earlyLeaveMinutes: z.number().int().nonnegative().optional(),
  checkInAt: z.string().nullable().optional(),
  checkOutAt: z.string().nullable().optional(),
});
export type AttendanceAlertItem = z.infer<typeof attendanceAlertItemSchema>;

/** Today’s late / absent / early-leave snapshot for HR alerts + notify. */
export const attendanceTodayAlertsSchema = z.object({
  date: z.string(),
  lateCount: z.number().int().nonnegative(),
  absentCount: z.number().int().nonnegative(),
  earlyLeaveCount: z.number().int().nonnegative(),
  /** All listed items (includes late/absent preview before grace). */
  total: z.number().int().nonnegative(),
  /**
   * Confirmed alerts for nav badge / inbox notify:
   * late+absent only after start+grace; early-leave as soon as punched out early.
   */
  badgeCount: z.number().int().nonnegative(),
  /** True once Bangladesh local time is past work-start + late grace. */
  alertWindowOpen: z.boolean(),
  items: z.array(attendanceAlertItemSchema),
  /** Scheduled to work today (not weekend / holiday / no shift). */
  expectedCount: z.number().int().nonnegative().optional().default(0),
  /** Punched in today (includes late). */
  inCount: z.number().int().nonnegative().optional().default(0),
  /** On time (present and not late). */
  presentCount: z.number().int().nonnegative().optional().default(0),
  onLeaveCount: z.number().int().nonnegative().optional().default(0),
});
export type AttendanceTodayAlerts = z.infer<typeof attendanceTodayAlertsSchema>;

export const DEFAULT_ATTENDANCE_POLICY: AttendancePolicy = {
  workStartTime: '10:00',
  workEndTime: '19:00',
  lateGraceMinutes: 10,
  earlyLeaveGraceMinutes: 10,
  weekendDays: [5, 6],
  timezone: 'Asia/Dhaka',
};
