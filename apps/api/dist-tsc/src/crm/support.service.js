"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupportService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("./notifications.service");
let SupportService = class SupportService {
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    async list(organizationId, query) {
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 20));
        const search = query.search?.trim();
        const where = { organizationId };
        if (query.status)
            where.status = query.status;
        if (search) {
            where.OR = [
                { subject: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
                { customerMobile: { contains: search, mode: 'insensitive' } },
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { assigneeName: { contains: search, mode: 'insensitive' } },
            ];
        }
        const [total, rows, allForSummary] = await Promise.all([
            this.prisma.supportTicket.count({ where }),
            this.prisma.supportTicket.findMany({
                where,
                orderBy: [{ updatedAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.supportTicket.findMany({
                where: { organizationId },
                select: { status: true, priority: true },
            }),
        ]);
        return {
            items: rows.map((r) => this.toTicket(r)),
            total,
            page,
            pageSize,
            summary: {
                open: allForSummary.filter((t) => t.status === 'open').length,
                pending: allForSummary.filter((t) => t.status === 'pending').length,
                resolved: allForSummary.filter((t) => t.status === 'resolved').length,
                urgent: allForSummary.filter((t) => t.priority === 'urgent' &&
                    (t.status === 'open' || t.status === 'pending')).length,
            },
        };
    }
    async getById(organizationId, id) {
        const row = await this.prisma.supportTicket.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Ticket not found');
        return this.toTicket(row);
    }
    async create(organizationId, input, actor) {
        const subject = input.subject?.trim();
        const body = input.body?.trim();
        const customerName = input.customerName?.trim();
        const customerMobile = input.customerMobile?.trim();
        if (!subject || subject.length < 3) {
            throw new common_1.BadRequestException('Subject must be at least 3 characters');
        }
        if (!body || body.length < 3) {
            throw new common_1.BadRequestException('Message must be at least 3 characters');
        }
        if (!customerName)
            throw new common_1.BadRequestException('Customer name is required');
        if (!customerMobile) {
            throw new common_1.BadRequestException('Customer mobile is required');
        }
        const orderNumber = input.orderNumber?.trim() || null;
        let orderId = null;
        if (orderNumber) {
            const order = await this.prisma.order.findFirst({
                where: { organizationId, orderNumber, deletedAt: null },
                select: { id: true },
            });
            orderId = order?.id ?? null;
        }
        const now = new Date();
        const messages = [
            {
                id: (0, crypto_1.randomUUID)(),
                authorName: actor?.name || 'Staff',
                authorRole: 'agent',
                body,
                createdAt: now.toISOString(),
            },
        ];
        const row = await this.prisma.supportTicket.create({
            data: {
                organizationId,
                subject,
                status: 'open',
                priority: input.priority ?? 'medium',
                customerName,
                customerMobile,
                orderId,
                orderNumber,
                assigneeName: actor?.name || null,
                createdByUserId: actor?.userId || null,
                createdByName: actor?.name || null,
                messages: messages,
            },
        });
        const priority = row.priority ?? 'medium';
        const isUrgent = priority === 'urgent' || priority === 'high';
        this.notifications.notifySafe({
            organizationId,
            type: 'ticket',
            title: isUrgent ? `Urgent ticket: ${subject}` : `New ticket: ${subject}`,
            body: `${customerName} — ${customerMobile}`,
            href: '/dashboard/support',
            excludeUserId: actor?.userId,
        });
        return this.toTicket(row);
    }
    async reply(organizationId, id, body, actor) {
        const text = body?.trim();
        if (!text)
            throw new common_1.BadRequestException('Reply body is required');
        const existing = await this.prisma.supportTicket.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Ticket not found');
        const messages = this.readMessages(existing.messages);
        messages.push({
            id: (0, crypto_1.randomUUID)(),
            authorName: actor?.name || 'Staff',
            authorRole: 'agent',
            body: text,
            createdAt: new Date().toISOString(),
        });
        const updated = await this.prisma.supportTicket.update({
            where: { id },
            data: {
                messages: messages,
                ...(existing.status === 'open' ? { status: 'pending' } : {}),
            },
        });
        return this.toTicket(updated);
    }
    async updateStatus(organizationId, id, status, actor) {
        const existing = await this.prisma.supportTicket.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Ticket not found');
        const messages = this.readMessages(existing.messages);
        if (status !== existing.status) {
            messages.push({
                id: (0, crypto_1.randomUUID)(),
                authorName: actor?.name || 'System',
                authorRole: 'system',
                body: `Status → ${status}`,
                createdAt: new Date().toISOString(),
            });
        }
        const updated = await this.prisma.supportTicket.update({
            where: { id },
            data: {
                status,
                messages: messages,
            },
        });
        return this.toTicket(updated);
    }
    async openCount(organizationId) {
        return this.prisma.supportTicket.count({
            where: {
                organizationId,
                status: { in: ['open', 'pending'] },
            },
        });
    }
    toTicket(row) {
        return {
            id: row.id,
            subject: row.subject,
            status: row.status,
            priority: row.priority,
            customerName: row.customerName,
            customerMobile: row.customerMobile,
            orderId: row.orderId ?? undefined,
            orderNumber: row.orderNumber ?? undefined,
            assigneeName: row.assigneeName ?? undefined,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            messages: this.readMessages(row.messages),
        };
    }
    readMessages(raw) {
        if (!Array.isArray(raw))
            return [];
        const out = [];
        for (const item of raw) {
            if (!item || typeof item !== 'object')
                continue;
            const o = item;
            if (typeof o['id'] !== 'string' || typeof o['body'] !== 'string')
                continue;
            const role = o['authorRole'];
            if (role !== 'agent' && role !== 'customer' && role !== 'system')
                continue;
            out.push({
                id: o['id'],
                authorName: typeof o['authorName'] === 'string' ? o['authorName'] : 'Unknown',
                authorRole: role,
                body: o['body'],
                createdAt: typeof o['createdAt'] === 'string'
                    ? o['createdAt']
                    : new Date().toISOString(),
            });
        }
        return out;
    }
};
exports.SupportService = SupportService;
exports.SupportService = SupportService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService])
], SupportService);
