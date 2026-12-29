"use strict";
var MetaCapiService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MetaCapiService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const meta_ads_util_1 = require("./meta-ads.util");
const MAX_ATTEMPTS = 8;
let MetaCapiService = MetaCapiService_1 = class MetaCapiService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(MetaCapiService_1.name);
    }
    /** Called after an order status change. Never throws. */
    async onStatusChange(organizationId, orderId, status) {
        try {
            const settings = await this.prisma.metaAdsSettings.findUnique({
                where: { organizationId },
                select: { saleBasis: true },
            });
            const basis = settings?.saleBasis === 'confirm' ? 'confirm' : 'delivered';
            if (!(0, meta_ads_util_1.capiCountsSale)(basis, status))
                return;
            const eventId = `purchase_${orderId}`;
            const existing = await this.prisma.metaCapiDelivery.findUnique({
                where: { organizationId_eventId: { organizationId, eventId } },
            });
            if (existing?.status === 'sent' || existing?.status === 'skipped')
                return;
            const row = existing
                ? existing
                : await this.prisma.metaCapiDelivery.create({
                    data: {
                        organizationId,
                        orderId,
                        eventId,
                        eventName: 'Purchase',
                        status: 'pending',
                    },
                });
            await this.dispatch(row.id);
        }
        catch (error) {
            this.logger.warn(`CAPI queue failed for order ${orderId}: ${error instanceof Error ? error.message : error}`);
        }
    }
    async retryWaiting() {
        const rows = await this.prisma.metaCapiDelivery.findMany({
            where: { status: { in: ['pending', 'waiting', 'failed'] }, attempts: { lt: MAX_ATTEMPTS } },
            orderBy: { updatedAt: 'asc' },
            take: 30,
            select: { id: true },
        });
        for (const row of rows) {
            await this.dispatch(row.id);
        }
    }
    async testPixel(pixelId, tokenEnc) {
        const token = this.readToken(tokenEnc);
        const url = (0, meta_ads_util_1.graphUrl)(pixelId);
        url.searchParams.set('fields', 'name');
        url.searchParams.set('access_token', token);
        const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        const body = (await response.json().catch(() => null));
        if (!response.ok || body?.error) {
            return { ok: false, name: null, error: (0, meta_ads_util_1.metaErrorMessage)(body, 'Meta rejected this Pixel') };
        }
        return { ok: true, name: body?.name?.trim() || pixelId };
    }
    async dispatch(id) {
        const row = await this.prisma.metaCapiDelivery.findUnique({ where: { id } });
        if (!row || row.status === 'sent' || row.status === 'skipped')
            return;
        if (!(0, meta_ads_util_1.capiEventIsFresh)(row.createdAt)) {
            await this.mark(row.id, 'skipped', row.attempts, 'Older than 6 days, so Meta would reject it');
            return;
        }
        if (row.attempts >= MAX_ATTEMPTS) {
            await this.mark(row.id, 'skipped', row.attempts, 'Stopped after repeated Meta errors');
            return;
        }
        const settings = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId: row.organizationId },
            select: { pixelId: true, capiTokenEnc: true, saleBasis: true },
        });
        if (!settings?.pixelId || !settings.capiTokenEnc) {
            await this.mark(row.id, 'waiting', row.attempts, null);
            return;
        }
        const order = await this.prisma.order.findFirst({
            where: { id: row.orderId, organizationId: row.organizationId, deletedAt: null },
            select: {
                orderNumber: true,
                amount: true,
                customerPhone: true,
                customerEmail: true,
                customerName: true,
                district: true,
                clientIp: true,
                landingUrl: true,
                itemsCount: true,
                lineItems: { select: { sku: true, productId: true } },
            },
        });
        if (!order) {
            await this.mark(row.id, 'skipped', row.attempts, 'Order was deleted');
            return;
        }
        try {
            const token = this.readToken(settings.capiTokenEnc);
            const event = (0, meta_ads_util_1.buildCapiPurchase)({
                eventId: row.eventId,
                eventTimeSec: Math.floor(Date.now() / 1000),
                orderNumber: order.orderNumber,
                amount: order.amount,
                phone: order.customerPhone,
                email: order.customerEmail,
                customerName: order.customerName,
                district: order.district,
                clientIp: order.clientIp,
                landingUrl: order.landingUrl,
                contentIds: order.lineItems.map((line) => line.sku || line.productId || '').filter(Boolean),
                numItems: order.itemsCount,
            });
            const url = (0, meta_ads_util_1.graphUrl)(`${settings.pixelId}/events`);
            url.searchParams.set('access_token', token);
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data: [event] }),
                signal: AbortSignal.timeout(15_000),
            });
            const body = (await response.json().catch(() => null));
            if (!response.ok || body?.error || !body?.events_received) {
                await this.mark(row.id, 'failed', row.attempts + 1, (0, meta_ads_util_1.metaErrorMessage)(body, 'Meta did not accept the purchase'));
                return;
            }
            await this.prisma.metaCapiDelivery.update({
                where: { id: row.id },
                data: { status: 'sent', sentAt: new Date(), attempts: row.attempts + 1, lastError: null },
            });
        }
        catch (error) {
            await this.mark(row.id, 'failed', row.attempts + 1, error instanceof Error ? error.message.slice(0, 300) : 'Could not reach Meta');
        }
    }
    readToken(tokenEnc) {
        const token = (0, credentials_crypto_util_1.decryptSecret)(tokenEnc).trim();
        if (!token)
            throw new Error('Saved Conversions API token is empty');
        return token;
    }
    mark(id, status, attempts, lastError) {
        return this.prisma.metaCapiDelivery.update({
            where: { id },
            data: { status, attempts, lastError },
        });
    }
};
exports.MetaCapiService = MetaCapiService;
exports.MetaCapiService = MetaCapiService = MetaCapiService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MetaCapiService);
