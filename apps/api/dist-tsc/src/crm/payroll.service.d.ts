import type { CreatePayrollAllowanceTypePayload, CreatePayrollPayItemTypePayload, EmployeeSalaryProfile, PayrollPayItemEntry, PayrollPayItemType, SavePayrollPayItemEntriesPayload, UpdatePayrollPayItemTypePayload, GeneratePayrollPeriodPayload, ListPayrollLinesQuery, ListPayrollProfilesQuery, PayrollAllowanceType, PayrollLine, PayrollOrgSettings, PayrollPeriod, PayrollPeriodSnapshot, SalaryStructure, SalaryStructurePayload, SaveSalaryStructureResult, UpdatePayrollAllowanceTypePayload, UpdatePayrollOrgSettingsPayload, UpsertEmployeeSalaryProfilePayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from './attendance.service';
import { LeaveService } from './leave.service';
import { type SalaryStructureRule } from './payroll-line-calc.util';
import { PayrollActivityService } from './payroll-activity.service';
import { PayrollLoanService } from './payroll-loan.service';
export declare class PayrollService {
    private readonly prisma;
    private readonly attendance;
    private readonly leave;
    private readonly activity;
    private readonly loans;
    constructor(prisma: PrismaService, attendance: AttendanceService, leave: LeaveService, activity: PayrollActivityService, loans: PayrollLoanService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private mapSettings;
    /**
     * Late-salary cut for one employee this month. Same profile and rule as payroll.
     * Payroll still applies the cut when the month is generated.
     */
    lateSalaryCut(organizationId: string, employeeId: string, yearMonth: string, lateCount: number): Promise<{
        totalBdt: number;
        thisLateBdt: number;
        flatPerLateBdt: number;
        hasSalary: boolean;
    }>;
    /** Pay period a work date falls in, with the dates that period actually covers. */
    periodForDate(organizationId: string, workDate: string): Promise<{
        yearMonth: string;
        from: string;
        to: string;
    }>;
    /**
     * Dates a run for `yearMonth` covers. Starts the day after the last approved or paid
     * run, so moving the start day never counts a paid day twice.
     * `days` stays the full cycle length for the calendar day-rate.
     */
    private coveredRange;
    getSettings(organizationId: string): Promise<PayrollOrgSettings>;
    updateSettings(organizationId: string, payload: UpdatePayrollOrgSettingsPayload, actorUserId?: string | null): Promise<PayrollOrgSettings>;
    private mapPayItemType;
    /** Seeds the default pay items once per org. Idempotent. */
    private ensurePayItemTypes;
    listPayItemTypes(organizationId: string, opts?: {
        includeInactive?: boolean;
    }): Promise<PayrollPayItemType[]>;
    private assertPayItemNameFree;
    createPayItemType(organizationId: string, payload: CreatePayrollPayItemTypePayload, actorUserId?: string | null): Promise<PayrollPayItemType>;
    updatePayItemType(organizationId: string, id: string, payload: UpdatePayrollPayItemTypePayload, actorUserId?: string | null): Promise<PayrollPayItemType>;
    listPayItemEntries(organizationId: string, yearMonth: string): Promise<PayrollPayItemEntry[]>;
    /**
     * Monthly amounts for manual pay items. Amount 0 removes the entry.
     * Approved or paid months are locked; a draft must be regenerated to pick changes up.
     */
    savePayItemEntries(organizationId: string, userId: string | null, payload: SavePayrollPayItemEntriesPayload, source?: 'screen' | 'excel'): Promise<{
        saved: number;
        removed: number;
        needsRegenerate: boolean;
    }>;
    /** Active pay item rules plus this month's manual amounts, by employee. */
    private loadPayItemsForMonth;
    private mapAllowanceType;
    /** Ensure org has default allowance types (House, Medical, …). Idempotent. */
    ensureAllowanceTypes(organizationId: string): Promise<PayrollAllowanceType[]>;
    listAllowanceTypes(organizationId: string, opts?: {
        includeInactive?: boolean;
    }): Promise<PayrollAllowanceType[]>;
    createAllowanceType(organizationId: string, payload: CreatePayrollAllowanceTypePayload): Promise<PayrollAllowanceType>;
    updateAllowanceType(organizationId: string, id: string, payload: UpdatePayrollAllowanceTypePayload): Promise<PayrollAllowanceType>;
    private loadStoredStructure;
    /** Active structure rule, or null when HR has not turned it on. */
    activeSalaryStructure(organizationId: string): Promise<SalaryStructureRule | null>;
    getSalaryStructure(organizationId: string): Promise<SalaryStructure>;
    saveSalaryStructure(organizationId: string, userId: string, payload: SalaryStructurePayload): Promise<SaveSalaryStructureResult>;
    private selfServiceSalaryContext;
    getSelfServiceSalary(organizationId: string, employeeId: string): Promise<{
        grossBdt: number | null;
        blockedReason: string | null;
    }>;
    selfServiceSalaryBlockedReason(organizationId: string, employeeId: string, grossBdt: number): Promise<string | null>;
    /** Updates the employee's current salary profile with a new gross. */
    setGrossFromSelfService(organizationId: string, employeeId: string, grossBdt: number): Promise<{
        from: number | null;
        to: number;
    }>;
    private assertNotInStructure;
    deleteAllowanceType(organizationId: string, id: string): Promise<void>;
    /**
     * Resolve named allowance lines for a profile.
     * Prefers allowancesJson; falls back to legacy columns mapped onto seeded types.
     * Percent modes resolve against basicBdt / contractualGrossBdt.
     */
    private resolveAllowances;
    private resolveBasicAndGross;
    /**
     * Basic + allowance lines for a profile. With an active org structure the
     * split is always derived from the profile's gross (legacy profiles without a
     * contractual gross use basic + allowances as their gross, so totals hold).
     */
    private computeBreakdown;
    private mapProfile;
    private mapLine;
    private mapPeriod;
    listProfiles(organizationId: string, query?: ListPayrollProfilesQuery): Promise<EmployeeSalaryProfile[] | {
        items: EmployeeSalaryProfile[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    listPeriodLines(organizationId: string, query: ListPayrollLinesQuery): Promise<{
        items: PayrollLine[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    /** Removes one salary version. Past payslips keep their saved amounts. */
    deleteProfile(organizationId: string, id: string): Promise<{
        ok: true;
    }>;
    upsertProfile(organizationId: string, payload: UpsertEmployeeSalaryProfilePayload): Promise<EmployeeSalaryProfile>;
    /**
     * Structure mode: HR sends gross only; basic/allowances come from the org
     * structure. Resolved amounts are also stored as fixed values so turning the
     * structure off later keeps each employee's last split.
     */
    private upsertStructuredProfile;
    seedProfilesFromTemplate(organizationId: string): Promise<{
        created: number;
    }>;
    private resolveProfileForMonth;
    private unpaidLeaveDaysByEmployee;
    private incentiveByEmployee;
    listPeriods(organizationId: string): Promise<PayrollPeriod[]>;
    getCurrentPeriodSnapshot(organizationId: string): Promise<PayrollPeriodSnapshot>;
    getPeriod(organizationId: string, yearMonth: string): Promise<PayrollPeriod>;
    generatePeriod(organizationId: string, payload: GeneratePayrollPeriodPayload, actor?: {
        userId: string;
        name: string;
    }): Promise<PayrollPeriod>;
    /** Loan instalments land in the org's "Loan" / "Advance" pay item columns. */
    private loanPayItemTypeIds;
    approvePeriod(organizationId: string, yearMonth: string, actor: {
        userId: string;
        name: string;
    }): Promise<PayrollPeriod>;
    markPaid(organizationId: string, yearMonth: string, actor: {
        userId: string;
        name: string;
    }): Promise<PayrollPeriod>;
    myPayslips(organizationId: string, userId: string): Promise<PayrollLine[]>;
    /** Salary sheet workbook in the org's own layout; columns follow its allowances and pay items. */
    exportSalarySheet(organizationId: string, yearMonth: string, actorUserId?: string | null): Promise<Buffer>;
    /**
     * Payment file: one sheet per method (bank BEFTN list, bKash, Nagad, Rocket, cash).
     * Only after approval, so the amounts sent to the bank cannot change afterwards.
     */
    exportBankAdvice(organizationId: string, yearMonth: string, actorUserId?: string | null): Promise<Buffer>;
    exportPeriodCsv(period: PayrollPeriod): string;
}
//# sourceMappingURL=payroll.service.d.ts.map