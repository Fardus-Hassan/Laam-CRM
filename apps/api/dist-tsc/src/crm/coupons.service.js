"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CouponsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let CouponsService = class CouponsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    toDto(row) {
        return {
            id: row.id,
            code: row.code,
            type: row.type,
            value: row.value,
            minOrderBdt: row.minOrderBdt ?? undefined,
            maxDiscountBdt: row.maxDiscountBdt ?? undefined,
            usageCount: row.usageCount,
            usageLimit: row.usageLimit ?? undefined,
            expiresAt: row.expiresAt?.toISOString().slice(0, 10),
            isActive: row.isActive,
            description: row.description ?? undefined,
        };
    }
    async list(organizationId) {
        const rows = await this.prisma.coupon.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
        });
        return rows.map((r) => this.toDto(r));
    }
    async create(organizationId, payload) {
        const code = payload.code.trim().toUpperCase();
        if (code.length < 2)
            throw new common_1.BadRequestException('Coupon code is too short');
        try {
            const row = await this.prisma.coupon.create({
                data: {
                    organizationId,
                    code,
                    type: payload.type,
                    value: payload.value,
                    minOrderBdt: payload.minOrderBdt ?? null,
                    maxDiscountBdt: payload.maxDiscountBdt ?? null,
                    usageLimit: payload.usageLimit ?? null,
                    expiresAt: payload.expiresAt ? new Date(payload.expiresAt) : null,
                    description: payload.description?.trim() || null,
                    isActive: true,
                },
            });
            return this.toDto(row);
        }
        catch {
            throw new common_1.BadRequestException('Coupon code already exists');
        }
    }
    async toggle(organizationId, id) {
        const existing = await this.prisma.coupon.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Coupon not found');
        const row = await this.prisma.coupon.update({
            where: { id },
            data: { isActive: !existing.isActive },
        });
        return this.toDto(row);
    }
    async update(organizationId, id, payload) {
        const existing = await this.prisma.coupon.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Coupon not found');
        const data = {};
        if (payload.code !== undefined) {
            const code = payload.code.trim().toUpperCase();
            if (code.length < 2)
                throw new common_1.BadRequestException('Coupon code is too short');
            data.code = code;
        }
        if (payload.type !== undefined)
            data.type = payload.type;
        if (payload.value !== undefined)
            data.value = payload.value;
        if (payload.minOrderBdt !== undefined)
            data.minOrderBdt = payload.minOrderBdt;
        if (payload.maxDiscountBdt !== undefined)
            data.maxDiscountBdt = payload.maxDiscountBdt;
        if (payload.usageLimit !== undefined)
            data.usageLimit = payload.usageLimit;
        if (payload.expiresAt !== undefined) {
            data.expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;
        }
        if (payload.description !== undefined) {
            data.description = payload.description?.trim() || null;
        }
        if (payload.isActive !== undefined)
            data.isActive = payload.isActive;
        try {
            const row = await this.prisma.coupon.update({ where: { id }, data });
            return this.toDto(row);
        }
        catch {
            throw new common_1.BadRequestException('Coupon code already exists');
        }
    }
    async remove(organizationId, id) {
        const existing = await this.prisma.coupon.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Coupon not found');
        await this.prisma.coupon.delete({ where: { id } });
    }
    calcDiscount(coupon, amount) {
        if (amount <= 0)
            return 0;
        if (coupon.minOrderBdt && amount < coupon.minOrderBdt)
            return 0;
        let discount = coupon.type === 'percent' ? (amount * coupon.value) / 100 : coupon.value;
        if (coupon.maxDiscountBdt)
            discount = Math.min(discount, coupon.maxDiscountBdt);
        return Math.min(Math.max(0, discount), amount);
    }
    isUsable(coupon) {
        if (!coupon.isActive)
            return { ok: false, message: 'Coupon is inactive' };
        if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
            return { ok: false, message: 'Coupon has expired' };
        }
        if (coupon.usageLimit != null &&
            coupon.usageCount >= coupon.usageLimit) {
            return { ok: false, message: 'Coupon usage limit reached' };
        }
        return { ok: true };
    }
    async validate(organizationId, code, orderSubtotal) {
        const normalized = code.trim().toUpperCase();
        if (!normalized) {
            return { valid: false, discount: 0, message: 'Coupon code is required' };
        }
        const row = await this.prisma.coupon.findFirst({
            where: { organizationId, code: normalized },
        });
        if (!row) {
            return { valid: false, discount: 0, message: 'Invalid coupon code' };
        }
        const coupon = this.toDto(row);
        const usable = this.isUsable(coupon);
        if (!usable.ok) {
            return { valid: false, discount: 0, message: usable.message, coupon };
        }
        const discount = this.calcDiscount(coupon, orderSubtotal);
        if (discount <= 0) {
            return {
                valid: false,
                discount: 0,
                message: coupon.minOrderBdt
                    ? `Minimum order ৳${coupon.minOrderBdt} required`
                    : 'Coupon does not apply to this amount',
                coupon,
            };
        }
        return { valid: true, discount, coupon };
    }
    async consumeUsage(organizationId, code) {
        const normalized = code.trim().toUpperCase();
        if (!normalized)
            return;
        await this.prisma.coupon.updateMany({
            where: { organizationId, code: normalized, isActive: true },
            data: { usageCount: { increment: 1 } },
        });
    }
};
exports.CouponsService = CouponsService;
exports.CouponsService = CouponsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CouponsService);
