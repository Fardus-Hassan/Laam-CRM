import { z } from 'zod';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hmTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24h)');

function parseHm(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export const shiftTemplateSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  startTime: hmTime,
  endTime: hmTime,
  /**
   * Late grace after shift start (minutes). Used for attendance late/absent
   * instead of the org-wide policy when this shift is scheduled.
   */
  bufferMinutes: z.number().int().min(0).max(180),
  color: z.string().nullable().optional(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  /** True when end is earlier than start (e.g. 22:00–06:00). */
  isOvernight: z.boolean(),
  /** Set on deactivate: employees whose own pick is this shift (they keep it). */
  pickedByEmployees: z.number().int().optional(),
  /** Roster days (any date) that reference this shift. */
  usedInRosterDays: z.number().int().optional(),
  /** Employee shift preferences (current or historical) that reference this shift. */
  usedInEmployeePrefs: z.number().int().optional(),
  /** Used on a day before today — hours are locked so past attendance is not rewritten. */
  usedOnPastDays: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ShiftTemplate = z.infer<typeof shiftTemplateSchema>;

const shiftTemplatePayloadBaseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/i, 'Use letters, numbers, _ or -'),
  startTime: hmTime,
  endTime: hmTime,
  /** Late buffer / grace minutes after start (0–180). Default 10. */
  bufferMinutes: z.number().int().min(0).max(180).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Use #RRGGBB')
    .optional()
    .nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const createShiftTemplatePayloadSchema = shiftTemplatePayloadBaseSchema.refine(
  (v) => v.startTime !== v.endTime,
  {
    message: 'Start and end time must differ',
    path: ['endTime'],
  },
);
export type CreateShiftTemplatePayload = z.infer<
  typeof createShiftTemplatePayloadSchema
>;

export const updateShiftTemplatePayloadSchema = shiftTemplatePayloadBaseSchema
  .omit({ code: true })
  .partial()
  .superRefine((v, ctx) => {
    if (v.startTime != null && v.endTime != null && v.startTime === v.endTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'Start and end time must differ',
        path: ['endTime'],
      });
    }
  });
export type UpdateShiftTemplatePayload = z.infer<
  typeof updateShiftTemplatePayloadSchema
>;

export const rosterAssignmentSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  date: ymd,
  shiftTemplateId: z.string().nullable(),
  shiftTemplateName: z.string().nullable(),
  shiftTemplateCode: z.string().nullable(),
  shiftColor: z.string().nullable().optional(),
  isOff: z.boolean(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  /** Resolved display hours (template or inline). Null when off / unset. */
  effectiveStartTime: z.string().nullable(),
  effectiveEndTime: z.string().nullable(),
  note: z.string().nullable(),
  /** hr = set on the roster board · employee = picked by the employee in My profile */
  source: z.enum(['hr', 'employee']).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RosterAssignment = z.infer<typeof rosterAssignmentSchema>;

const assignmentBodyBase = z.object({
  employeeId: z.string().min(1),
  date: ymd,
  shiftTemplateId: z.string().min(1).optional().nullable(),
  isOff: z.boolean().optional(),
  startTime: hmTime.optional().nullable(),
  endTime: hmTime.optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
});

function refineAssignmentBody(
  v: {
    isOff?: boolean;
    shiftTemplateId?: string | null;
    startTime?: string | null;
    endTime?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  const isOff = v.isOff === true;
  if (isOff) {
    if (v.shiftTemplateId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Day off cannot include a shift template',
        path: ['shiftTemplateId'],
      });
    }
    if (v.startTime || v.endTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'Day off cannot include custom hours',
        path: ['startTime'],
      });
    }
    return;
  }
  const hasTemplate = Boolean(v.shiftTemplateId?.trim());
  const hasStart = Boolean(v.startTime?.trim());
  const hasEnd = Boolean(v.endTime?.trim());
  if (!hasTemplate && !(hasStart && hasEnd)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Pick a shift template or set both start and end times',
      path: ['shiftTemplateId'],
    });
  }
  if (hasStart !== hasEnd) {
    ctx.addIssue({
      code: 'custom',
      message: 'Custom hours require both start and end',
      path: ['endTime'],
    });
  }
  if (hasStart && hasEnd && v.startTime === v.endTime) {
    ctx.addIssue({
      code: 'custom',
      message: 'Start and end time must differ',
      path: ['endTime'],
    });
  }
}

export const upsertRosterAssignmentPayloadSchema = assignmentBodyBase.superRefine(
  refineAssignmentBody,
);
export type UpsertRosterAssignmentPayload = z.infer<
  typeof upsertRosterAssignmentPayloadSchema
>;

/** Employee self-service: one calendar day (shift template or off only). */
export const upsertMyRosterDayPayloadSchema = z
  .object({
    date: ymd,
    shiftTemplateId: z.string().min(1).optional().nullable(),
    isOff: z.boolean().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const isOff = v.isOff === true;
    if (isOff) {
      if (v.shiftTemplateId) {
        ctx.addIssue({
          code: 'custom',
          message: 'Day off cannot include a shift template',
          path: ['shiftTemplateId'],
        });
      }
      return;
    }
    if (!v.shiftTemplateId?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Pick a shift or mark the day off',
        path: ['shiftTemplateId'],
      });
    }
  });
export type UpsertMyRosterDayPayload = z.infer<
  typeof upsertMyRosterDayPayloadSchema
>;

export const bulkUpsertMyRosterDayPayloadSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            date: ymd,
            shiftTemplateId: z.string().min(1).optional().nullable(),
            isOff: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(93),
  })
  .superRefine((payload, ctx) => {
    payload.items.forEach((item, i) => {
      const isOff = item.isOff === true;
      if (isOff) {
        if (item.shiftTemplateId) {
          ctx.addIssue({
            code: 'custom',
            message: 'Day off cannot include a shift template',
            path: ['items', i, 'shiftTemplateId'],
          });
        }
        return;
      }
      if (!item.shiftTemplateId?.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: 'Pick a shift or mark the day off',
          path: ['items', i, 'shiftTemplateId'],
        });
      }
    });
  });
export type BulkUpsertMyRosterDayPayload = z.infer<
  typeof bulkUpsertMyRosterDayPayloadSchema
>;

export const bulkUpsertRosterAssignmentsPayloadSchema = z
  .object({
    items: z.array(assignmentBodyBase).min(1).max(500),
  })
  .superRefine((payload, ctx) => {
    payload.items.forEach((item, i) => {
      const isOff = item.isOff === true;
      if (isOff) {
        if (item.shiftTemplateId) {
          ctx.addIssue({
            code: 'custom',
            message: 'Day off cannot include a shift template',
            path: ['items', i, 'shiftTemplateId'],
          });
        }
        if (item.startTime || item.endTime) {
          ctx.addIssue({
            code: 'custom',
            message: 'Day off cannot include custom hours',
            path: ['items', i, 'startTime'],
          });
        }
        return;
      }
      const hasTemplate = Boolean(item.shiftTemplateId?.trim());
      const hasStart = Boolean(item.startTime?.trim());
      const hasEnd = Boolean(item.endTime?.trim());
      if (!hasTemplate && !(hasStart && hasEnd)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Pick a shift template or set both start and end times',
          path: ['items', i, 'shiftTemplateId'],
        });
      }
      if (hasStart !== hasEnd) {
        ctx.addIssue({
          code: 'custom',
          message: 'Custom hours require both start and end',
          path: ['items', i, 'endTime'],
        });
      }
      if (hasStart && hasEnd && item.startTime === item.endTime) {
        ctx.addIssue({
          code: 'custom',
          message: 'Start and end time must differ',
          path: ['items', i, 'endTime'],
        });
      }
    });
  });
export type BulkUpsertRosterAssignmentsPayload = z.infer<
  typeof bulkUpsertRosterAssignmentsPayloadSchema
>;

export const copyRosterWeekPayloadSchema = z
  .object({
    sourceFrom: ymd,
    sourceTo: ymd,
    targetFrom: ymd,
    employeeIds: z.array(z.string().min(1)).max(200).optional(),
  })
  .refine((v) => v.sourceFrom <= v.sourceTo, {
    message: 'sourceFrom must be on or before sourceTo',
    path: ['sourceTo'],
  })
  .refine((v) => {
    const days =
      (Date.parse(`${v.sourceTo}T00:00:00Z`) -
        Date.parse(`${v.sourceFrom}T00:00:00Z`)) /
      86_400_000;
    return days >= 0 && days <= 31;
  }, {
    message: 'Source range must be 1–32 days',
    path: ['sourceTo'],
  });
export type CopyRosterWeekPayload = z.infer<typeof copyRosterWeekPayloadSchema>;

export const rosterOnDutyItemSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  date: ymd,
  shiftLabel: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  shiftColor: z.string().nullable().optional(),
  isOvernight: z.boolean(),
});
export type RosterOnDutyItem = z.infer<typeof rosterOnDutyItemSchema>;

export const rosterMismatchKindSchema = z.enum([
  'worked_on_off',
  'absent_on_duty',
  'no_assignment',
]);
export type RosterMismatchKind = z.infer<typeof rosterMismatchKindSchema>;

export const rosterMismatchItemSchema = z.object({
  kind: rosterMismatchKindSchema,
  date: ymd,
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  message: z.string(),
  rosterLabel: z.string().nullable(),
  attendanceStatus: z.string().nullable(),
});
export type RosterMismatchItem = z.infer<typeof rosterMismatchItemSchema>;

/** Compact roster vs attendance snapshot for the dashboard. */
export const rosterTodayCoverageSchema = z.object({
  date: ymd,
  onDutyCount: z.number().int().nonnegative(),
  mismatchCount: z.number().int().nonnegative(),
  mismatches: z.array(rosterMismatchItemSchema),
});
export type RosterTodayCoverage = z.infer<typeof rosterTodayCoverageSchema>;

export const rosterBoardEmployeeSchema = z.object({
  employeeId: z.string(),
  employeeName: z.string(),
  devicePin: z.string(),
  department: z.string().nullable().optional(),
  days: z.record(z.string(), rosterAssignmentSchema.nullable()),
});
export type RosterBoardEmployee = z.infer<typeof rosterBoardEmployeeSchema>;

export const listRosterBoardQuerySchema = z.object({
  from: ymd,
  to: ymd,
  employeeId: z.string().min(1).optional(),
  /** Name / PIN / department / employee code (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListRosterBoardQuery = z.infer<typeof listRosterBoardQuerySchema>;

export const rosterBoardSchema = z.object({
  from: ymd,
  to: ymd,
  templates: z.array(shiftTemplateSchema),
  employees: z.array(rosterBoardEmployeeSchema),
  holidays: z.array(ymd),
  weekendDays: z.array(z.number().int().min(0).max(6)),
  /** Matching active employees (after q / employeeId filters). */
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  /** Assignment cells in range for all matching employees (not just this page). */
  assignmentCount: z.number().int().nonnegative(),
});
export type RosterBoard = z.infer<typeof rosterBoardSchema>;

/** Shared helper for API/UI overnight detection. */
export function isOvernightShift(startTime: string, endTime: string): boolean {
  return parseHm(endTime) <= parseHm(startTime);
}
