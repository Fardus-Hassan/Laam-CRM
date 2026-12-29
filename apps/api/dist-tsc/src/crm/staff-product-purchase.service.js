"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StaffProductPurchaseService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const payroll_service_1 = require("./payroll.service");
function roundMoney(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}
function normalizeLines(lines) {
    const normalized = lines.map((line) => {
        const lineTotalBdt = (0, types_1.calcStaffPurchaseLineTotal)({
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
    const subtotalBdt = roundMoney(normalized.reduce((s, l) => s + l.unitPriceBdt * l.qty, 0));
    const totalBdt = roundMoney(normalized.reduce((s, l) => s + l.lineTotalBdt, 0));
    const discountTotalBdt = roundMoney(Math.max(0, subtotalBdt - totalBdt));
    return { lines: normalized, subtotalBdt, discountTotalBdt, totalBdt };
}
function parseLinesJson(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.filter((row) => !!row &&
        typeof row === 'object' &&
        typeof row.productId === 'string' &&
        typeof row.productName === 'string');
}
function stockDeltaForQty(qty, sign) {
    const units = Math.ceil(qty);
    return sign * units;
}
let StaffProductPurchaseService = class StaffProductPurchaseService {
    constructor(prisma, catalog, payroll) {
        this.prisma = prisma;
        this.catalog = catalog;
        this.payroll = payroll;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    mapRow(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            employeeId: row.employeeId,
            employeeName: row.employee.name,
            employeeCode: row.employee.employeeCode,
            yearMonth: row.yearMonth,
            status: row.status,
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
    async requireEmployee(organizationId, employeeId) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
            select: { id: true, name: true, employeeCode: true },
        });
        if (!emp)
            throw new common_1.BadRequestException('Employee not found in organization');
        return emp;
    }
    async list(organizationId, query) {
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
                            { name: { contains: q, mode: 'insensitive' } },
                            { employeeCode: { contains: q, mode: 'insensitive' } },
                            { devicePin: { contains: q, mode: 'insensitive' } },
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
        if (!paginate)
            return items;
        return { items, total, page, pageSize };
    }
    async getDraftQueue(organizationId) {
        const where = { organizationId, status: 'draft' };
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
    async get(organizationId, id) {
        const row = await this.prisma.staffProductPurchase.findFirst({
            where: { id, organizationId },
            include: {
                employee: { select: { name: true, employeeCode: true } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Staff product purchase not found');
        return this.mapRow(row);
    }
    async create(organizationId, payload, actor) {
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
    async update(organizationId, id, payload) {
        const existing = await this.prisma.staffProductPurchase.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Staff product purchase not found');
        if (existing.status !== 'draft') {
            throw new common_1.BadRequestException('Only draft purchases can be updated');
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
    async approve(organizationId, id, actor) {
        const existing = await this.prisma.staffProductPurchase.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Staff product purchase not found');
        if (existing.status !== 'draft') {
            throw new common_1.BadRequestException('Only draft purchases can be approved');
        }
        const settings = await this.payroll.getSettings(organizationId);
        if (settings.ppcRequireSeparateApprover &&
            actor.userId === existing.createdByUserId) {
            throw new common_1.BadRequestException('Staff product purchase must be approved by a different user than the creator');
        }
        const lines = parseLinesJson(existing.linesJson);
        for (const line of lines) {
            const delta = stockDeltaForQty(line.qty, -1);
            if (delta === 0)
                continue;
            await this.catalog.adjustStock(organizationId, line.productId, {
                variantId: line.variantId ?? undefined,
                delta,
                reason: 'gift_sample',
                note: `Staff product purchase ${id}`,
            }, { userId: actor.userId });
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
    async cancel(organizationId, id) {
        const existing = await this.prisma.staffProductPurchase.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Staff product purchase not found');
        if (existing.status === 'deducted') {
            throw new common_1.BadRequestException('Already deducted in payroll — cannot cancel');
        }
        if (existing.status === 'cancelled') {
            throw new common_1.BadRequestException('Purchase is already cancelled');
        }
        if (existing.stockAdjusted) {
            const lines = parseLinesJson(existing.linesJson);
            for (const line of lines) {
                const delta = stockDeltaForQty(line.qty, 1);
                if (delta === 0)
                    continue;
                await this.catalog.adjustStock(organizationId, line.productId, {
                    variantId: line.variantId ?? undefined,
                    delta,
                    reason: 'gift_sample',
                    note: `Restore cancelled staff product purchase ${id}`,
                });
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
};
exports.StaffProductPurchaseService = StaffProductPurchaseService;
exports.StaffProductPurchaseService = StaffProductPurchaseService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_catalog_service_1.InventoryCatalogService,
        payroll_service_1.PayrollService])
], StaffProductPurchaseService);
