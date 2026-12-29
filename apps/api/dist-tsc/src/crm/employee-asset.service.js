"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeAssetService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const CATEGORIES = new Set([
    'laptop',
    'phone',
    'sim',
    'id_card',
    'accessory',
    'other',
]);
const STATUSES = new Set(['assigned', 'returned', 'lost']);
let EmployeeAssetService = class EmployeeAssetService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    map(row) {
        return {
            id: row.id,
            employeeId: row.employeeId,
            name: row.name,
            category: (CATEGORIES.has(row.category) ? row.category : 'other'),
            serialNumber: row.serialNumber,
            assignedOn: row.assignedOn,
            returnedOn: row.returnedOn,
            status: (STATUSES.has(row.status) ? row.status : 'assigned'),
            notes: row.notes,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async requireEmployee(organizationId, employeeId) {
        const emp = await this.prisma.attendanceEmployee.findFirst({
            where: { id: employeeId, organizationId },
            select: { id: true },
        });
        if (!emp)
            throw new common_1.NotFoundException('Employee not found');
    }
    async list(organizationId, employeeId) {
        await this.requireEmployee(organizationId, employeeId);
        const rows = await this.prisma.employeeAsset.findMany({
            where: { organizationId, employeeId },
            orderBy: [{ status: 'asc' }, { assignedOn: 'desc' }],
        });
        return rows.map((r) => this.map(r));
    }
    async create(organizationId, employeeId, payload) {
        await this.requireEmployee(organizationId, employeeId);
        const row = await this.prisma.employeeAsset.create({
            data: {
                organizationId,
                employeeId,
                name: payload.name.trim(),
                category: payload.category ?? 'other',
                serialNumber: payload.serialNumber?.trim() || null,
                assignedOn: payload.assignedOn,
                status: 'assigned',
                notes: payload.notes?.trim() || null,
            },
        });
        return this.map(row);
    }
    async update(organizationId, employeeId, assetId, payload) {
        const existing = await this.prisma.employeeAsset.findFirst({
            where: { id: assetId, organizationId, employeeId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Asset not found');
        const nextStatus = payload.status ?? existing.status;
        if (nextStatus === 'returned' && !(payload.returnedOn ?? existing.returnedOn)) {
            throw new common_1.BadRequestException('returnedOn is required when status is returned');
        }
        const row = await this.prisma.employeeAsset.update({
            where: { id: assetId },
            data: {
                ...(payload.name !== undefined ? { name: payload.name.trim() } : {}),
                ...(payload.category !== undefined ? { category: payload.category } : {}),
                ...(payload.serialNumber !== undefined
                    ? { serialNumber: payload.serialNumber?.trim() || null }
                    : {}),
                ...(payload.assignedOn !== undefined
                    ? { assignedOn: payload.assignedOn }
                    : {}),
                ...(payload.returnedOn !== undefined
                    ? { returnedOn: payload.returnedOn?.trim() || null }
                    : {}),
                ...(payload.status !== undefined ? { status: payload.status } : {}),
                ...(payload.notes !== undefined
                    ? { notes: payload.notes?.trim() || null }
                    : {}),
            },
        });
        return this.map(row);
    }
    async remove(organizationId, employeeId, assetId) {
        const existing = await this.prisma.employeeAsset.findFirst({
            where: { id: assetId, organizationId, employeeId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Asset not found');
        await this.prisma.employeeAsset.delete({ where: { id: assetId } });
        return { ok: true };
    }
};
exports.EmployeeAssetService = EmployeeAssetService;
exports.EmployeeAssetService = EmployeeAssetService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], EmployeeAssetService);
