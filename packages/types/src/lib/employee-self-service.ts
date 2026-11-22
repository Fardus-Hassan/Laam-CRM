import { z } from 'zod';

import {
  employeeGenderSchema,
  employmentTypeSchema,
  salaryPaymentMethodSchema,
} from './attendance.js';

/** Personal fields — safe to open for employees. */
export const SELF_SERVICE_PERSONAL_FIELDS = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'dateOfBirth',
  'gender',
  'nid',
  'photo',
] as const;

/** Job / payroll fields — HR can open them, but they start locked. */
export const SELF_SERVICE_JOB_FIELDS = [
  'name',
  'employeeCode',
  'email',
  'department',
  'designation',
  'employmentType',
  'joiningDate',
  'lastWorkingDate',
  'devicePin',
  'manager',
  'salary',
] as const;

/** Employee picks shift/off days (tomorrow+) and paints their own day-by-day roster board. */
export const SELF_SERVICE_ROSTER_FIELDS = [
  'rosterShift',
  'offDays',
  'rosterBoard',
] as const;

/**
 * Salary payout details on My profile.
 * Full details are stored; salary sheet uses account number only.
 */
export const SELF_SERVICE_BANK_FIELDS = [
  'paymentMethod',
  'bankName',
  'bankBranch',
  'bankRoutingNumber',
  'bankAccount',
] as const;

/** Every profile field HR can open for self-service. */
export const SELF_SERVICE_PROFILE_FIELDS = [
  ...SELF_SERVICE_PERSONAL_FIELDS,
  ...SELF_SERVICE_JOB_FIELDS,
  ...SELF_SERVICE_BANK_FIELDS,
  ...SELF_SERVICE_ROSTER_FIELDS,
] as const;
export const selfServiceProfileFieldSchema = z.enum(SELF_SERVICE_PROFILE_FIELDS);
export type SelfServiceProfileField = z.infer<typeof selfServiceProfileFieldSchema>;

/** Fields that can appear in change history (shift = employee hours, now HR only). */
export const profileChangeFieldSchema = z.enum([
  ...SELF_SERVICE_PROFILE_FIELDS.filter((f) => f !== 'rosterBoard'),
  'shift',
]);
export type ProfileChangeField = z.infer<typeof profileChangeFieldSchema>;

export const SELF_SERVICE_FIELD_LABELS: Record<
  SelfServiceProfileField | 'shift',
  string
> = {
  phone: 'Phone',
  address: 'Address',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact phone',
  dateOfBirth: 'Date of birth',
  gender: 'Gender',
  nid: 'NID',
  photo: 'Photo',
  name: 'Name',
  employeeCode: 'Employee ID',
  email: 'Email',
  department: 'Department',
  designation: 'Designation',
  employmentType: 'Employment type',
  joiningDate: 'Joining date',
  lastWorkingDate: 'Last working date',
  devicePin: 'Device PIN',
  manager: 'Line manager',
  shift: 'Shift hours',
  salary: 'Gross salary',
  paymentMethod: 'Payment method',
  bankName: 'Bank name',
  bankBranch: 'Bank branch',
  bankRoutingNumber: 'Routing number',
  bankAccount: 'Account / wallet number',
  rosterShift: 'Roster shift',
  offDays: 'Weekly off days',
  rosterBoard: 'Day-by-day roster board',
};

/** What can go wrong when HR lets employees edit a job field themselves. */
export const SELF_SERVICE_FIELD_RISKS: Partial<Record<SelfServiceProfileField, string>> = {
  employeeCode: 'Shown on payslips, the leave kiosk and staff purchases.',
  email: 'Contact email on the employee record. Login email is changed from Users.',
  department: 'Changes reports and team grouping.',
  designation: 'Changes reports and incentive roles.',
  employmentType: 'Full time / part time / contract — used in HR reports.',
  joiningDate: 'Changes payroll day counts.',
  lastWorkingDate:
    'Changes payroll day counts and when salary stops. After this date the linked CRM login is auto-suspended.',
  devicePin: 'Attendance machine ID — a wrong PIN moves punches to someone else.',
  manager: 'Changes who approves their leave.',
  salary: 'Employee sets their own gross salary. Works only when the salary structure is on.',
  paymentMethod: 'How salary is paid (bank / bKash / Nagad / Rocket / cash).',
  bankName: 'Shown on HR profile; salary sheet uses account number only.',
  bankBranch: 'Shown on HR profile; salary sheet uses account number only.',
  bankRoutingNumber: 'BEFTN 9-digit routing number for bank transfers.',
  bankAccount: 'Goes on the salary sheet Bank Account column (account / wallet number only).',
  rosterShift: 'Pick from your roster shifts. Applies from the next day; HR roster entries still win.',
  offDays: 'Replaces the office weekend for this employee. Applies from the next day.',
  rosterBoard:
    'Paint your own month calendar (today and future). HR-painted days still win until HR clears them.',
};

/** locked = read-only · direct = employee edits and it saves immediately */
export const selfServiceFieldModeSchema = z.enum(['locked', 'direct']);
export type SelfServiceFieldMode = z.infer<typeof selfServiceFieldModeSchema>;

export const DEFAULT_SELF_SERVICE_FIELD_MODES: Record<
  SelfServiceProfileField,
  SelfServiceFieldMode
> = {
  phone: 'direct',
  address: 'direct',
  emergencyContactName: 'direct',
  emergencyContactPhone: 'direct',
  dateOfBirth: 'direct',
  gender: 'direct',
  nid: 'direct',
  photo: 'direct',
  name: 'locked',
  employeeCode: 'locked',
  email: 'locked',
  department: 'locked',
  designation: 'locked',
  employmentType: 'locked',
  joiningDate: 'locked',
  lastWorkingDate: 'locked',
  devicePin: 'locked',
  manager: 'locked',
  salary: 'locked',
  paymentMethod: 'locked',
  bankName: 'locked',
  bankBranch: 'locked',
  bankRoutingNumber: 'locked',
  bankAccount: 'locked',
  rosterShift: 'direct',
  offDays: 'direct',
  rosterBoard: 'locked',
};

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const selfServiceFieldModesSchema = z.object(
  Object.fromEntries(
    SELF_SERVICE_PROFILE_FIELDS.map((f) => [f, selfServiceFieldModeSchema]),
  ) as Record<SelfServiceProfileField, typeof selfServiceFieldModeSchema>,
);
export type SelfServiceFieldModes = z.infer<typeof selfServiceFieldModesSchema>;

export const employeeSelfServiceSettingsSchema = z.object({
  enabled: z.boolean(),
  openFrom: ymd.nullable(),
  openUntil: ymd.nullable(),
  fieldModes: selfServiceFieldModesSchema,
  /** Max weekly off days an employee may pick. */
  maxOffDaysPerWeek: z.number().int(),
  /** Max employees off on the same weekday by their own pick. Null = no limit. */
  maxOffPerDay: z.number().int().nullable(),
  /** HR view only: current picks, so a lower limit can be flagged before saving. */
  rosterUsage: z
    .object({
      mostOffDaysPicked: z.number().int(),
      busiestOffDay: z.object({ day: z.number().int(), count: z.number().int() }).nullable(),
    })
    .optional(),
  /** Server-computed: enabled and today inside the window. */
  isOpenNow: z.boolean(),
  updatedAt: z.string().nullable(),
});
export type EmployeeSelfServiceSettings = z.infer<
  typeof employeeSelfServiceSettingsSchema
>;

export const updateEmployeeSelfServiceSettingsPayloadSchema = z
  .object({
    enabled: z.boolean(),
    openFrom: ymd.nullable().optional(),
    openUntil: ymd.nullable().optional(),
    fieldModes: selfServiceFieldModesSchema.partial().optional(),
    maxOffDaysPerWeek: z.number().int().min(1, 'At least 1 off day').max(6).optional(),
    maxOffPerDay: z.number().int().min(1, 'At least 1 person').max(10_000).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.openFrom && v.openUntil && v.openUntil < v.openFrom) {
      ctx.addIssue({
        code: 'custom',
        message: 'Open until must be on or after open from',
        path: ['openUntil'],
      });
    }
  });
export type UpdateEmployeeSelfServiceSettingsPayload = z.infer<
  typeof updateEmployeeSelfServiceSettingsPayloadSchema
>;

// ── Field validation (shared by API + web so errors match) ──────────────────

export const SELF_SERVICE_MIN_AGE_YEARS = 14;
export const PHONE_FORMAT_HINT = 'Use a BD mobile (01XXXXXXXXX) or +country number';
export const NID_FORMAT_HINT = 'NID must be 10, 13 or 17 digits';

/**
 * BD mobile → canonical `01XXXXXXXXX` (accepts +880 / 880 prefixes, spaces, dashes).
 * Foreign numbers must start with `+` and are kept as E.164. Returns null when invalid.
 */
export function normalizeEmployeePhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-().]/g, '');
  if (!compact) return null;
  const bd = /^(?:\+?88)?(01[3-9]\d{8})$/.exec(compact);
  if (bd) return bd[1];
  if (/^\+(?!880)[1-9]\d{7,14}$/.test(compact)) return compact;
  return null;
}

/** Digits only; BD NIDs are 10 (smart card), 13 or 17 (legacy) digits. */
export function normalizeNid(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '');
  return /^(?:\d{10}|\d{13}|\d{17})$/.test(digits) ? digits : null;
}

function todayInDhaka(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

/** Null when OK, otherwise a user-facing message. */
export function dateOfBirthError(value: string, today: string = todayInDhaka()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Use YYYY-MM-DD';
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return 'Not a real date';
  }
  if (value < '1900-01-01') return 'Date of birth is too far in the past';
  if (value > today) return 'Date of birth cannot be in the future';
  const [ty, tm, td] = today.split('-').map(Number);
  const age = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  if (age < SELF_SERVICE_MIN_AGE_YEARS) {
    return `Employee must be at least ${SELF_SERVICE_MIN_AGE_YEARS} years old`;
  }
  return null;
}

/**
 * Validate one self-service text field. Returns an error message or null.
 * Empty values are allowed (clears the field).
 */
type TextInputField = Exclude<
  SelfServiceProfileField,
  | 'photo'
  | 'gender'
  | 'employmentType'
  | 'paymentMethod'
  | 'rosterShift'
  | 'offDays'
  | 'rosterBoard'
>;

export function selfServiceFieldError(
  field: TextInputField,
  value: string,
): string | null {
  const v = value.trim();
  if (!v) return null;
  switch (field) {
    case 'phone':
    case 'emergencyContactPhone':
      return normalizeEmployeePhone(v) ? null : PHONE_FORMAT_HINT;
    case 'nid':
      return normalizeNid(v) ? null : NID_FORMAT_HINT;
    case 'dateOfBirth':
      return dateOfBirthError(v);
    case 'address':
      if (v.length < 5) return 'Address is too short';
      return v.length > 500 ? 'Address is too long (max 500)' : null;
    case 'emergencyContactName':
    case 'name':
      if (v.length < 2) return 'Name is too short';
      if (!/\p{L}/u.test(v)) return 'Name must contain letters';
      return v.length > 120 ? 'Name is too long (max 120)' : null;
    case 'email':
      return z.string().email().safeParse(v).success && v.length <= 160
        ? null
        : 'Enter a valid email';
    case 'department':
    case 'designation':
      return v.length > 80 ? 'Too long (max 80)' : null;
    case 'employeeCode':
      return v.length > 60 ? 'Employee ID is too long (max 60)' : null;
    case 'joiningDate':
    case 'lastWorkingDate':
      return realDateError(v);
    case 'devicePin':
      if (v.length > 40) return 'Device PIN is too long (max 40)';
      return /^[A-Za-z0-9_-]+$/.test(v) ? null : 'Device PIN: letters and digits only';
    case 'bankName':
    case 'bankBranch':
      return v.length > 80 ? 'Too long (max 80)' : null;
    case 'bankRoutingNumber':
      return /^\d{9}$/.test(v) ? null : 'Routing number must be 9 digits';
    case 'bankAccount':
      if (v.length > 40) return 'Account number is too long (max 40)';
      return /^[0-9A-Za-z\- ]+$/.test(v)
        ? null
        : 'Account number: digits, letters, dashes only';
    default:
      return null;
  }
}

function realDateError(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Use YYYY-MM-DD';
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return 'Not a real date';
  }
  return value < '1970-01-01' ? 'Date is too far in the past' : null;
}

/** Text input → null when empty, validated with the shared field rule. */
function checkedText(field: TextInputField, max: number) {
  return z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform(emptyToNull)
    .superRefine((v, ctx) => {
      const err = v ? selfServiceFieldError(field, v) : null;
      if (err) ctx.addIssue({ code: 'custom', message: err });
    });
}

function emptyToNull(v: string | null | undefined): string | null | undefined {
  if (v === undefined) return undefined;
  const t = v?.trim();
  return t ? t : null;
}

const phoneInput = z
  .string()
  .max(40)
  .nullable()
  .optional()
  .transform(emptyToNull)
  .superRefine((v, ctx) => {
    if (v && !normalizeEmployeePhone(v)) {
      ctx.addIssue({ code: 'custom', message: PHONE_FORMAT_HINT });
    }
  })
  .transform((v) => (v ? normalizeEmployeePhone(v) : v));

/** Text fields an employee can submit (photo goes through its own upload endpoint). */
export const updateMyProfilePayloadSchema = z
  .object({
    phone: phoneInput,
    address: z
      .string()
      .max(600)
      .nullable()
      .optional()
      .transform(emptyToNull)
      .superRefine((v, ctx) => {
        const err = v ? selfServiceFieldError('address', v) : null;
        if (err) ctx.addIssue({ code: 'custom', message: err });
      }),
    emergencyContactName: z
      .string()
      .max(200)
      .nullable()
      .optional()
      .transform(emptyToNull)
      .superRefine((v, ctx) => {
        const err = v ? selfServiceFieldError('emergencyContactName', v) : null;
        if (err) ctx.addIssue({ code: 'custom', message: err });
      }),
    emergencyContactPhone: phoneInput,
    dateOfBirth: z
      .string()
      .nullable()
      .optional()
      .transform(emptyToNull)
      .superRefine((v, ctx) => {
        const err = v ? dateOfBirthError(v) : null;
        if (err) ctx.addIssue({ code: 'custom', message: err });
      }),
    gender: employeeGenderSchema.nullable().optional(),
    nid: z
      .string()
      .max(40)
      .nullable()
      .optional()
      .transform(emptyToNull)
      .superRefine((v, ctx) => {
        if (v && !normalizeNid(v)) ctx.addIssue({ code: 'custom', message: NID_FORMAT_HINT });
      })
      .transform((v) => (v ? normalizeNid(v) : v)),
    name: z
      .string()
      .max(200)
      .optional()
      .transform((v) => (v === undefined ? undefined : v.trim()))
      .superRefine((v, ctx) => {
        if (v === undefined) return;
        const err = v ? selfServiceFieldError('name', v) : 'Name is required';
        if (err) ctx.addIssue({ code: 'custom', message: err });
      }),
    employeeCode: checkedText('employeeCode', 80),
    email: checkedText('email', 200).transform((v) => (v ? v.toLowerCase() : v)),
    department: checkedText('department', 120),
    designation: checkedText('designation', 120),
    employmentType: employmentTypeSchema.nullable().optional(),
    joiningDate: checkedText('joiningDate', 20),
    lastWorkingDate: checkedText('lastWorkingDate', 20),
    devicePin: z
      .string()
      .max(60)
      .optional()
      .transform((v) => (v === undefined ? undefined : v.trim()))
      .superRefine((v, ctx) => {
        if (v === undefined) return;
        const err = v ? selfServiceFieldError('devicePin', v) : 'Device PIN is required';
        if (err) ctx.addIssue({ code: 'custom', message: err });
      }),
    managerUserId: z.string().uuid('Pick a line manager from the list').nullable().optional(),
    grossSalaryBdt: z
      .number()
      .int('Whole taka only')
      .positive('Gross salary must be more than 0')
      .max(10_000_000)
      .optional(),
    paymentMethod: salaryPaymentMethodSchema.nullable().optional(),
    bankName: checkedText('bankName', 80),
    bankBranch: checkedText('bankBranch', 80),
    bankRoutingNumber: checkedText('bankRoutingNumber', 20),
    bankAccount: checkedText('bankAccount', 40),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.joiningDate && v.lastWorkingDate && v.lastWorkingDate < v.joiningDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'Last working date must be on or after joining date',
        path: ['lastWorkingDate'],
      });
    }
    const method = v.paymentMethod;
    if (method === 'bank' && v.bankRoutingNumber) {
      const err = selfServiceFieldError('bankRoutingNumber', v.bankRoutingNumber);
      if (err) {
        ctx.addIssue({ code: 'custom', message: err, path: ['bankRoutingNumber'] });
      }
    }
  });
export type UpdateMyProfilePayload = z.input<typeof updateMyProfilePayloadSchema>;
export type UpdateMyProfileParsed = z.output<typeof updateMyProfilePayloadSchema>;

export const profileChangeItemSchema = z.object({
  field: profileChangeFieldSchema,
  from: z.string().nullable(),
  to: z.string().nullable(),
});
export type ProfileChangeItem = z.infer<typeof profileChangeItemSchema>;

export const profileChangeRequestStatusSchema = z.enum([
  'applied',
  'pending',
  'approved',
  'rejected',
  'cancelled',
  /** HR edited the employee record directly (audit only, no approval). */
  'hr_updated',
]);
export type ProfileChangeRequestStatus = z.infer<
  typeof profileChangeRequestStatusSchema
>;

/**
 * Why a pending request needs a second look before approving:
 * - stale: the profile changed after the employee asked (usually HR edited it)
 * - locked: HR has since locked this field for self-service
 */
export const profileChangeWarningSchema = z.object({
  field: profileChangeFieldSchema,
  kind: z.enum(['stale', 'locked']),
  /** Value on the profile right now (for stale). */
  current: z.string().nullable(),
});
export type ProfileChangeWarning = z.infer<typeof profileChangeWarningSchema>;

export const employeeProfileChangeRequestSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  requestedByUserId: z.string(),
  requestedByName: z.string().nullable(),
  changes: z.array(profileChangeItemSchema),
  photoUrl: z.string().nullable(),
  status: profileChangeRequestStatusSchema,
  reviewNote: z.string().nullable(),
  reviewedByUserId: z.string().nullable(),
  reviewedByName: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  /** Only for pending requests. Approving requires `acknowledgeWarnings`. */
  warnings: z.array(profileChangeWarningSchema),
});
export type EmployeeProfileChangeRequest = z.infer<
  typeof employeeProfileChangeRequestSchema
>;

export const employeeProfileChangeQueueItemSchema = z.object({
  id: z.string(),
  employeeName: z.string(),
  fieldCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type EmployeeProfileChangeQueueItem = z.infer<
  typeof employeeProfileChangeQueueItemSchema
>;

export const employeeProfileChangeQueueSchema = z.object({
  pendingCount: z.number().int().nonnegative(),
  items: z.array(employeeProfileChangeQueueItemSchema),
});
export type EmployeeProfileChangeQueue = z.infer<
  typeof employeeProfileChangeQueueSchema
>;

export const reviewProfileChangeRequestPayloadSchema = z.object({
  reviewNote: z.string().trim().max(500).optional().nullable(),
  /** Approve even though the request has stale/locked warnings. */
  acknowledgeWarnings: z.boolean().optional(),
});
export type ReviewProfileChangeRequestPayload = z.infer<
  typeof reviewProfileChangeRequestPayloadSchema
>;

export const PROFILE_REQUEST_BULK_MAX = 50;

export const bulkApproveProfileRequestsPayloadSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(PROFILE_REQUEST_BULK_MAX),
});
export type BulkApproveProfileRequestsPayload = z.infer<
  typeof bulkApproveProfileRequestsPayloadSchema
>;

export const bulkApproveProfileRequestsResultSchema = z.object({
  approved: z.array(z.string()),
  skipped: z.array(z.object({ id: z.string(), reason: z.string() })),
});
export type BulkApproveProfileRequestsResult = z.infer<
  typeof bulkApproveProfileRequestsResultSchema
>;

/** Result of an employee save: what applied now vs what went to HR. */
export const myProfileUpdateResultSchema = z.object({
  applied: z.array(profileChangeFieldSchema),
  pendingApproval: z.array(profileChangeFieldSchema),
});
export type MyProfileUpdateResult = z.infer<typeof myProfileUpdateResultSchema>;

/** Pick-lists and salary for unlocked job fields (empty when the field is locked). */
export const selfServiceMeOptionsSchema = z.object({
  departments: z.array(z.string()),
  designations: z.array(z.string()),
  managers: z.array(z.object({ id: z.string(), name: z.string() })),
  salary: z
    .object({
      grossBdt: z.number().nullable(),
      /** Null when editable; otherwise why the employee can't change it. */
      blockedReason: z.string().nullable(),
    })
    .nullable(),
});
export type SelfServiceMeOptions = z.infer<typeof selfServiceMeOptionsSchema>;

// ── Roster self-select ──────────────────────────────────────────────────────

export const WEEKDAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** [5, 6] → "Fri, Sat" (week order Sat → Fri, BD style). */
export function formatOffDays(days: readonly number[]): string {
  const order = [6, 0, 1, 2, 3, 4, 5];
  return order
    .filter((d) => days.includes(d))
    .map((d) => WEEKDAY_SHORT_LABELS[d])
    .join(', ');
}

export const rosterPreferenceSchema = z.object({
  effectiveFrom: ymd,
  shiftTemplateId: z.string().nullable(),
  shiftName: z.string().nullable(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  /** JS weekdays 0=Sun … 6=Sat. Empty = office weekend. */
  offDays: z.array(z.number().int().min(0).max(6)),
});
export type RosterPreference = z.infer<typeof rosterPreferenceSchema>;

export const myRosterSelectionSchema = z.object({
  /** What applies today (null = office hours + office weekend). */
  current: rosterPreferenceSchema.nullable(),
  /** Saved change that starts on a later day. */
  upcoming: rosterPreferenceSchema.nullable(),
  shifts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      color: z.string().nullable(),
      /** False = HR retired it; only listed because this employee is still on it. */
      isActive: z.boolean(),
    }),
  ),
  officeWeekendDays: z.array(z.number().int()),
  officeHours: z.object({ startTime: z.string(), endTime: z.string() }),
  maxOffDaysPerWeek: z.number().int(),
  maxOffPerDay: z.number().int().nullable(),
  /** Weekdays already at the per-day limit (other employees), so they can't be picked. */
  fullOffDays: z.array(z.number().int()),
});
export type MyRosterSelection = z.infer<typeof myRosterSelectionSchema>;

export const updateMyRosterPayloadSchema = z
  .object({
    /** Null = office hours. */
    shiftTemplateId: z.string().min(1).nullable(),
    /** Empty = office weekend. */
    offDays: z.array(z.number().int().min(0).max(6)).max(6),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (new Set(v.offDays).size !== v.offDays.length) {
      ctx.addIssue({ code: 'custom', message: 'Each off day only once', path: ['offDays'] });
    }
  });
export type UpdateMyRosterPayload = z.infer<typeof updateMyRosterPayloadSchema>;
