import { z } from 'zod';

const yearMonth = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM');
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const money = z.number().finite().min(0).max(10_000_000);

export const payrollPeriodStatusSchema = z.enum([
  'draft',
  'approved',
  'paid',
]);
export type PayrollPeriodStatus = z.infer<typeof payrollPeriodStatusSchema>;

export const payrollDeductionBaseSchema = z.enum(['basic', 'gross']);
export type PayrollDeductionBase = z.infer<typeof payrollDeductionBaseSchema>;

export const payrollWorkingDaysModeSchema = z.enum(['fixed', 'calendar']);
export type PayrollWorkingDaysMode = z.infer<
  typeof payrollWorkingDaysModeSchema
>;

export const payrollOrgSettingsSchema = z.object({
  deductionBase: payrollDeductionBaseSchema,
  workingDaysMode: payrollWorkingDaysModeSchema,
  fixedWorkingDays: z.number().int().min(1).max(31),
  lateEveryDays: z.number().int().min(0).max(31),
  lateDeductDays: z.number().finite().min(0).max(31),
  /** 0 = early-leave pay cut disabled */
  earlyLeaveEveryDays: z.number().int().min(0).max(31),
  earlyLeaveDeductDays: z.number().finite().min(0).max(31),
  overtimeEnabled: z.boolean(),
  overtimeGraceMinutes: z.number().int().min(0).max(240),
  overtimeHoursPerDay: z.number().finite().min(1).max(24),
  overtimeMultiplier: z.number().finite().min(1).max(5),
  ppcRequireSeparateApprover: z.boolean(),
  updatedAt: z.string().optional(),
});
export type PayrollOrgSettings = z.infer<typeof payrollOrgSettingsSchema>;

export const updatePayrollOrgSettingsPayloadSchema = z.object({
  deductionBase: payrollDeductionBaseSchema,
  workingDaysMode: payrollWorkingDaysModeSchema,
  fixedWorkingDays: z.number().int().min(1).max(31),
  lateEveryDays: z.number().int().min(0).max(31),
  lateDeductDays: z.number().finite().min(0).max(31),
  earlyLeaveEveryDays: z.number().int().min(0).max(31),
  earlyLeaveDeductDays: z.number().finite().min(0).max(31),
  overtimeEnabled: z.boolean(),
  overtimeGraceMinutes: z.number().int().min(0).max(240),
  overtimeHoursPerDay: z.number().finite().min(1).max(24),
  overtimeMultiplier: z.number().finite().min(1).max(5),
  ppcRequireSeparateApprover: z.boolean(),
});
export type UpdatePayrollOrgSettingsPayload = z.infer<
  typeof updatePayrollOrgSettingsPayloadSchema
>;

export const payrollAllowanceTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullable().optional(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PayrollAllowanceType = z.infer<typeof payrollAllowanceTypeSchema>;

export const createPayrollAllowanceTypePayloadSchema = z.object({
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().min(1).max(40).optional().nullable(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});
export type CreatePayrollAllowanceTypePayload = z.infer<
  typeof createPayrollAllowanceTypePayloadSchema
>;

export const updatePayrollAllowanceTypePayloadSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  code: z.string().trim().min(1).max(40).optional().nullable(),
  sortOrder: z.number().int().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
});
export type UpdatePayrollAllowanceTypePayload = z.infer<
  typeof updatePayrollAllowanceTypePayloadSchema
>;

export const salaryAllowanceModeSchema = z.enum([
  'fixed',
  'percent_basic',
  'percent_gross',
]);
export type SalaryAllowanceMode = z.infer<typeof salaryAllowanceModeSchema>;

export const salaryAllowanceAmountSchema = z.object({
  allowanceTypeId: z.string(),
  name: z.string().optional(),
  /** Resolved money amount (always present after mapping). */
  amountBdt: money,
  mode: salaryAllowanceModeSchema.optional(),
  /** Used when mode is percent_basic or percent_gross. */
  percent: z.number().finite().min(0).max(100).optional(),
});
export type SalaryAllowanceAmount = z.infer<typeof salaryAllowanceAmountSchema>;

export const employeeSalaryProfileSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  employeeCode: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  basicBdt: money,
  /** When set with basicPercent, basic is derived as gross * basicPercent/100. */
  basicPercent: z.number().finite().min(0).max(100).nullable().optional(),
  /** @deprecated Prefer `allowances` — kept for older clients */
  houseRentBdt: money,
  medicalBdt: money,
  conveyanceBdt: money,
  lunchBdt: money,
  otherAllowanceBdt: money,
  allowances: z.array(salaryAllowanceAmountSchema),
  allowancesTotalBdt: money,
  /**
   * Contractual gross when configured; otherwise basic + allowances.
   * Payroll line gross still uses basic + allowances + incentive.
   */
  grossBdt: money,
  expectedWorkingDays: z.number().int().min(1).max(31),
  latePenaltyBdt: money,
  effectiveFrom: ymd,
  effectiveTo: ymd.nullable().optional(),
  notes: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EmployeeSalaryProfile = z.infer<typeof employeeSalaryProfileSchema>;

export const listPayrollProfilesQuerySchema = z.object({
  employeeId: z.string().min(1).optional(),
  /** Employee name / code / department search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListPayrollProfilesQuery = z.infer<
  typeof listPayrollProfilesQuerySchema
>;

export const payrollProfileListResultSchema = z.object({
  items: z.array(employeeSalaryProfileSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PayrollProfileListResult = z.infer<
  typeof payrollProfileListResultSchema
>;

export const upsertEmployeeSalaryProfilePayloadSchema = z.object({
  employeeId: z.string().min(1),
  basicBdt: money,
  /** Contractual gross salary (optional). */
  grossBdt: money.optional(),
  /** When set with grossBdt, basic = gross * basicPercent/100. */
  basicPercent: z.number().finite().min(0).max(100).optional().nullable(),
  /** Dynamic org allowance amounts (preferred). */
  allowances: z
    .array(
      z.object({
        allowanceTypeId: z.string().min(1),
        amountBdt: money.optional().default(0),
        mode: salaryAllowanceModeSchema.optional().default('fixed'),
        percent: z.number().finite().min(0).max(100).optional(),
      }),
    )
    .max(20)
    .optional(),
  /** @deprecated Legacy fixed fields — still accepted */
  houseRentBdt: money.optional(),
  medicalBdt: money.optional(),
  conveyanceBdt: money.optional(),
  lunchBdt: money.optional(),
  otherAllowanceBdt: money.optional(),
  expectedWorkingDays: z.number().int().min(1).max(31).optional(),
  latePenaltyBdt: money.optional(),
  effectiveFrom: ymd,
  effectiveTo: ymd.nullable().optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});
export type UpsertEmployeeSalaryProfilePayload = z.infer<
  typeof upsertEmployeeSalaryProfilePayloadSchema
>;

export const payrollLineSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  userId: z.string().nullable().optional(),
  employeeName: z.string(),
  employeeCode: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  basicBdt: money,
  allowancesBdt: money,
  incentiveBdt: money,
  attendanceBonusBdt: money,
  specialBonusBdt: money,
  absentDays: z.number().nonnegative(),
  notEmployedDays: z.number().nonnegative().optional().default(0),
  unpaidLeaveDays: z.number().nonnegative(),
  lateCount: z.number().int().nonnegative(),
  earlyLeaveCount: z.number().int().nonnegative(),
  expectedWorkingDays: z.number().int().positive(),
  absentDeductionBdt: money,
  notEmployedDeductionBdt: money.optional().default(0),
  unpaidLeaveDeductionBdt: money,
  latePenaltyBdt: money,
  earlyLeaveDeductionBdt: money.optional().default(0),
  overtimeMinutes: z.number().int().nonnegative().optional().default(0),
  overtimePayBdt: money.optional().default(0),
  productPurchaseDeductionBdt: money.optional().default(0),
  grossBdt: money,
  deductionsBdt: money,
  netBdt: z.number().finite(),
  breakdown: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type PayrollLine = z.infer<typeof payrollLineSchema>;

export const listPayrollLinesQuerySchema = z.object({
  yearMonth: yearMonth,
  /** Employee name / code / department search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
});
export type ListPayrollLinesQuery = z.infer<typeof listPayrollLinesQuerySchema>;

export const payrollLineListResultSchema = z.object({
  items: z.array(payrollLineSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PayrollLineListResult = z.infer<
  typeof payrollLineListResultSchema
>;

export const payrollPeriodSchema = z.object({
  id: z.string(),
  yearMonth: yearMonth,
  status: payrollPeriodStatusSchema,
  totalGrossBdt: money,
  totalDeductionsBdt: money,
  totalIncentiveBdt: money,
  totalNetBdt: z.number().finite(),
  lineCount: z.number().int().nonnegative(),
  calculatedAt: z.string(),
  approvedAt: z.string().nullable().optional(),
  approvedByName: z.string().nullable().optional(),
  paidAt: z.string().nullable().optional(),
  paidByName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  lines: z.array(payrollLineSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PayrollPeriod = z.infer<typeof payrollPeriodSchema>;

export const generatePayrollPeriodPayloadSchema = z.object({
  yearMonth: yearMonth,
  notes: z.string().trim().max(1000).optional().nullable(),
  force: z.boolean().optional(),
});
export type GeneratePayrollPeriodPayload = z.infer<
  typeof generatePayrollPeriodPayloadSchema
>;

/** Soft cap for org-defined allowance types. */
export const PAYROLL_MAX_ALLOWANCE_TYPES = 20;
