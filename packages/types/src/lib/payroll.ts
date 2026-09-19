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
  updatedAt: z.string().optional(),
});
export type PayrollOrgSettings = z.infer<typeof payrollOrgSettingsSchema>;

export const updatePayrollOrgSettingsPayloadSchema = z.object({
  deductionBase: payrollDeductionBaseSchema,
  workingDaysMode: payrollWorkingDaysModeSchema,
  fixedWorkingDays: z.number().int().min(1).max(31),
  lateEveryDays: z.number().int().min(0).max(31),
  lateDeductDays: z.number().finite().min(0).max(31),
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

export const salaryAllowanceAmountSchema = z.object({
  allowanceTypeId: z.string(),
  name: z.string().optional(),
  amountBdt: money,
});
export type SalaryAllowanceAmount = z.infer<typeof salaryAllowanceAmountSchema>;

export const employeeSalaryProfileSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  employeeCode: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  basicBdt: money,
  /** @deprecated Prefer `allowances` — kept for older clients */
  houseRentBdt: money,
  medicalBdt: money,
  conveyanceBdt: money,
  lunchBdt: money,
  otherAllowanceBdt: money,
  allowances: z.array(salaryAllowanceAmountSchema),
  allowancesTotalBdt: money,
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

export const upsertEmployeeSalaryProfilePayloadSchema = z.object({
  employeeId: z.string().min(1),
  basicBdt: money,
  /** Dynamic org allowance amounts (preferred). */
  allowances: z
    .array(
      z.object({
        allowanceTypeId: z.string().min(1),
        amountBdt: money,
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
  unpaidLeaveDays: z.number().nonnegative(),
  lateCount: z.number().int().nonnegative(),
  earlyLeaveCount: z.number().int().nonnegative(),
  expectedWorkingDays: z.number().int().positive(),
  absentDeductionBdt: money,
  unpaidLeaveDeductionBdt: money,
  latePenaltyBdt: money,
  grossBdt: money,
  deductionsBdt: money,
  netBdt: z.number().finite(),
  breakdown: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type PayrollLine = z.infer<typeof payrollLineSchema>;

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
