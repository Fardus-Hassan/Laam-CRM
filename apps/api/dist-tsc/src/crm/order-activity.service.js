"use strict";
var OrderActivityService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrderActivityService = exports.ORDER_CLIENT_ACTIVITY_LABELS = void 0;
exports.describeFieldChanges = describeFieldChanges;
exports.memberActivityDisplayName = memberActivityDisplayName;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const actor_util_1 = require("../common/actor.util");
const prisma_service_1 = require("../prisma/prisma.service");
/** Client-triggered detail actions (no separate mutation). */
exports.ORDER_CLIENT_ACTIVITY_LABELS = {
    whatsapp_opened: { type: 'note', label: 'WhatsApp opened' },
    phone_copied: { type: 'note', label: 'Phone copied' },
    print_invoice: { type: 'note', label: 'Invoice printed' },
    print_packing: { type: 'note', label: 'Packing slip printed' },
    print_barcode: { type: 'note', label: 'Barcode printed' },
};
let OrderActivityService = OrderActivityService_1 = class OrderActivityService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(OrderActivityService_1.name);
    }
    async actorName(userId) {
        if (!userId)
            return null;
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { name: true, email: true },
        });
        if (!user)
            return null;
        return (0, actor_util_1.formatActorLabel)(user.name, user.email);
    }
    /**
     * Persist an order Activity row. Failures are logged and never throw when
     * called outside a transaction (so dial / print still succeed).
     */
    async record(input, client) {
        const actorName = input.actorName !== undefined
            ? input.actorName
            : await this.actorName(input.actorUserId);
        const data = {
            organizationId: input.organizationId,
            orderId: input.orderId,
            type: input.type,
            label: input.label.slice(0, 300),
            description: input.description?.trim() || null,
            actorUserId: input.actorUserId ?? null,
            actorName: actorName ?? null,
        };
        if (client) {
            await client.orderActivity.create({ data });
            return;
        }
        try {
            await this.prisma.orderActivity.create({ data });
        }
        catch (e) {
            this.logger.error(`Order activity not recorded: ${input.label} (${input.orderId})`, e);
        }
    }
};
exports.OrderActivityService = OrderActivityService;
exports.OrderActivityService = OrderActivityService = OrderActivityService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], OrderActivityService);
function normalizeActivityValue(v) {
    if (typeof v === 'string') {
        return v.normalize('NFC').replace(/\s+/g, ' ').trim();
    }
    return v ?? null;
}
/** "a → b" lines for fields that changed. */
function describeFieldChanges(before, after, labels) {
    const lines = [];
    for (const [key, label] of Object.entries(labels)) {
        if (!(key in after))
            continue;
        const from = normalizeActivityValue(before[key]);
        const to = normalizeActivityValue(after[key]);
        if (JSON.stringify(from) === JSON.stringify(to))
            continue;
        const show = (v) => v == null || v === ''
            ? '—'
            : typeof v === 'object'
                ? JSON.stringify(v)
                : String(v);
        lines.push(`${label}: ${show(from)} → ${show(to)}`);
    }
    return lines.length ? lines.join('\n') : null;
}
/** Short member name for Activity titles: "Name (email)" → "Name". */
function memberActivityDisplayName(actorName) {
    const raw = actorName?.trim();
    if (!raw || raw === 'System')
        return 'Member';
    if (/^Website\s*·/i.test(raw))
        return 'Member';
    const withEmail = raw.match(/^(.+?)\s*\([^)]+@[^)]+\)\s*$/);
    return withEmail?.[1]?.trim() || raw;
}
