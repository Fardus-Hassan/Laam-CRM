"use strict";
var PayrollActivityService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollActivityService = void 0;
exports.maskAccount = maskAccount;
exports.describeChanges = describeChanges;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
/** Last 4 characters only, e.g. "•••• 7890". Never log full account numbers. */
function maskAccount(value) {
    const raw = value?.trim();
    if (!raw)
        return null;
    const tail = raw.replace(/[^0-9A-Za-z]/g, '').slice(-4);
    return raw.length <= 4 ? '••••' : `•••• ${tail}`;
}
/** "a → b" lines for the fields that changed. */
function describeChanges(before, after, labels) {
    const lines = [];
    for (const [key, label] of Object.entries(labels)) {
        if (!(key in after))
            continue;
        const from = before[key];
        const to = after[key];
        if (JSON.stringify(from ?? null) === JSON.stringify(to ?? null))
            continue;
        const show = (v) => v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);
        lines.push(`${label}: ${show(from)} → ${show(to)}`);
    }
    return lines.length ? lines.join('\n') : null;
}
let PayrollActivityService = PayrollActivityService_1 = class PayrollActivityService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(PayrollActivityService_1.name);
    }
    async actorName(userId) {
        if (!userId)
            return null;
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { name: true, email: true },
        });
        return user?.name?.trim() || user?.email || null;
    }
    /**
     * Pass `client` inside a transaction so the trail commits with the change.
     * Outside one, a failed write is logged and never breaks the payroll action.
     */
    async record(input, client) {
        const data = {
            organizationId: input.organizationId,
            entityType: input.entityType,
            entityId: input.entityId ?? null,
            yearMonth: input.yearMonth ?? null,
            action: input.action,
            label: input.label.slice(0, 300),
            description: input.description ?? null,
            actorUserId: input.actorUserId ?? null,
            actorName: await this.actorName(input.actorUserId),
        };
        if (client) {
            await client.payrollActivity.create({ data });
            return;
        }
        try {
            await this.prisma.payrollActivity.create({ data });
        }
        catch (e) {
            this.logger.error(`Payroll activity not recorded: ${input.action}`, e);
        }
    }
    async list(organizationId, query) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 25;
        const where = {
            organizationId,
            ...(query.entityType ? { entityType: query.entityType } : {}),
            ...(query.yearMonth ? { yearMonth: query.yearMonth } : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.payrollActivity.count({ where }),
            this.prisma.payrollActivity.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((r) => ({
                id: r.id,
                entityType: r.entityType,
                entityId: r.entityId,
                yearMonth: r.yearMonth,
                action: r.action,
                label: r.label,
                description: r.description,
                actorName: r.actorName,
                createdAt: r.createdAt.toISOString(),
            })),
            total,
            page,
            pageSize,
        };
    }
};
exports.PayrollActivityService = PayrollActivityService;
exports.PayrollActivityService = PayrollActivityService = PayrollActivityService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PayrollActivityService);
