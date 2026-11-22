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
  /** Day-rate basis for Leave Without Pay / unpaid leave cut. */
  lwpDeductionBase: payrollDeductionBaseSchema.default('basic'),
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
  /** Payroll must be approved by someone other than the person who generated it. */
  payrollRequireSeparateApprover: z.boolean().default(true),
  /** Text the employee when a day counts as late. Amount follows the late rule above. */
  lateSmsEnabled: z.boolean(),
  lateSmsMessage: z.string().max(500),
  /**
   * Day the pay period starts. 1 = calendar month.
   * 26 = the 26th of the previous month to the 25th, named after the month it ends in.
   */
  payCycleStartDay: z.number().int().min(1).max(28),
  /** Sign-off boxes printed under the salary sheet. */
  salarySheetSignatures: z.array(z.lazy(() => salarySheetSignatureSchema)).default([]),
  updatedAt: z.string().optional(),
});

export const salarySheetSignatureSchema = z.object({
  /** e.g. Prepared By */
  label: z.string().trim().min(1).max(40),
  name: z.string().trim().max(80).default(''),
  /** Designation / department under the name */
  title: z.string().trim().max(120).default(''),
});
export type SalarySheetSignature = z.infer<typeof salarySheetSignatureSchema>;

export const DEFAULT_SALARY_SHEET_SIGNATURES: SalarySheetSignature[] = [
  { label: 'Prepared By', name: '', title: '' },
  { label: 'Checked By', name: '', title: '' },
  { label: 'Verified By', name: '', title: '' },
  { label: 'Approved By', name: '', title: '' },
];

export const PAYROLL_MAX_CYCLE_START_DAY = 28;

function clampCycleStartDay(day: number | null | undefined): number {
  const n = Math.trunc(Number(day) || 1);
  return Math.min(PAYROLL_MAX_CYCLE_START_DAY, Math.max(1, n));
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Inclusive YYYY-MM-DD bounds of the pay period named `yearMonth`. */
export function payrollPeriodBounds(
  yearMonth: string,
  startDay?: number | null,
): { from: string; to: string; days: number } {
  const [year, month] = yearMonth.split('-').map(Number) as [number, number];
  const day = clampCycleStartDay(startDay);
  if (day === 1) {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { from: `${yearMonth}-01`, to: `${yearMonth}-${pad2(last)}`, days: last };
  }
  const start = new Date(Date.UTC(year, month - 2, day));
  const end = new Date(Date.UTC(year, month - 1, day - 1));
  return {
    from: `${start.getUTCFullYear()}-${pad2(start.getUTCMonth() + 1)}-${pad2(day)}`,
    to: `${yearMonth}-${pad2(day - 1)}`,
    days: Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1,
  };
}

/** Pay period (YYYY-MM) a work date belongs to. */
export function payrollYearMonthForDate(
  ymd: string,
  startDay?: number | null,
): string {
  const [year, month, date] = ymd.split('-').map(Number) as [number, number, number];
  const day = clampCycleStartDay(startDay);
  if (day === 1 || date < day) return `${year}-${pad2(month)}`;
  const next = new Date(Date.UTC(year, month, 1));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}`;
}

export const DEFAULT_LATE_SMS_MESSAGE =
  '{employee_name} ({employee_id}), you were late on {date} ({late_minutes} min). Late this month: {late_count}. {policy_line} Salary cut for late so far this month: Tk {deducted_amount}. Cut added for this late: Tk {this_deduction}.';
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
  /** Omit to keep the saved value. */
  payrollRequireSeparateApprover: z.boolean().optional(),
  lateSmsEnabled: z.boolean().optional().default(false),
  lateSmsMessage: z.string().trim().max(500).optional().default(''),
  /** Omit to keep the saved start day. */
  payCycleStartDay: z.number().int().min(1).max(28).optional(),
  /** Omit to keep the saved sign-off boxes. */
  salarySheetSignatures: z.array(salarySheetSignatureSchema).max(6).optional(),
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

// ── Org salary structure (one split for everyone; HR enters gross only) ──────

export const salaryStructureItemModeSchema = z.enum([
  'percent_gross',
  'percent_basic',
  'fixed',
]);
export type SalaryStructureItemMode = z.infer<typeof salaryStructureItemModeSchema>;

export const salaryStructureItemSchema = z
  .object({
    allowanceTypeId: z.string().min(1),
    mode: salaryStructureItemModeSchema,
    /** Percent (0–100) for percent modes, BDT for fixed. */
    value: z.number().finite().min(0).max(10_000_000),
  })
  .superRefine((v, ctx) => {
    if (v.mode !== 'fixed' && v.value > 100) {
      ctx.addIssue({ code: 'custom', message: 'Percent must be 0–100', path: ['value'] });
    }
  });
export type SalaryStructureItem = z.infer<typeof salaryStructureItemSchema>;

export const salaryStructurePayloadSchema = z
  .object({
    enabled: z.boolean(),
    basicPercent: z.number().finite().min(1).max(100),
    items: z.array(salaryStructureItemSchema).max(20),
    /** Allowance that receives gross − basic − other parts (e.g. "Other"). */
    remainderAllowanceTypeId: z.string().min(1),
  })
  .superRefine((v, ctx) => {
    const ids = v.items.map((i) => i.allowanceTypeId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'Each allowance can appear only once', path: ['items'] });
    }
    if (ids.includes(v.remainderAllowanceTypeId)) {
      ctx.addIssue({
        code: 'custom',
        message: 'The remainder allowance is filled automatically — remove it from the list',
        path: ['remainderAllowanceTypeId'],
      });
    }
  });
export type SalaryStructurePayload = z.infer<typeof salaryStructurePayloadSchema>;

export const salaryStructureSchema = z.object({
  enabled: z.boolean(),
  basicPercent: z.number(),
  items: z.array(salaryStructureItemSchema),
  remainderAllowanceTypeId: z.string().nullable(),
  /** Lowest gross the structure can split (fixed parts need room). Null = invalid. */
  minGrossBdt: z.number().nullable(),
  updatedAt: z.string().nullable(),
  updatedByName: z.string().nullable(),
});
export type SalaryStructure = z.infer<typeof salaryStructureSchema>;

export const saveSalaryStructureResultSchema = z.object({
  structure: salaryStructureSchema,
  /** Salary profiles whose breakdown now follows the structure. */
  profilesAffected: z.number().int().nonnegative(),
});
export type SaveSalaryStructureResult = z.infer<typeof saveSalaryStructureResultSchema>;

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
  /** Null = follow the org working-days rule. */
  expectedWorkingDays: z.number().int().min(1).max(31).nullable(),
  latePenaltyBdt: money,
  effectiveFrom: ymd,
  effectiveTo: ymd.nullable().optional(),
  notes: z.string().nullable().optional(),
  /** True when basic/allowances come from the org salary structure. */
  structured: z.boolean().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EmployeeSalaryProfile = z.infer<typeof employeeSalaryProfileSchema>;

export const payrollProfileSortBySchema = z.enum([
  'employee',
  'basic',
  'allowances',
  'gross',
  'from',
]);
export type PayrollProfileSortBy = z.infer<typeof payrollProfileSortBySchema>;

export const listPayrollProfilesQuerySchema = z.object({
  employeeId: z.string().min(1).optional(),
  /** Employee name / code / department search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
  sortBy: payrollProfileSortBySchema.optional(),
  /** Default asc when omitted. */
  sortDesc: z.coerce.boolean().optional(),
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
  /** Null or omitted = follow the org working-days rule. */
  expectedWorkingDays: z.number().int().min(1).max(31).nullable().optional(),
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
  otherEarningsBdt: money.optional().default(0),
  otherDeductionsBdt: money.optional().default(0),
  payItems: z.array(z.lazy(() => payrollLinePayItemSchema)).optional().default([]),
  grossBdt: money,
  deductionsBdt: money,
  netBdt: z.number().finite(),
  breakdown: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type PayrollLine = z.infer<typeof payrollLineSchema>;

// ── Pay items: extra earnings / deductions on the salary sheet ───────────────

export const PAYROLL_MAX_PAY_ITEM_TYPES = 30;

export const payrollPayItemKindSchema = z.enum(['earning', 'deduction']);
export type PayrollPayItemKind = z.infer<typeof payrollPayItemKindSchema>;

/** manual = HR types the amount each month; the rest are worked out on generate. */
export const payrollPayItemCalcModeSchema = z.enum([
  'manual',
  'percent_basic',
  'percent_gross',
  'fixed',
]);
export type PayrollPayItemCalcMode = z.infer<typeof payrollPayItemCalcModeSchema>;

export const payrollPayItemTypeSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: payrollPayItemKindSchema,
  calcMode: payrollPayItemCalcModeSchema,
  /** Percent (0–100) for percent modes, BDT for fixed. */
  value: z.number(),
  /** fixed only: applies when total earnings reach this (0 = always). */
  minEarningsBdt: z.number(),
  code: z.string().nullable().optional(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PayrollPayItemType = z.infer<typeof payrollPayItemTypeSchema>;

const payItemRuleFields = {
  calcMode: payrollPayItemCalcModeSchema,
  value: z.number().finite().min(0).max(10_000_000),
  minEarningsBdt: money,
};

function percentWithinRange(
  v: { calcMode?: PayrollPayItemCalcMode; value?: number },
  ctx: z.RefinementCtx,
) {
  if (v.calcMode && v.calcMode.startsWith('percent') && (v.value ?? 0) > 100) {
    ctx.addIssue({ code: 'custom', message: 'Percent must be 0–100', path: ['value'] });
  }
}

export const createPayrollPayItemTypePayloadSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: payrollPayItemKindSchema,
    calcMode: payItemRuleFields.calcMode.default('manual'),
    value: payItemRuleFields.value.default(0),
    minEarningsBdt: payItemRuleFields.minEarningsBdt.default(0),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .superRefine(percentWithinRange);
export type CreatePayrollPayItemTypePayload = z.infer<
  typeof createPayrollPayItemTypePayloadSchema
>;

/** Kind is fixed once created so past salary sheets keep their meaning. */
export const updatePayrollPayItemTypePayloadSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    calcMode: payItemRuleFields.calcMode.optional(),
    value: payItemRuleFields.value.optional(),
    minEarningsBdt: payItemRuleFields.minEarningsBdt.optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine(percentWithinRange);
export type UpdatePayrollPayItemTypePayload = z.infer<
  typeof updatePayrollPayItemTypePayloadSchema
>;

/** What one pay item added to (or took from) one payroll line. */
export const payrollLinePayItemSchema = z.object({
  typeId: z.string(),
  name: z.string(),
  kind: payrollPayItemKindSchema,
  /** Set when the amount is a loan / advance instalment. */
  loanId: z.string().optional(),
  amountBdt: z.number(),
});
export type PayrollLinePayItem = z.infer<typeof payrollLinePayItemSchema>;

export const payrollPayItemEntrySchema = z.object({
  employeeId: z.string(),
  typeId: z.string(),
  yearMonth: yearMonth,
  amountBdt: money,
  note: z.string().nullable().optional(),
  updatedAt: z.string(),
});
export type PayrollPayItemEntry = z.infer<typeof payrollPayItemEntrySchema>;

/** Amount 0 removes the entry. */
export const savePayrollPayItemEntriesPayloadSchema = z.object({
  yearMonth: yearMonth,
  entries: z
    .array(
      z.object({
        employeeId: z.string().min(1),
        typeId: z.string().min(1),
        amountBdt: money,
        note: z.string().trim().max(200).optional().nullable(),
      }),
    )
    .max(5000),
});
export type SavePayrollPayItemEntriesPayload = z.infer<
  typeof savePayrollPayItemEntriesPayloadSchema
>;

export const payrollLineSortBySchema = z.enum([
  'employee',
  'basic',
  'allowances',
  'deductions',
  'net',
]);
export type PayrollLineSortBy = z.infer<typeof payrollLineSortBySchema>;

export const listPayrollLinesQuerySchema = z.object({
  yearMonth: yearMonth,
  /** Employee name / code / department search (server-side). */
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
  sortBy: payrollLineSortBySchema.optional(),
  /** Default asc when omitted. */
  sortDesc: z.coerce.boolean().optional(),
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
  /** Inclusive dates the run covered. */
  periodFrom: ymd,
  periodTo: ymd,
  status: payrollPeriodStatusSchema,
  totalGrossBdt: money,
  totalDeductionsBdt: money,
  totalIncentiveBdt: money,
  totalNetBdt: z.number().finite(),
  lineCount: z.number().int().nonnegative(),
  calculatedAt: z.string(),
  generatedByUserId: z.string().nullable().optional(),
  generatedByName: z.string().nullable().optional(),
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

// ── Audit trail ───────────────────────────────────────────────────────────────

export const payrollActivityEntityTypeSchema = z.enum([
  'settings',
  'pay_item_type',
  'pay_item_entry',
  'period',
  'loan',
  'employee',
]);
export type PayrollActivityEntityType = z.infer<typeof payrollActivityEntityTypeSchema>;

export const payrollActivitySchema = z.object({
  id: z.string(),
  entityType: payrollActivityEntityTypeSchema,
  entityId: z.string().nullable(),
  yearMonth: z.string().nullable(),
  action: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  actorName: z.string().nullable(),
  createdAt: z.string(),
});
export type PayrollActivity = z.infer<typeof payrollActivitySchema>;

export const listPayrollActivitiesQuerySchema = z.object({
  entityType: payrollActivityEntityTypeSchema.optional(),
  yearMonth: yearMonth.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListPayrollActivitiesQuery = z.infer<typeof listPayrollActivitiesQuerySchema>;

export const payrollActivityListResultSchema = z.object({
  items: z.array(payrollActivitySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type PayrollActivityListResult = z.infer<typeof payrollActivityListResultSchema>;

// ── Loans / advances repaid by instalment ─────────────────────────────────────

export const employeeLoanKindSchema = z.enum(['loan', 'advance']);
export type EmployeeLoanKind = z.infer<typeof employeeLoanKindSchema>;
export const employeeLoanStatusSchema = z.enum(['active', 'closed', 'cancelled']);
export type EmployeeLoanStatus = z.infer<typeof employeeLoanStatusSchema>;

export const employeeLoanRepaymentSchema = z.object({
  id: z.string(),
  yearMonth: yearMonth,
  amountBdt: money,
  source: z.enum(['payroll', 'cash']),
  note: z.string().nullable(),
  createdAt: z.string(),
});
export type EmployeeLoanRepayment = z.infer<typeof employeeLoanRepaymentSchema>;

export const employeeLoanSchema = z.object({
  id: z.string(),
  employeeId: z.string(),
  employeeName: z.string(),
  employeeCode: z.string().nullable(),
  kind: employeeLoanKindSchema,
  principalBdt: money,
  instalmentBdt: money,
  startYearMonth: yearMonth,
  status: employeeLoanStatusSchema,
  repaidBdt: money,
  outstandingBdt: money,
  /** Months left at the current instalment. */
  instalmentsLeft: z.number().int().nonnegative(),
  note: z.string().nullable(),
  createdByName: z.string().nullable(),
  createdAt: z.string(),
  repayments: z.array(employeeLoanRepaymentSchema),
});
export type EmployeeLoan = z.infer<typeof employeeLoanSchema>;

export const createEmployeeLoanPayloadSchema = z
  .object({
    employeeId: z.string().min(1),
    kind: employeeLoanKindSchema.default('loan'),
    principalBdt: z.number().finite().positive().max(100_000_000),
    instalmentBdt: z.number().finite().positive().max(100_000_000),
    startYearMonth: yearMonth,
    note: z.string().trim().max(300).optional().nullable(),
  })
  .refine((v) => v.instalmentBdt <= v.principalBdt, {
    message: 'Instalment cannot be more than the amount',
    path: ['instalmentBdt'],
  });
export type CreateEmployeeLoanPayload = z.infer<typeof createEmployeeLoanPayloadSchema>;

export const updateEmployeeLoanPayloadSchema = z.object({
  instalmentBdt: z.number().finite().positive().max(100_000_000).optional(),
  note: z.string().trim().max(300).optional().nullable(),
  /** closed = written off / settled; cancelled only before any repayment. */
  status: z.enum(['active', 'closed', 'cancelled']).optional(),
});
export type UpdateEmployeeLoanPayload = z.infer<typeof updateEmployeeLoanPayloadSchema>;

export const addLoanCashRepaymentPayloadSchema = z.object({
  yearMonth: yearMonth,
  amountBdt: z.number().finite().positive().max(100_000_000),
  note: z.string().trim().max(200).optional().nullable(),
});
export type AddLoanCashRepaymentPayload = z.infer<typeof addLoanCashRepaymentPayloadSchema>;

// ── Monthly amounts Excel import ──────────────────────────────────────────────

export const payItemImportResultSchema = z.object({
  /** True when nothing was saved (preview). */
  dryRun: z.boolean(),
  rows: z.number().int().nonnegative(),
  changes: z.number().int().nonnegative(),
  unchanged: z.number().int().nonnegative(),
  errors: z.array(z.object({ row: z.number().int(), message: z.string() })),
  needsRegenerate: z.boolean(),
});
export type PayItemImportResult = z.infer<typeof payItemImportResultSchema>;

/** Current month snapshot for the dashboard — zeros if not generated. */
export const payrollPeriodSnapshotSchema = z.object({
  yearMonth: yearMonth,
  generated: z.boolean(),
  status: payrollPeriodStatusSchema.nullable(),
  lineCount: z.number().int().nonnegative(),
  totalNetBdt: z.number().finite(),
});
export type PayrollPeriodSnapshot = z.infer<typeof payrollPeriodSnapshotSchema>;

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

// ── Salary structure math (shared by API + web preview) ──────────────────────

export type SalaryStructureItemRule = {
  allowanceTypeId: string;
  mode: 'percent_gross' | 'percent_basic' | 'fixed';
  /** Percent (0-100) for percent modes, BDT for fixed. */
  value: number;
};

export type SalaryStructureRule = {
  basicPercent: number;
  items: SalaryStructureItemRule[];
  /** Allowance that absorbs gross - basic - items (and rounding). */
  remainderAllowanceTypeId: string;
};

export type SalaryStructureBreakdown = {
  grossBdt: number;
  basicBdt: number;
  allowances: Array<{
    allowanceTypeId: string;
    amountBdt: number;
    mode: 'percent_gross' | 'percent_basic' | 'fixed';
    percent?: number;
  }>;
  allowancesTotalBdt: number;
  /** Negative = gross too low to cover basic + fixed items. */
  remainderBdt: number;
};

/** Percent parts round down so they can never exceed gross; remainder takes the rest. */
function floorTaka(n: number): number {
  return Math.floor(n + 1e-9);
}

/**
 * Split a gross salary by the org structure. Whole taka everywhere; the
 * remainder allowance takes whatever is left so parts always sum to gross.
 */
export function applySalaryStructure(
  grossInput: number,
  rule: SalaryStructureRule,
): SalaryStructureBreakdown {
  const grossBdt = Math.max(0, Math.round(grossInput));
  const basicBdt = floorTaka((grossBdt * rule.basicPercent) / 100);
  const allowances: SalaryStructureBreakdown['allowances'] = rule.items.map((item) => {
    const amountBdt =
      item.mode === 'percent_gross'
        ? floorTaka((grossBdt * item.value) / 100)
        : item.mode === 'percent_basic'
          ? floorTaka((basicBdt * item.value) / 100)
          : Math.round(item.value);
    return {
      allowanceTypeId: item.allowanceTypeId,
      amountBdt,
      mode: item.mode,
      ...(item.mode === 'fixed' ? {} : { percent: item.value }),
    };
  });
  const itemsTotal = allowances.reduce((s, a) => s + a.amountBdt, 0);
  const remainderBdt = grossBdt - basicBdt - itemsTotal;
  allowances.push({
    allowanceTypeId: rule.remainderAllowanceTypeId,
    amountBdt: Math.max(0, remainderBdt),
    mode: 'fixed',
  });
  return {
    grossBdt,
    basicBdt,
    allowances,
    allowancesTotalBdt: itemsTotal + Math.max(0, remainderBdt),
    remainderBdt,
  };
}

/**
 * Share of gross taken by percent rules. > 1 means the structure can never fit
 * (e.g. basic 60% + medical 50% of gross).
 */
export function salaryStructurePercentShare(rule: SalaryStructureRule): number {
  const b = rule.basicPercent / 100;
  let share = b;
  for (const item of rule.items) {
    if (item.mode === 'percent_gross') share += item.value / 100;
    if (item.mode === 'percent_basic') share += (b * item.value) / 100;
  }
  return share;
}

/** Smallest whole-taka gross the structure can split without going negative. */
export function minGrossForSalaryStructure(rule: SalaryStructureRule): number | null {
  const share = salaryStructurePercentShare(rule);
  const fixed = rule.items
    .filter((i) => i.mode === 'fixed')
    .reduce((s, i) => s + Math.round(i.value), 0);
  if (share > 1 + 1e-9 || (share >= 1 - 1e-9 && fixed > 0)) return null;
  if (fixed === 0) return 0;
  let gross = Math.ceil(fixed / (1 - share));
  while (applySalaryStructure(gross, rule).remainderBdt < 0) gross += 1;
  // Floored percent parts can leave room a few taka lower than the estimate.
  while (gross > 1 && applySalaryStructure(gross - 1, rule).remainderBdt >= 0) gross -= 1;
  return gross;
}
