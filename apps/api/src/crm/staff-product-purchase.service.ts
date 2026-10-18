import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateStaffProductPurchasePayload,
  ListStaffProductPurchasesQuery,
  StaffProductPurchase,
  StaffProductPurchaseLine,
  StaffPurchaseQueue,
  UpdateStaffProductPurchasePayload,
} from '@laam/types';
import { calcStaffPurchaseLineTotal } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { InventoryCatalogService } from './inventory-catalog.service';
import { PayrollService } from './payroll.service';

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeLines(
  lines: StaffProductPurchaseLine[],
): {
  lines: StaffProductPurchaseLine[];
  subtotalBdt: number;
  discountTotalBdt: number;
  totalBdt: number;
} {
  const normalized: StaffProductPurchaseLine[] = lines.map((line) => {
    const lineTotalBdt = calcStaffPurchaseLineTotal({
      unitPriceBdt: line.unitPriceBdt,
      qty: line.qty,
      discountType: line.discountType,
      discountValue: line.discountValue,
    });
    return {
      productId: line.productId,
      variantId: line.variantId ?? null,
      productName: line.productName.trim(),
      variantLabel: line.variantLabel?.trim() || null,
      unitPriceBdt: roundMoney(line.unitPriceBdt),
      qty: line.qty,
      discountType: line.discountType,
      discountValue: roundMoney(line.discountValue),
      lineTotalBdt,
    };
  });
  const subtotalBdt = roundMoney(
    normalized.reduce((s, l) => s + l.unitPriceBdt * l.qty, 0),
  );
  const totalBdt = roundMoney(
    normalized.reduce((s, l) => s + l.lineTotalBdt, 0),
  );
  const discountTotalBdt = roundMoney(Math.max(0, subtotalBdt - totalBdt));
  return { lines: normalized, subtotalBdt, discountTotalBdt, totalBdt };
}

function parseLinesJson(raw: unknown): StaffProductPurchaseLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (row): row is StaffProductPurchaseLine =>
      !!row &&
      typeof row === 'object' &&
      typeof (row as StaffProductPurchaseLine).productId === 'string' &&
      typeof (row as StaffProductPurchaseLine).productName === 'string',
  );
}

function stockDeltaForQty(qty: number, sign: -1 | 1): number {
  const units = Math.ceil(qty);
  return sign * units;
}

@Injectable()
export class StaffProductPurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: InventoryCatalogService,
    private readonly payroll: PayrollService,
  ) {}

  requireOrg(organizationId: string | null | undefined): asserts organizationId is string {
    if (!organizationId) throw new BadRequestException('Organization required');
  }

  private mapRow(row: {
    id: string;
    organizationId: string;
    employeeId: string;
    yearMonth: string;
    status: string;
    linesJson: unknown;
    subtotalBdt: number;
    discountTotalBdt: number;
    totalBdt: number;
    notes: string | null;
    createdByUserId: string;
    approvedByUserId: string | null;
    approvedAt: Date | null;
    stockAdjusted: boolean;
    createdAt: Date;
    updatedAt: Date;
    employee: { name: string; employeeCode: string | null };
  }): StaffProductPurchase {
    return {
      id: row.id,
      organizationId: row.organizationId,
      employeeId: row.employeeId,
      employeeName: row.employee.name,
      employeeCode: row.employee.employeeCode,
      yearMonth: row.yearMonth,
      status: row.status as StaffProductPurchase['status'],
      lines: parseLinesJson(row.linesJson),
      subtotalBdt: row.subtotalBdt,
      discountTotalBdt: row.discountTotalBdt,
      totalBdt: row.totalBdt,
      notes: row.notes,
      createdByUserId: row.createdByUserId,
      approvedByUserId: row.approvedByUserId,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      stockAdjusted: row.stockAdjusted,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async requireEmployee(organizationId: string, employeeId: string) {
    const emp = await this.prisma.attendanceEmployee.findFirst({
      where: { id: employeeId, organizationId },
      select: { id: true, name: true, employeeCode: true },
    });
    if (!emp) throw new BadRequestException('Employee not found in organization');
    return emp;
  }

  async list(
    organizationId: string,
    query: ListStaffProductPurchasesQuery,
  ): Promise<
    | StaffProductPurchase[]
    | {
        items: StaffProductPurchase[];
        total: number;
        page: number;
        pageSize: number;
      }
  > {
    const q = query.q?.trim();
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 50));
    const paginate = query.page != null || query.pageSize != null || Boolean(q);

    const where = {
      organizationId,
      ...(query.yearMonth ? { yearMonth: query.yearMonth } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(q
        ? {
            employee: {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { employeeCode: { contains: q, mode: 'insensitive' as const } },
                { devicePin: { contains: q, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.staffProductPurchase.count({ where }),
      this.prisma.staffProductPurchase.findMany({
        where,
        include: {
          employee: { select: { name: true, employeeCode: true } },
        },
        orderBy: [{ yearMonth: 'desc' }, { createdAt: 'desc' }],
        skip: paginate ? (page - 1) * pageSize : 0,
        take: paginate ? pageSize : 500,
      }),
    ]);
    const items = rows.map((r) => this.mapRow(r));
    if (!paginate) return items;
    return { items, total, page, pageSize };
  }

  async getDraftQueue(organizationId: string): Promise<StaffPurchaseQueue> {
    const where = { organizationId, status: 'draft' as const };
    const [pendingCount, rows] = await Promise.all([
      this.prisma.staffProductPurchase.count({ where }),
      this.prisma.staffProductPurchase.findMany({
        where,
        include: {
          employee: { select: { name: true, employeeCode: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 6,
      }),
    ]);
    return {
      pendingCount,
      items: rows.map((row) => {
        const mapped = this.mapRow(row);
        return {
          id: mapped.id,
          employeeName: mapped.employeeName,
          yearMonth: mapped.yearMonth,
          totalBdt: mapped.totalBdt,
          createdAt: mapped.createdAt,
        };
      }),
    };
  }

  async get(
    organizationId: string,
    id: string,
  ): Promise<StaffProductPurchase> {
    const row = await this.prisma.staffProductPurchase.findFirst({
      where: { id, organizationId },
      include: {
        employee: { select: { name: true, employeeCode: true } },
      },
    });
    if (!row) throw new NotFoundException('Staff product purchase not found');
    return this.mapRow(row);
  }

  async create(
    organizationId: string,
    payload: CreateStaffProductPurchasePayload,
    actor: { userId: string },
  ): Promise<StaffProductPurchase> {
    await this.requireEmployee(organizationId, payload.employeeId);
    const totals = normalizeLines(payload.lines);
    const row = await this.prisma.staffProductPurchase.create({
      data: {
        organizationId,
        employeeId: payload.employeeId,
        yearMonth: payload.yearMonth,
        status: 'draft',
        linesJson: totals.lines,
        subtotalBdt: totals.subtotalBdt,
        discountTotalBdt: totals.discountTotalBdt,
        totalBdt: totals.totalBdt,
        notes: payload.notes?.trim() || null,
        createdByUserId: actor.userId,
      },
      include: {
        employee: { select: { name: true, employeeCode: true } },
      },
    });
    return this.mapRow(row);
  }

  async update(
    organizationId: string,
    id: string,
    payload: UpdateStaffProductPurchasePayload,
  ): Promise<StaffProductPurchase> {
    const existing = await this.prisma.staffProductPurchase.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Staff product purchase not found');
    if (existing.status !== 'draft') {
      throw new BadRequestException('Only draft purchases can be updated');
    }
    if (payload.employeeId) {
      await this.requireEmployee(organizationId, payload.employeeId);
    }
    const totals = payload.lines
      ? normalizeLines(payload.lines)
      : null;
    const row = await this.prisma.staffProductPurchase.update({
      where: { id },
      data: {
        ...(payload.employeeId ? { employeeId: payload.employeeId } : {}),
        ...(payload.yearMonth ? { yearMonth: payload.yearMonth } : {}),
        ...(payload.notes !== undefined
          ? { notes: payload.notes?.trim() || null }
          : {}),
        ...(totals
          ? {
              linesJson: totals.lines,
              subtotalBdt: totals.subtotalBdt,
              discountTotalBdt: totals.discountTotalBdt,
              totalBdt: totals.totalBdt,
            }
          : {}),
      },
      include: {
        employee: { select: { name: true, employeeCode: true } },
      },
    });
    return this.mapRow(row);
  }

  async approve(
    organizationId: string,
    id: string,
    actor: { userId: string },
  ): Promise<StaffProductPurchase> {
    const existing = await this.prisma.staffProductPurchase.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Staff product purchase not found');
    if (existing.status !== 'draft') {
      throw new BadRequestException('Only draft purchases can be approved');
    }

    const settings = await this.payroll.getSettings(organizationId);
    if (
      settings.ppcRequireSeparateApprover &&
      actor.userId === existing.createdByUserId
    ) {
      throw new BadRequestException(
        'Staff product purchase must be approved by a different user than the creator',
      );
    }

    const lines = parseLinesJson(existing.linesJson);
    for (const line of lines) {
      const delta = stockDeltaForQty(line.qty, -1);
      if (delta === 0) continue;
      await this.catalog.adjustStock(
        organizationId,
        line.productId,
        {
          variantId: line.variantId ?? undefined,
          delta,
          reason: 'gift_sample',
          note: `Staff product purchase ${id}`,
        },
        { userId: actor.userId },
      );
    }

    const row = await this.prisma.staffProductPurchase.update({
      where: { id },
      data: {
        status: 'approved',
        approvedByUserId: actor.userId,
        approvedAt: new Date(),
        stockAdjusted: true,
      },
      include: {
        employee: { select: { name: true, employeeCode: true } },
      },
    });
    return this.mapRow(row);
  }

  async cancel(
    organizationId: string,
    id: string,
  ): Promise<StaffProductPurchase> {
    const existing = await this.prisma.staffProductPurchase.findFirst({
      where: { id, organizationId },
    });
    if (!existing) throw new NotFoundException('Staff product purchase not found');
    if (existing.status === 'deducted') {
      throw new BadRequestException(
        'Already deducted in payroll — cannot cancel',
      );
    }
    if (existing.status === 'cancelled') {
      throw new BadRequestException('Purchase is already cancelled');
    }

    if (existing.stockAdjusted) {
      const lines = parseLinesJson(existing.linesJson);
      for (const line of lines) {
        const delta = stockDeltaForQty(line.qty, 1);
        if (delta === 0) continue;
        await this.catalog.adjustStock(
          organizationId,
          line.productId,
          {
            variantId: line.variantId ?? undefined,
            delta,
            reason: 'gift_sample',
            note: `Restore cancelled staff product purchase ${id}`,
          },
        );
      }
    }

    const row = await this.prisma.staffProductPurchase.update({
      where: { id },
      data: { status: 'cancelled', stockAdjusted: false },
      include: {
        employee: { select: { name: true, employeeCode: true } },
      },
    });

    const draftPeriod = await this.prisma.payrollPeriod.findFirst({
      where: {
        organizationId,
        yearMonth: existing.yearMonth,
        status: 'draft',
      },
      select: { id: true },
    });

    const mapped = this.mapRow(row);
    if (draftPeriod) {
      return { ...mapped, requiresPayrollRegenerate: true };
    }
    return mapped;
  }
}
