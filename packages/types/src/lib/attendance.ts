import { z } from 'zod';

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

export const attendanceEmployeeSchema = z.object({
  id: z.string(),
  devicePin: z.string(),
  name: z.string(),
  employeeCode: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  userId: z.string().nullable().optional(),
  userName: z.string().nullable().optional(),
  userEmail: z.string().nullable().optional(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AttendanceEmployee = z.infer<typeof attendanceEmployeeSchema>;

export const createAttendanceEmployeePayloadSchema = z
  .object({
    devicePin: z.string().trim().min(1).max(40),
    name: z.string().trim().max(120).optional().nullable(),
    employeeCode: z.string().trim().max(60).optional().nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    department: z.string().trim().max(80).optional().nullable(),
    userId: z.string().uuid().optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.userId && !value.name?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Name is required when no CRM user is linked',
        path: ['name'],
      });
    }
  });
export type CreateAttendanceEmployeePayload = z.infer<
  typeof createAttendanceEmployeePayloadSchema
>;

export const updateAttendanceEmployeePayloadSchema = z.object({
  devicePin: z.string().trim().min(1).max(40).optional(),
  name: z.string().trim().max(120).optional().nullable(),
  employeeCode: z.string().trim().max(60).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  department: z.string().trim().max(80).optional().nullable(),
  userId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().optional(),
});
export type UpdateAttendanceEmployeePayload = z.infer<
  typeof updateAttendanceEmployeePayloadSchema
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

const hhMm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24h)');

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
  'no_shift',
]);
export type AttendanceDayStatus = z.infer<typeof attendanceDayStatusSchema>;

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
  isLate: z.boolean(),
  isEarlyLeave: z.boolean(),
  punchCount: z.number().int().nonnegative(),
});
export type AttendanceDailyRow = z.infer<typeof attendanceDailyRowSchema>;

export const attendancePeriodSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  employeeId: z.string().nullable().optional(),
  presentDays: z.number().int().nonnegative(),
  absentDays: z.number().int().nonnegative(),
  weekendDays: z.number().int().nonnegative(),
  lateCheckIns: z.number().int().nonnegative(),
  earlyCheckOuts: z.number().int().nonnegative(),
  totalWorkedMinutes: z.number().int().nonnegative(),
  workingDays: z.number().int().nonnegative(),
});
export type AttendancePeriodSummary = z.infer<
  typeof attendancePeriodSummarySchema
>;

export const DEFAULT_ATTENDANCE_POLICY: AttendancePolicy = {
  workStartTime: '10:00',
  workEndTime: '19:00',
  lateGraceMinutes: 10,
  earlyLeaveGraceMinutes: 10,
  weekendDays: [5, 6],
  timezone: 'Asia/Dhaka',
};
