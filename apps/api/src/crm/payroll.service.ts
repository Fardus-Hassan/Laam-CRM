import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreatePayrollAllowanceTypePayload,
  EmployeeSalaryProfile,
  GeneratePayrollPeriodPayload,
  PayrollAllowanceType,
  PayrollLine,
  PayrollOrgSettings,
  PayrollPeriod,
  SalaryAllowanceAmount,
  UpdatePayrollAllowanceTypePayload,
  UpdatePayrollOrgSettingsPayload,
  UpsertEmployeeSalaryProfilePayload,
} from '@laam/types';
import { PAYROLL_MAX_ALLOWANCE_TYPES } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import {
  ATTENDANCE_TIMEZONE,
  eachDateInclusive,
  weekdayInTimeZone,
} from './attendance-daily.util';
import { AttendanceService } from './attendance.service';
import { LeaveService } from './leave.service';

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function monthBounds(yearMonth: string): { from: string; to: string; daysInMonth: number } {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    throw new BadRequestException('yearMonth must be YYYY-MM');
  }
  const [y, m] = yearMonth.split('-').map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return {
    from: `${yearMonth}-01`,
    to: `${yearMonth}-${String(last).padStart(2, '0')}`,
    daysInMonth: last,
  };
}

function parseAllowancesJson(
  raw: unknown,
): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

const DEFAULT_ALLOWANCE_SEED: Array<{ name: string; code: string; sortOrder: number }> = [
  { name: 'House rent', code: 'house_rent', sortOrder: 10 },
  { name: 'Medical', code: 'medical', sortOrder: 20 },
  { name: 'Conveyance', code: 'conveyance', sortOrder: 30 },
  { name: 'Lunch & snacks', code: 'lunch', sortOrder: 40 },
  { name: 'Other', code: 'other', sortOrder: 90 },
];

const DEFAULT_PAYROLL_SETTINGS: PayrollOrgSettings = {
  deductionBase: 'basic',
  workingDaysMode: 'fixed',
  fixedWorkingDays: 26,
  lateEveryDays: 3,
  lateDeductDays: 1,
};

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly leave: LeaveService,
  ) {}

  requireOrg(organizationId: string | null | undefined): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  private mapSettings(row: {
    deductionBase: string;
    workingDaysMode: string;
    fixedWorkingDays: number;
    lateEveryDays: number;
    lateDeductDays: number;
    updatedAt?: Date;
  }): PayrollOrgSettings {
    return {
      deductionBase:
        row.deductionBase === 'gross' ? 'gross' : 'basic',
      workingDaysMode:
        row.workingDaysMode === 'calendar' ? 'calendar' : 'fixed',
      fixedWorkingDays: row.fixedWorkingDays,
      lateEveryDays: row.lateEveryDays,
      lateDeductDays: row.lateDeductDays,
      updatedAt: row.updatedAt?.toISOString(),
    };
  }

  async getSettings(organizationId: string): Promise<PayrollOrgSettings> {
    const row = await this.prisma.payrollOrgSettings.findUnique({
      where: { organizationId },
    });
    if (!row) return { ...DEFAULT_PAYROLL_SETTINGS };
    return this.mapSettings(row);
  }

  async updateSettings(
    organizationId: string,
    payload: UpdatePayrollOrgSettingsPayload,
  ): Promise<PayrollOrgSettings> {
    if (payload.workingDaysMode === 'fixed' && payload.fixedWorkingDays < 1) {
      throw new BadRequestException('fixedWorkingDays must be at least 1');
    }
    const row = await this.prisma.payrollOrgSettings.upsert({
      where: { organizationId },
      create: {
        organizationId,
        deductionBase: payload.deductionBase,
        workingDaysMode: payload.workingDaysMode,
        fixedWorkingDays: payload.fixedWorkingDays,
        lateEveryDays: payload.lateEveryDays,
        lateDeductDays: payload.lateDeductDays,
      },
      update: {
        deductionBase: payload.deductionBase,
        workingDaysMode: payload.workingDaysMode,
        fixedWorkingDays: payload.fixedWorkingDays,
        lateEveryDays: payload.lateEveryDays,
        lateDeductDays: payload.lateDeductDays,
      },
    });
    return this.mapSettings(row);
  }

  private mapAllowanceType(row: {
    id: string;
    name: string;
    code: string | null;
    sortOrder: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): PayrollAllowanceType {
    return {
      id: row.id,
      name: row.name,
      code: row.code,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Ensure org has default allowance types (House, Medical, …). Idempotent. */
  async ensureAllowanceTypes(organizationId: string): Promise<PayrollAllowanceType[]> {
    const existing = await this.prisma.payrollAllowanceType.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    if (existing.length > 0) {
      return existing.map((r) => this.mapAllowanceType(r));
    }
    await this.prisma.payrollAllowanceType.createMany({
      data: DEFAULT_ALLOWANCE_SEED.map((s) => ({
        organizationId,
        name: s.name,
        code: s.code,
        sortOrder: s.sortOrder,
        isActive: true,
      })),
    });
    const rows = await this.prisma.payrollAllowanceType.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => this.mapAllowanceType(r));
  }

  async listAllowanceTypes(
    organizationId: string,
    opts?: { includeInactive?: boolean },
  ): Promise<PayrollAllowanceType[]> {
    await this.ensureAllowanceTypes(organizationId);
    const rows = await this.prisma.payrollAllowanceType.findMany({
      where: {
        organizationId,
        ...(opts?.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map((r) => this.mapAllowanceType(r));
  }

  async createAllowanceType(
    organizationId: string,
    payload: CreatePayrollAllowanceTypePayload,
  ): Promise<PayrollAllowanceType> {
    await this.ensureAllowanceTypes(organizationId);
    const activeCount = await this.prisma.payrollAllowanceType.count({
      where: { organizationId, isActive: true },
    });
    if (activeCount >= PAYROLL_MAX_ALLOWANCE_TYPES) {
      throw new BadRequestException(
        `Maximum ${PAYROLL_MAX_ALLOWANCE_TYPES} active allowance types per organization`,
      );
    }
    const name = payload.name.trim();
    const dup = await this.prisma.payrollAllowanceType.findFirst({
      where: { organizationId, name: { equals: name, mode: 'insensitive' } },
    });
    if (dup) throw new BadRequestException('Allowance type name already exists');
    const maxSort = await this.prisma.payrollAllowanceType.aggregate({
      where: { organizationId },
      _max: { sortOrder: true },
    });
    const row = await this.prisma.payrollAllowanceType.create({
      data: {
        organizationId,
        name,
        code: payload.code?.trim() || null,
        sortOrder: payload.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 10,
        isActive: true,
      },
    });
    return this.mapAllowanceType(row);
  }

  async updateAllowanceType(
    organizationId: string,
    id: string,
    payload: UpdatePayrollAllowanceTypePayload,
  ): Promise<PayrollAllowanceType> {
    const existing = await this.prisma.payrollAllowanceType.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new BadRequestException('Allowance type not found');
    if (payload.name !== undefined) {
      const name = payload.name.trim();
      const dup = await this.prisma.payrollAllowanceType.findFirst({
        where: {
          organizationId,
          name: { equals: name, mode: 'insensitive' },
          NOT: { id },
        },
      });
      if (dup) throw new BadRequestException('Allowance type name already exists');
    }
    if (payload.isActive === true && !existing.isActive) {
      const activeCount = await this.prisma.payrollAllowanceType.count({
        where: { organizationId, isActive: true },
      });
      if (activeCount >= PAYROLL_MAX_ALLOWANCE_TYPES) {
        throw new BadRequestException(
          `Maximum ${PAYROLL_MAX_ALLOWANCE_TYPES} active allowance types per organization`,
        );
      }
    }
    const row = await this.prisma.payrollAllowanceType.update({
      where: { id },
      data: {
        ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
        ...(payload.code !== undefined
          ? { code: payload.code?.trim() || null }
          : {}),
        ...(payload.sortOrder !== undefined ? { sortOrder: payload.sortOrder } : {}),
        ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
      },
    });
    return this.mapAllowanceType(row);
  }

  async deleteAllowanceType(organizationId: string, id: string): Promise<void> {
    const existing = await this.prisma.payrollAllowanceType.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new BadRequestException('Allowance type not found');
    // Soft-deactivate (keeps historical profile JSON keys meaningful)
    await this.prisma.payrollAllowanceType.update({
      where: { id },
      data: { isActive: false },
    });
  }

  /**
   * Resolve named allowance lines for a profile.
   * Prefers allowancesJson; falls back to legacy columns mapped onto seeded types.
   */
  private resolveAllowances(
    profile: {
      houseRentBdt: number;
      medicalBdt: number;
      conveyanceBdt: number;
      lunchBdt: number;
      otherAllowanceBdt: number;
      allowancesJson: unknown;
    },
    types: Array<{ id: string; name: string; code: string | null; isActive: boolean }>,
  ): { lines: SalaryAllowanceAmount[]; total: number; byTypeId: Record<string, number> } {
    const json = parseAllowancesJson(profile.allowancesJson);
    const hasJson = Object.keys(json).length > 0;
    const legacyByCode: Record<string, number> = {
      house_rent: profile.houseRentBdt,
      medical: profile.medicalBdt,
      conveyance: profile.conveyanceBdt,
      lunch: profile.lunchBdt,
      other: profile.otherAllowanceBdt,
    };

    const byTypeId: Record<string, number> = {};
    const lines: SalaryAllowanceAmount[] = [];
    for (const t of types.filter((x) => x.isActive)) {
      let amount = 0;
      if (hasJson && json[t.id] !== undefined) {
        amount = json[t.id] ?? 0;
      } else if (!hasJson && t.code && legacyByCode[t.code] !== undefined) {
        amount = legacyByCode[t.code] ?? 0;
      } else if (hasJson) {
        amount = json[t.id] ?? 0;
      }
      amount = Math.max(0, amount);
      byTypeId[t.id] = amount;
      if (amount > 0 || hasJson) {
        lines.push({
          allowanceTypeId: t.id,
          name: t.name,
          amountBdt: amount,
        });
      }
    }
    // Include orphan JSON keys (type deactivated) so totals stay honest
    if (hasJson) {
      const activeIds = new Set(types.filter((t) => t.isActive).map((t) => t.id));
      for (const [typeId, amount] of Object.entries(json)) {
        if (activeIds.has(typeId)) continue;
        const inactive = types.find((t) => t.id === typeId);
        if (amount > 0) {
          lines.push({
            allowanceTypeId: typeId,
            name: inactive?.name ?? 'Inactive allowance',
            amountBdt: amount,
          });
          byTypeId[typeId] = amount;
        }
      }
    }
    const total = roundMoney(lines.reduce((s, l) => s + l.amountBdt, 0));
    return { lines, total, byTypeId };
  }

  private mapProfile(
    row: {
      id: string;
      employeeId: string;
      basicBdt: number;
      houseRentBdt: number;
      medicalBdt: number;
      conveyanceBdt: number;
      lunchBdt: number;
      otherAllowanceBdt: number;
      allowancesJson: unknown;
      expectedWorkingDays: number;
      latePenaltyBdt: number;
      effectiveFrom: string;
      effectiveTo: string | null;
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
      employee: {
        name: string;
        employeeCode: string | null;
        department: string | null;
      };
    },
    types: Array<{ id: string; name: string; code: string | null; isActive: boolean }>,
  ): EmployeeSalaryProfile {
    const resolved = this.resolveAllowances(row, types);
    return {
      id: row.id,
      employeeId: row.employeeId,
      employeeName: row.employee.name,
      employeeCode: row.employee.employeeCode,
      department: row.employee.department,
      basicBdt: row.basicBdt,
      houseRentBdt: row.houseRentBdt,
      medicalBdt: row.medicalBdt,
      conveyanceBdt: row.conveyanceBdt,
      lunchBdt: row.lunchBdt,
      otherAllowanceBdt: row.otherAllowanceBdt,
      allowances: resolved.lines,
      allowancesTotalBdt: resolved.total,
      grossBdt: roundMoney(row.basicBdt + resolved.total),
      expectedWorkingDays: row.expectedWorkingDays,
      latePenaltyBdt: row.latePenaltyBdt,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapLine(row: {
    id: string;
    employeeId: string;
    userId: string | null;
    employeeName: string;
    employeeCode: string | null;
    department: string | null;
    basicBdt: number;
    allowancesBdt: number;
    incentiveBdt: number;
    attendanceBonusBdt: number;
    specialBonusBdt: number;
    absentDays: number;
    unpaidLeaveDays: number;
    lateCount: number;
    earlyLeaveCount: number;
    expectedWorkingDays: number;
    absentDeductionBdt: number;
    unpaidLeaveDeductionBdt: number;
    latePenaltyBdt: number;
    grossBdt: number;
    deductionsBdt: number;
    netBdt: number;
    breakdown: unknown;
  }): PayrollLine {
    return {
      id: row.id,
      employeeId: row.employeeId,
      userId: row.userId,
      employeeName: row.employeeName,
      employeeCode: row.employeeCode,
      department: row.department,
      basicBdt: row.basicBdt,
      allowancesBdt: row.allowancesBdt,
      incentiveBdt: row.incentiveBdt,
      attendanceBonusBdt: row.attendanceBonusBdt,
      specialBonusBdt: row.specialBonusBdt,
      absentDays: row.absentDays,
      unpaidLeaveDays: row.unpaidLeaveDays,
      lateCount: row.lateCount,
      earlyLeaveCount: row.earlyLeaveCount,
      expectedWorkingDays: row.expectedWorkingDays,
      absentDeductionBdt: row.absentDeductionBdt,
      unpaidLeaveDeductionBdt: row.unpaidLeaveDeductionBdt,
      latePenaltyBdt: row.latePenaltyBdt,
      grossBdt: row.grossBdt,
      deductionsBdt: row.deductionsBdt,
      netBdt: row.netBdt,
      breakdown:
        row.breakdown && typeof row.breakdown === 'object'
          ? (row.breakdown as Record<string, unknown>)
          : null,
    };
  }

  private mapPeriod(
    row: {
      id: string;
      yearMonth: string;
      status: string;
      totalGrossBdt: number;
      totalDeductionsBdt: number;
      totalIncentiveBdt: number;
      totalNetBdt: number;
      lineCount: number;
      calculatedAt: Date;
      approvedAt: Date | null;
      approvedByName: string | null;
      paidAt: Date | null;
      paidByName: string | null;
      notes: string | null;
      createdAt: Date;
      updatedAt: Date;
      lines?: Array<Parameters<PayrollService['mapLine']>[0]>;
    },
    withLines = false,
  ): PayrollPeriod {
    return {
      id: row.id,
      yearMonth: row.yearMonth,
      status: row.status as PayrollPeriod['status'],
      totalGrossBdt: row.totalGrossBdt,
      totalDeductionsBdt: row.totalDeductionsBdt,
      totalIncentiveBdt: row.totalIncentiveBdt,
      totalNetBdt: row.totalNetBdt,
      lineCount: row.lineCount,
      calculatedAt: row.calculatedAt.toISOString(),
      approvedAt: row.approvedAt?.toISOString() ?? null,
      approvedByName: row.approvedByName,
      paidAt: row.paidAt?.toISOString() ?? null,
      paidByName: row.paidByName,
      notes: row.notes,
      lines: withLines && row.lines ? row.lines.map((l) => this.mapLine(l)) : undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listProfiles(organizationId: string): Promise<EmployeeSalaryProfile[]> {
    const types = await this.ensureAllowanceTypes(organizationId);
    const rows = await this.prisma.employeeSalaryProfile.findMany({
      where: { organizationId },
      include: {
        employee: {
          select: { name: true, employeeCode: true, department: true },
        },
      },
      orderBy: [{ employee: { name: 'asc' } }, { effectiveFrom: 'desc' }],
    });
    return rows.map((r) => this.mapProfile(r, types));
  }

  async upsertProfile(
    organizationId: string,
    payload: UpsertEmployeeSalaryProfilePayload,
  ): Promise<EmployeeSalaryProfile> {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { id: payload.employeeId, organizationId },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        department: true,
      },
    });
    if (!emp) throw new BadRequestException('Employee not found');
    if (payload.effectiveTo && payload.effectiveTo < payload.effectiveFrom) {
      throw new BadRequestException('effectiveTo must be on/after effectiveFrom');
    }

    const types = await this.ensureAllowanceTypes(organizationId);
    const activeTypes = types.filter((t) => t.isActive);
    const activeIds = new Set(activeTypes.map((t) => t.id));

    let allowancesJson: Record<string, number> | null = null;
    let houseRentBdt = payload.houseRentBdt ?? 0;
    let medicalBdt = payload.medicalBdt ?? 0;
    let conveyanceBdt = payload.conveyanceBdt ?? 0;
    let lunchBdt = payload.lunchBdt ?? 0;
    let otherAllowanceBdt = payload.otherAllowanceBdt ?? 0;

    if (payload.allowances && payload.allowances.length > 0) {
      allowancesJson = {};
      for (const a of payload.allowances) {
        if (!activeIds.has(a.allowanceTypeId)) {
          throw new BadRequestException(
            `Unknown or inactive allowance type: ${a.allowanceTypeId}`,
          );
        }
        allowancesJson[a.allowanceTypeId] = Math.max(0, a.amountBdt);
      }
      // Keep legacy columns synced when matching codes exist (compat / reports)
      const byCode = Object.fromEntries(
        activeTypes.filter((t) => t.code).map((t) => [t.code as string, t.id]),
      );
      houseRentBdt = allowancesJson[byCode['house_rent'] ?? ''] ?? 0;
      medicalBdt = allowancesJson[byCode['medical'] ?? ''] ?? 0;
      conveyanceBdt = allowancesJson[byCode['conveyance'] ?? ''] ?? 0;
      lunchBdt = allowancesJson[byCode['lunch'] ?? ''] ?? 0;
      otherAllowanceBdt = allowancesJson[byCode['other'] ?? ''] ?? 0;
    } else {
      // Legacy payload → build JSON from seeded codes
      allowancesJson = {};
      for (const t of activeTypes) {
        if (t.code === 'house_rent') allowancesJson[t.id] = houseRentBdt;
        else if (t.code === 'medical') allowancesJson[t.id] = medicalBdt;
        else if (t.code === 'conveyance') allowancesJson[t.id] = conveyanceBdt;
        else if (t.code === 'lunch') allowancesJson[t.id] = lunchBdt;
        else if (t.code === 'other') allowancesJson[t.id] = otherAllowanceBdt;
      }
    }

    const data = {
      basicBdt: payload.basicBdt,
      houseRentBdt,
      medicalBdt,
      conveyanceBdt,
      lunchBdt,
      otherAllowanceBdt,
      allowancesJson,
      expectedWorkingDays: payload.expectedWorkingDays ?? 26,
      latePenaltyBdt: payload.latePenaltyBdt ?? 0,
      effectiveTo: payload.effectiveTo ?? null,
      notes: payload.notes?.trim() || null,
    };

    const row = await this.prisma.employeeSalaryProfile.upsert({
      where: {
        organizationId_employeeId_effectiveFrom: {
          organizationId,
          employeeId: payload.employeeId,
          effectiveFrom: payload.effectiveFrom,
        },
      },
      create: {
        organizationId,
        employeeId: payload.employeeId,
        effectiveFrom: payload.effectiveFrom,
        ...data,
      },
      update: data,
      include: {
        employee: {
          select: { name: true, employeeCode: true, department: true },
        },
      },
    });
    return this.mapProfile(row, types);
  }

  async seedProfilesFromTemplate(organizationId: string): Promise<{ created: number }> {
    const types = await this.ensureAllowanceTypes(organizationId);
    const settings = await this.prisma.incentiveOrgSettings.findUnique({
      where: { organizationId },
      select: { salaryTemplate: true },
    });
    const tpl = (settings?.salaryTemplate ?? null) as {
      basicBdt?: number;
      houseRentBdt?: number;
      medicalBdt?: number;
      conveyanceBdt?: number;
      lunchBdt?: number;
      expectedWorkingDays?: number;
      attendanceBonusBdt?: number;
    } | null;

    const pickMoney = (v: number | undefined, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
    const pickDays = (v: number | undefined, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 31
        ? Math.round(v)
        : fallback;

    const employees = await this.prisma.attendanceEmployee.findMany({
      where: { organizationId, isActive: true },
      select: { id: true },
    });
    const existing = await this.prisma.employeeSalaryProfile.findMany({
      where: { organizationId },
      select: {
        employeeId: true,
        basicBdt: true,
        notes: true,
        id: true,
        allowancesJson: true,
      },
    });
    const have = new Map(existing.map((e) => [e.employeeId, e]));
    const from = `${new Date().getUTCFullYear()}-01-01`;
    const houseRentBdt = pickMoney(tpl?.houseRentBdt, 4200);
    const medicalBdt = pickMoney(tpl?.medicalBdt, 2800);
    const conveyanceBdt = pickMoney(tpl?.conveyanceBdt, 1400);
    const lunchBdt = pickMoney(tpl?.lunchBdt, 1000);
    const otherAllowanceBdt = 0;
    const allowancesJson: Record<string, number> = {};
    for (const t of types.filter((x) => x.isActive)) {
      if (t.code === 'house_rent') allowancesJson[t.id] = houseRentBdt;
      else if (t.code === 'medical') allowancesJson[t.id] = medicalBdt;
      else if (t.code === 'conveyance') allowancesJson[t.id] = conveyanceBdt;
      else if (t.code === 'lunch') allowancesJson[t.id] = lunchBdt;
      else if (t.code === 'other') allowancesJson[t.id] = otherAllowanceBdt;
    }
    const defaults = {
      basicBdt: pickMoney(tpl?.basicBdt, 5600),
      houseRentBdt,
      medicalBdt,
      conveyanceBdt,
      lunchBdt,
      otherAllowanceBdt,
      allowancesJson,
      expectedWorkingDays: pickDays(tpl?.expectedWorkingDays, 26),
      latePenaltyBdt: 0,
      notes: 'Seeded from org incentive salary template',
    };
    let created = 0;
    for (const emp of employees) {
      const prior = have.get(emp.id);
      if (prior) {
        // Repair accidental zero seeds from empty org templates
        if (
          prior.basicBdt === 0 &&
          (prior.notes ?? '').startsWith('Seeded from org incentive')
        ) {
          await this.prisma.employeeSalaryProfile.update({
            where: { id: prior.id },
            data: defaults,
          });
          created += 1;
        } else if (!prior.allowancesJson) {
          // Backfill JSON from legacy columns without changing amounts
          const row = await this.prisma.employeeSalaryProfile.findUnique({
            where: { id: prior.id },
          });
          if (row) {
            const json: Record<string, number> = {};
            for (const t of types.filter((x) => x.isActive)) {
              if (t.code === 'house_rent') json[t.id] = row.houseRentBdt;
              else if (t.code === 'medical') json[t.id] = row.medicalBdt;
              else if (t.code === 'conveyance') json[t.id] = row.conveyanceBdt;
              else if (t.code === 'lunch') json[t.id] = row.lunchBdt;
              else if (t.code === 'other') json[t.id] = row.otherAllowanceBdt;
            }
            await this.prisma.employeeSalaryProfile.update({
              where: { id: prior.id },
              data: { allowancesJson: json },
            });
          }
        }
        continue;
      }
      await this.prisma.employeeSalaryProfile.create({
        data: {
          organizationId,
          employeeId: emp.id,
          effectiveFrom: from,
          ...defaults,
        },
      });
      created += 1;
    }
    return { created };
  }

  private async resolveProfileForMonth(
    organizationId: string,
    employeeId: string,
    yearMonth: string,
  ) {
    const monthEnd = monthBounds(yearMonth).to;
    const rows = await this.prisma.employeeSalaryProfile.findMany({
      where: {
        organizationId,
        employeeId,
        effectiveFrom: { lte: monthEnd },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: `${yearMonth}-01` } }],
      },
      orderBy: { effectiveFrom: 'desc' },
      take: 1,
    });
    return rows[0] ?? null;
  }

  private async unpaidLeaveDaysByEmployee(
    organizationId: string,
    from: string,
    to: string,
    weekendDays: number[],
    holidays: Set<string>,
  ): Promise<Map<string, number>> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        organizationId,
        status: 'approved',
        fromDate: { lte: to },
        toDate: { gte: from },
        leaveType: { isPaid: false },
      },
      select: {
        employeeId: true,
        fromDate: true,
        toDate: true,
        dayPart: true,
        days: true,
      },
    });
    const map = new Map<string, number>();
    for (const req of requests) {
      const start = req.fromDate < from ? from : req.fromDate;
      const end = req.toDate > to ? to : req.toDate;
      let days = 0;
      for (const d of eachDateInclusive(start, end)) {
        if (holidays.has(d)) continue;
        if (weekendDays.includes(weekdayInTimeZone(d, ATTENDANCE_TIMEZONE))) {
          continue;
        }
        if (req.dayPart === 'am' || req.dayPart === 'pm') days += 0.5;
        else days += 1;
      }
      map.set(req.employeeId, (map.get(req.employeeId) ?? 0) + days);
    }
    return map;
  }

  private async incentiveByEmployee(
    organizationId: string,
    yearMonth: string,
    employees: Array<{ id: string; userId: string | null; name: string }>,
  ): Promise<
    Map<
      string,
      {
        incentiveBdt: number;
        attendanceBonusBdt: number;
        specialBonusBdt: number;
        details: Array<{
          planName: string;
          teamName: string | null;
          metricType: string;
          actualValue: number;
          matchedSlabLabel: string | null;
          incentiveBdt: number;
          specialBonusBdt: number;
          attendanceBonusBdt: number;
        }>;
      }
    >
  > {
    const run = await this.prisma.incentivePeriodRun.findUnique({
      where: {
        organizationId_yearMonth: { organizationId, yearMonth },
      },
      include: { lines: true },
    });
    const out = new Map<
      string,
      {
        incentiveBdt: number;
        attendanceBonusBdt: number;
        specialBonusBdt: number;
        details: Array<{
          planName: string;
          teamName: string | null;
          metricType: string;
          actualValue: number;
          matchedSlabLabel: string | null;
          incentiveBdt: number;
          specialBonusBdt: number;
          attendanceBonusBdt: number;
        }>;
      }
    >();
    if (!run || (run.status !== 'approved' && run.status !== 'paid')) {
      return out;
    }

    const byUser = new Map(
      employees.filter((e) => e.userId).map((e) => [e.userId!, e.id]),
    );
    const byName = new Map(
      employees.map((e) => [e.name.trim().toLowerCase(), e.id]),
    );

    const assignments = await this.prisma.incentiveAssignment.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, userId: true, agentName: true },
    });
    const assignmentEmp = new Map<string, string>();
    for (const a of assignments) {
      if (a.userId && byUser.has(a.userId)) {
        assignmentEmp.set(a.id, byUser.get(a.userId)!);
      } else if (a.agentName) {
        const empId = byName.get(a.agentName.trim().toLowerCase());
        if (empId) assignmentEmp.set(a.id, empId);
      }
    }

    const seenBonus = new Set<string>();
    for (const line of run.lines) {
      const empId =
        (line.assignmentId && assignmentEmp.get(line.assignmentId)) ||
        byName.get(line.agentName.trim().toLowerCase()) ||
        null;
      if (!empId) continue;
      const cur = out.get(empId) ?? {
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        details: [],
      };
      cur.incentiveBdt += line.incentiveBdt;
      cur.specialBonusBdt += line.specialBonusBdt;
      let attendanceBonusForLine = 0;
      if (line.attendanceBonusBdt > 0 && !seenBonus.has(empId)) {
        cur.attendanceBonusBdt += line.attendanceBonusBdt;
        attendanceBonusForLine = line.attendanceBonusBdt;
        seenBonus.add(empId);
      }
      if (
        line.incentiveBdt > 0 ||
        line.specialBonusBdt > 0 ||
        attendanceBonusForLine > 0
      ) {
        cur.details.push({
          planName: line.planName,
          teamName: line.teamName,
          metricType: line.metricType,
          actualValue: line.actualValue,
          matchedSlabLabel: line.matchedSlabLabel,
          incentiveBdt: line.incentiveBdt,
          specialBonusBdt: line.specialBonusBdt,
          attendanceBonusBdt: attendanceBonusForLine,
        });
      }
      out.set(empId, cur);
    }
    return out;
  }

  async listPeriods(organizationId: string): Promise<PayrollPeriod[]> {
    const rows = await this.prisma.payrollPeriod.findMany({
      where: { organizationId },
      orderBy: { yearMonth: 'desc' },
      take: 36,
    });
    return rows.map((r) => this.mapPeriod(r));
  }

  async getPeriod(
    organizationId: string,
    yearMonth: string,
  ): Promise<PayrollPeriod> {
    const row = await this.prisma.payrollPeriod.findUnique({
      where: {
        organizationId_yearMonth: { organizationId, yearMonth },
      },
      include: {
        lines: { orderBy: { employeeName: 'asc' } },
      },
    });
    if (!row) throw new NotFoundException('Payroll period not found');
    return this.mapPeriod(row, true);
  }

  async generatePeriod(
    organizationId: string,
    payload: GeneratePayrollPeriodPayload,
  ): Promise<PayrollPeriod> {
    const yearMonth = payload.yearMonth;
    const existing = await this.prisma.payrollPeriod.findUnique({
      where: { organizationId_yearMonth: { organizationId, yearMonth } },
    });
    if (existing && existing.status !== 'draft') {
      throw new BadRequestException(
        `Period is ${existing.status} — unlock is not allowed; create notes only on draft`,
      );
    }
    if (existing && !payload.force) {
      throw new BadRequestException(
        'Draft period already exists — pass force=true to regenerate',
      );
    }

    const { from, to, daysInMonth } = monthBounds(yearMonth);
    const settings = await this.getSettings(organizationId);
    const expected =
      settings.workingDaysMode === 'calendar'
        ? daysInMonth
        : settings.fixedWorkingDays || 26;

    const [employees, policy, off] = await Promise.all([
      this.prisma.attendanceEmployee.findMany({
        where: { organizationId, isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.attendance.getPolicy(organizationId),
      this.leave.getAttendanceOffDays(organizationId, from, to),
    ]);

    const daily = await this.attendance.listDaily(organizationId, { from, to });
    const unpaidMap = await this.unpaidLeaveDaysByEmployee(
      organizationId,
      from,
      to,
      policy.weekendDays,
      off.holidays,
    );
    const incentiveMap = await this.incentiveByEmployee(
      organizationId,
      yearMonth,
      employees.map((e) => ({ id: e.id, userId: e.userId, name: e.name })),
    );
    const allowanceTypes = await this.ensureAllowanceTypes(organizationId);

    type LineCreate = {
      organizationId: string;
      employeeId: string;
      userId: string | null;
      employeeName: string;
      employeeCode: string | null;
      department: string | null;
      basicBdt: number;
      allowancesBdt: number;
      incentiveBdt: number;
      attendanceBonusBdt: number;
      specialBonusBdt: number;
      absentDays: number;
      unpaidLeaveDays: number;
      lateCount: number;
      earlyLeaveCount: number;
      expectedWorkingDays: number;
      absentDeductionBdt: number;
      unpaidLeaveDeductionBdt: number;
      latePenaltyBdt: number;
      grossBdt: number;
      deductionsBdt: number;
      netBdt: number;
      breakdown: Record<string, unknown>;
    };

    const lineData: LineCreate[] = [];
    for (const emp of employees) {
      const profile = await this.resolveProfileForMonth(
        organizationId,
        emp.id,
        yearMonth,
      );
      if (!profile) continue;

      const rows = daily.filter((r) => r.employeeId === emp.id);
      const absentDays = rows.filter((r) => r.status === 'absent').length;
      const lateCount = rows.filter((r) => r.isLate).length;
      const earlyLeaveCount = rows.filter((r) => r.isEarlyLeave).length;
      const unpaidLeaveDays = unpaidMap.get(emp.id) ?? 0;
      const resolved = this.resolveAllowances(profile, allowanceTypes);
      const allowancesBdt = resolved.total;
      /** Deduction base excludes incentive (Option 1). */
      const deductionPoolBdt =
        settings.deductionBase === 'gross'
          ? roundMoney(profile.basicBdt + allowancesBdt)
          : profile.basicBdt;
      const dayRate = expected > 0 ? deductionPoolBdt / expected : 0;
      const absentDeductionBdt = roundMoney(dayRate * absentDays);
      const unpaidLeaveDeductionBdt = roundMoney(dayRate * unpaidLeaveDays);
      const lateChunks =
        settings.lateEveryDays > 0
          ? Math.floor(lateCount / settings.lateEveryDays)
          : 0;
      const latePayDays = lateChunks * (settings.lateDeductDays || 0);
      const latePenaltyBdt = roundMoney(dayRate * latePayDays);
      const inc = incentiveMap.get(emp.id) ?? {
        incentiveBdt: 0,
        attendanceBonusBdt: 0,
        specialBonusBdt: 0,
        details: [],
      };
      const deductionsBdt = roundMoney(
        absentDeductionBdt + unpaidLeaveDeductionBdt + latePenaltyBdt,
      );
      const grossBdt = roundMoney(
        profile.basicBdt +
          allowancesBdt +
          inc.incentiveBdt +
          inc.attendanceBonusBdt +
          inc.specialBonusBdt,
      );
      const netBdt = roundMoney(grossBdt - deductionsBdt);

      lineData.push({
        organizationId,
        employeeId: emp.id,
        userId: emp.userId,
        employeeName: emp.name,
        employeeCode: emp.employeeCode,
        department: emp.department,
        basicBdt: profile.basicBdt,
        allowancesBdt,
        incentiveBdt: roundMoney(inc.incentiveBdt),
        attendanceBonusBdt: roundMoney(inc.attendanceBonusBdt),
        specialBonusBdt: roundMoney(inc.specialBonusBdt),
        absentDays,
        unpaidLeaveDays,
        lateCount,
        earlyLeaveCount,
        expectedWorkingDays: expected,
        absentDeductionBdt,
        unpaidLeaveDeductionBdt,
        latePenaltyBdt,
        grossBdt,
        deductionsBdt,
        netBdt,
        breakdown: {
          yearMonth,
          from,
          to,
          dayRate: roundMoney(dayRate),
          deductionBase: settings.deductionBase,
          deductionPoolBdt,
          workingDaysMode: settings.workingDaysMode,
          lateEveryDays: settings.lateEveryDays,
          lateDeductDays: settings.lateDeductDays,
          latePayDays,
          profileId: profile.id,
          presentDays: rows.filter((r) => r.status === 'present').length,
          leaveDays: rows.filter((r) => r.status === 'leave').length,
          holidayDays: rows.filter((r) => r.status === 'holiday').length,
          weekendDays: rows.filter((r) => r.status === 'weekend').length,
          noShiftDays: rows.filter((r) => r.status === 'no_shift').length,
          incentiveImported: Boolean(incentiveMap.has(emp.id)),
          allowanceLines: resolved.lines
            .filter((l) => l.amountBdt > 0)
            .map((l) => ({
              allowanceTypeId: l.allowanceTypeId,
              name: l.name ?? 'Allowance',
              amountBdt: l.amountBdt,
            })),
          ...(inc.details.length
            ? { incentiveDetails: inc.details }
            : {}),
        },
      });
    }

    if (lineData.length === 0) {
      throw new BadRequestException(
        'No salary profiles for active employees — seed or create profiles first',
      );
    }

    const totals = lineData.reduce(
      (acc, l) => {
        acc.gross += l.grossBdt;
        acc.ded += l.deductionsBdt;
        acc.inc +=
          l.incentiveBdt + l.attendanceBonusBdt + l.specialBonusBdt;
        acc.net += l.netBdt;
        return acc;
      },
      { gross: 0, ded: 0, inc: 0, net: 0 },
    );

    const period = await this.prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.payrollLine.deleteMany({ where: { periodId: existing.id } });
        await tx.payrollPeriod.delete({ where: { id: existing.id } });
      }
      return tx.payrollPeriod.create({
        data: {
          organizationId,
          yearMonth,
          status: 'draft',
          totalGrossBdt: roundMoney(totals.gross),
          totalDeductionsBdt: roundMoney(totals.ded),
          totalIncentiveBdt: roundMoney(totals.inc),
          totalNetBdt: roundMoney(totals.net),
          lineCount: lineData.length,
          calculatedAt: new Date(),
          notes: payload.notes?.trim() || null,
          lines: { create: lineData },
        },
        include: { lines: { orderBy: { employeeName: 'asc' } } },
      });
    });

    return this.mapPeriod(period, true);
  }

  async approvePeriod(
    organizationId: string,
    yearMonth: string,
    actor: { userId: string; name: string },
  ): Promise<PayrollPeriod> {
    const row = await this.prisma.payrollPeriod.findUnique({
      where: { organizationId_yearMonth: { organizationId, yearMonth } },
    });
    if (!row) throw new NotFoundException('Payroll period not found');
    if (row.status !== 'draft') {
      throw new BadRequestException('Only draft periods can be approved');
    }
    const updated = await this.prisma.payrollPeriod.update({
      where: { id: row.id },
      data: {
        status: 'approved',
        approvedAt: new Date(),
        approvedByUserId: actor.userId,
        approvedByName: actor.name,
      },
      include: { lines: { orderBy: { employeeName: 'asc' } } },
    });
    return this.mapPeriod(updated, true);
  }

  async markPaid(
    organizationId: string,
    yearMonth: string,
    actor: { userId: string; name: string },
  ): Promise<PayrollPeriod> {
    const row = await this.prisma.payrollPeriod.findUnique({
      where: { organizationId_yearMonth: { organizationId, yearMonth } },
    });
    if (!row) throw new NotFoundException('Payroll period not found');
    if (row.status !== 'approved') {
      throw new BadRequestException('Only approved periods can be marked paid');
    }
    const updated = await this.prisma.payrollPeriod.update({
      where: { id: row.id },
      data: {
        status: 'paid',
        paidAt: new Date(),
        paidByUserId: actor.userId,
        paidByName: actor.name,
      },
      include: { lines: { orderBy: { employeeName: 'asc' } } },
    });
    return this.mapPeriod(updated, true);
  }

  async myPayslips(
    organizationId: string,
    userId: string,
  ): Promise<PayrollLine[]> {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { organizationId, userId, isActive: true },
      select: { id: true },
    });
    if (!emp) return [];
    const lines = await this.prisma.payrollLine.findMany({
      where: {
        organizationId,
        employeeId: emp.id,
        period: { status: { in: ['approved', 'paid'] } },
      },
      include: { period: { select: { yearMonth: true, status: true } } },
      orderBy: { period: { yearMonth: 'desc' } },
      take: 24,
    });
    return lines.map((l) => ({
      ...this.mapLine(l),
      breakdown: {
        ...(l.breakdown && typeof l.breakdown === 'object'
          ? (l.breakdown as Record<string, unknown>)
          : {}),
        yearMonth: l.period.yearMonth,
        periodStatus: l.period.status,
      },
    }));
  }

  exportPeriodCsv(period: PayrollPeriod): string {
    const lines = period.lines ?? [];
    const header = [
      'employee',
      'code',
      'department',
      'basic',
      'allowances',
      'incentive',
      'attendanceBonus',
      'specialBonus',
      'absentDays',
      'unpaidLeaveDays',
      'lateCount',
      'absentDeduction',
      'unpaidLeaveDeduction',
      'latePenalty',
      'gross',
      'deductions',
      'net',
    ].join(',');
    const esc = (v: string | number | null | undefined) => {
      const raw = v == null ? '' : String(v);
      return /[",\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
    };
    return [
      header,
      ...lines.map((l) =>
        [
          l.employeeName,
          l.employeeCode,
          l.department,
          l.basicBdt,
          l.allowancesBdt,
          l.incentiveBdt,
          l.attendanceBonusBdt,
          l.specialBonusBdt,
          l.absentDays,
          l.unpaidLeaveDays,
          l.lateCount,
          l.absentDeductionBdt,
          l.unpaidLeaveDeductionBdt,
          l.latePenaltyBdt,
          l.grossBdt,
          l.deductionsBdt,
          l.netBdt,
        ]
          .map(esc)
          .join(','),
      ),
    ].join('\n');
  }
}
