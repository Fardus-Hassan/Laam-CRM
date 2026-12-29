"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityBlocksService = void 0;
exports.normalizeBlockPhone = normalizeBlockPhone;
exports.normalizeBlockIp = normalizeBlockIp;
exports.normalizeBlockValue = normalizeBlockValue;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const phone_util_1 = require("./phone.util");
const BLOCK_REASONS = new Set([
    'fraud',
    'duplicate',
    'abuse',
    'chargeback',
    'manual',
    'other',
]);
function normalizeBlockPhone(value) {
    return (0, phone_util_1.normalizeBdPhone)(value) || value.replace(/\D/g, '');
}
function normalizeBlockIp(value) {
    const raw = value.trim().toLowerCase();
    if (raw.startsWith('::ffff:'))
        return raw.slice(7);
    return raw;
}
function normalizeBlockValue(type, value) {
    return type === 'mobile' ? normalizeBlockPhone(value) : normalizeBlockIp(value);
}
function isValidIpShape(value) {
    const v = normalizeBlockIp(value);
    // IPv4 simple
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(v)) {
        return v.split('.').every((part) => {
            const n = Number(part);
            return n >= 0 && n <= 255;
        });
    }
    // IPv6 loose
    if (v.includes(':') && /^[0-9a-f:]+$/i.test(v) && v.length >= 3)
        return true;
    return false;
}
let SecurityBlocksService = class SecurityBlocksService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    activeWhere(organizationId) {
        return {
            organizationId,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        };
    }
    async activeCount(organizationId) {
        return this.prisma.securityBlock.count({
            where: this.activeWhere(organizationId),
        });
    }
    /**
     * Returns true when phone and/or IP is currently blocked.
     * Checks primary phone, alternate phone (same type mobile), and IP.
     */
    async isBlocked(organizationId, opts) {
        const checks = [];
        const seenMobile = new Set();
        const phones = [
            opts.phone,
            opts.altMobile,
            ...(opts.phones ?? []),
        ];
        for (const raw of phones) {
            const phone = raw?.trim();
            if (!phone)
                continue;
            const digits = normalizeBlockPhone(phone);
            if (digits.length < 5 || seenMobile.has(digits))
                continue;
            seenMobile.add(digits);
            checks.push({ type: 'mobile', value: digits });
        }
        const ip = opts.ip?.trim();
        if (ip && ip.toLowerCase() !== 'unknown') {
            const n = normalizeBlockIp(ip);
            if (n && isValidIpShape(n))
                checks.push({ type: 'ip', value: n });
        }
        if (!checks.length)
            return { blocked: false };
        const rows = await this.prisma.securityBlock.findMany({
            where: {
                organizationId,
                OR: checks.map((c) => ({ type: c.type, value: c.value })),
                AND: [
                    {
                        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                    },
                ],
            },
            take: 1,
        });
        const hit = rows[0];
        if (!hit)
            return { blocked: false };
        return {
            blocked: true,
            type: hit.type,
            value: hit.valueDisplay || hit.value,
            reason: hit.reason,
        };
    }
    async assertNotBlocked(organizationId, opts) {
        const hit = await this.isBlocked(organizationId, opts);
        if (!hit.blocked)
            return;
        const label = hit.type === 'ip' ? 'IP address' : 'mobile number';
        throw new common_1.BadRequestException(`This ${label} is blocked (${hit.reason ?? 'security'}) and cannot place orders.`);
    }
    /** Prefer for order create/ingest: drop junk proxy values like "unknown". */
    sanitizeClientIp(raw) {
        const v = raw?.trim();
        if (!v || v.toLowerCase() === 'unknown')
            return undefined;
        const normalized = normalizeBlockIp(v);
        if (!normalized || !isValidIpShape(normalized))
            return undefined;
        return normalized;
    }
    async list(organizationId, query) {
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 10));
        const now = new Date();
        const soon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        const where = {
            organizationId,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            ...(query.type ? { type: query.type } : {}),
            ...(query.search?.trim()
                ? {
                    OR: [
                        { value: { contains: query.search.trim(), mode: 'insensitive' } },
                        { valueDisplay: { contains: query.search.trim(), mode: 'insensitive' } },
                        { note: { contains: query.search.trim(), mode: 'insensitive' } },
                        { blockedByName: { contains: query.search.trim(), mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows, ipCount, mobileCount, expiringSoon] = await Promise.all([
            this.prisma.securityBlock.count({ where }),
            this.prisma.securityBlock.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.securityBlock.count({
                where: { ...this.activeWhere(organizationId), type: 'ip' },
            }),
            this.prisma.securityBlock.count({
                where: { ...this.activeWhere(organizationId), type: 'mobile' },
            }),
            this.prisma.securityBlock.count({
                where: {
                    organizationId,
                    expiresAt: { gt: now, lte: soon },
                },
            }),
        ]);
        return {
            items: rows.map((row) => this.toEntry(row)),
            total,
            page,
            pageSize,
            summary: {
                total: ipCount + mobileCount,
                ipCount,
                mobileCount,
                expiringSoon,
            },
        };
    }
    async create(organizationId, input, actor, meta) {
        const type = input.type;
        if (type !== 'ip' && type !== 'mobile') {
            throw new common_1.BadRequestException('type must be ip or mobile');
        }
        if (!BLOCK_REASONS.has(input.reason)) {
            throw new common_1.BadRequestException('Invalid block reason');
        }
        const display = input.value.trim();
        const value = normalizeBlockValue(type, display);
        if (type === 'mobile' && value.length < 5) {
            throw new common_1.BadRequestException('Enter a valid mobile number');
        }
        if (type === 'ip' && !isValidIpShape(display)) {
            throw new common_1.BadRequestException('Enter a valid IPv4 or IPv6 address');
        }
        const expiresAt = input.expiresInDays && input.expiresInDays > 0
            ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
            : null;
        const lastOrderId = meta?.lastOrderId?.trim() || null;
        const orderCount = typeof meta?.orderCount === 'number' && meta.orderCount > 0
            ? Math.floor(meta.orderCount)
            : lastOrderId
                ? 1
                : 0;
        try {
            const row = await this.prisma.securityBlock.upsert({
                where: {
                    organizationId_type_value: {
                        organizationId,
                        type,
                        value,
                    },
                },
                create: {
                    organizationId,
                    type,
                    value,
                    valueDisplay: display,
                    reason: input.reason,
                    note: input.note?.trim() || null,
                    blockedByUserId: actor.userId ?? null,
                    blockedByName: actor.name ?? 'System',
                    expiresAt,
                    lastOrderId,
                    orderCount,
                },
                update: {
                    valueDisplay: display,
                    reason: input.reason,
                    note: input.note?.trim() || null,
                    blockedByUserId: actor.userId ?? null,
                    blockedByName: actor.name ?? 'System',
                    expiresAt,
                    ...(lastOrderId
                        ? {
                            lastOrderId,
                            orderCount: { increment: 1 },
                        }
                        : {}),
                },
            });
            return this.toEntry(row);
        }
        catch {
            throw new common_1.ConflictException('Could not create block entry');
        }
    }
    async remove(organizationId, id) {
        const existing = await this.prisma.securityBlock.findFirst({
            where: { id, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Block entry not found');
        await this.prisma.securityBlock.delete({ where: { id } });
    }
    toEntry(row) {
        return {
            id: row.id,
            type: row.type,
            value: row.valueDisplay || row.value,
            reason: row.reason,
            note: row.note ?? undefined,
            blockedBy: row.blockedByUserId ?? 'system',
            blockedByName: row.blockedByName ?? 'System',
            createdAt: row.createdAt.toISOString(),
            expiresAt: row.expiresAt?.toISOString(),
            orderCount: row.orderCount,
            lastOrderId: row.lastOrderId ?? undefined,
        };
    }
};
exports.SecurityBlocksService = SecurityBlocksService;
exports.SecurityBlocksService = SecurityBlocksService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SecurityBlocksService);
