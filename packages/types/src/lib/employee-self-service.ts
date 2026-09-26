import { z } from 'zod';

import { employeeGenderSchema } from './attendance.js';

/** Profile fields an employee may be allowed to edit themselves. Everything else is HR-only. */
export const SELF_SERVICE_PROFILE_FIELDS = [
  'phone',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'dateOfBirth',
  'gender',
  'nid',
  'photo',
] as const;
export const selfServiceProfileFieldSchema = z.enum(SELF_SERVICE_PROFILE_FIELDS);
export type SelfServiceProfileField = z.infer<typeof selfServiceProfileFieldSchema>;

export const SELF_SERVICE_FIELD_LABELS: Record<SelfServiceProfileField, string> = {
  phone: 'Phone',
  address: 'Address',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact phone',
  dateOfBirth: 'Date of birth',
  gender: 'Gender',
  nid: 'NID',
  photo: 'Photo',
};

/** HR-only — never editable by the employee, shown for clarity in settings. */
export const SELF_SERVICE_ALWAYS_LOCKED_LABELS = [
  'Name',
  'Email / login',
  'Department',
  'Designation',
  'Joining date',
  'Last working date',
  'Device PIN',
  'Line manager',
  'Shift hours',
  'Salary & payroll',
] as const;

/** locked = read-only · direct = saves immediately · approval = waits for HR */
export const selfServiceFieldModeSchema = z.enum(['locked', 'direct', 'approval']);
export type SelfServiceFieldMode = z.infer<typeof selfServiceFieldModeSchema>;

export const DEFAULT_SELF_SERVICE_FIELD_MODES: Record<
  SelfServiceProfileField,
  SelfServiceFieldMode
> = {
  phone: 'direct',
  address: 'direct',
  emergencyContactName: 'direct',
  emergencyContactPhone: 'direct',
  dateOfBirth: 'approval',
  gender: 'approval',
  nid: 'approval',
  photo: 'approval',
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
export function selfServiceFieldError(
  field: Exclude<SelfServiceProfileField, 'photo' | 'gender'>,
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
      if (v.length < 2) return 'Name is too short';
      if (!/\p{L}/u.test(v)) return 'Name must contain letters';
      return v.length > 120 ? 'Name is too long (max 120)' : null;
  }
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
  })
  .strict();
export type UpdateMyProfilePayload = z.input<typeof updateMyProfilePayloadSchema>;
export type UpdateMyProfileParsed = z.output<typeof updateMyProfilePayloadSchema>;

export const profileChangeItemSchema = z.object({
  field: selfServiceProfileFieldSchema,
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
  field: selfServiceProfileFieldSchema,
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
  applied: z.array(selfServiceProfileFieldSchema),
  pendingApproval: z.array(selfServiceProfileFieldSchema),
});
export type MyProfileUpdateResult = z.infer<typeof myProfileUpdateResultSchema>;
