"use strict";
var CourierWebhookService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierWebhookService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const carrybee_sync_service_1 = require("./carrybee-sync.service");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const courier_webhook_util_1 = require("./courier-webhook.util");
const pathao_sync_service_1 = require("./pathao-sync.service");
const website_ingest_rate_limit_1 = require("./website-ingest-rate-limit");
const webhookLimiter = new website_ingest_rate_limit_1.SlidingWindowRateLimiter(500, 60_000);
const LOOKUP_RETRY_MS = 400;
const LOOKUP_RETRY_ATTEMPTS = 6;
const LOG_KEEP = 200;
let CourierWebhookService = CourierWebhookService_1 = class CourierWebhookService {
    constructor(prisma, pathaoSync, carrybeeSync) {
        this.prisma = prisma;
        this.pathaoSync = pathaoSync;
        this.carrybeeSync = carrybeeSync;
        this.logger = new common_1.Logger(CourierWebhookService_1.name);
    }
    async handle(provider, token, headers, body) {
        const rawToken = token.trim();
        if (!rawToken) {
            throw new common_1.UnauthorizedException('Missing courier webhook token');
        }
        const limit = webhookLimiter.check(`${provider}:${rawToken}`);
        if (!limit.allowed) {
            return {
                status: 429,
                headers: { 'Retry-After': String(limit.retryAfterSec) },
                body: { ok: false, message: 'Too many webhook requests' },
            };
        }
        const row = await this.prisma.courierIntegration.findUnique({
            where: { webhookTokenHash: (0, courier_webhook_util_1.hashWebhookToken)(rawToken) },
        });
        if (!row ||
            row.provider !== provider ||
            !row.enabled ||
            !row.webhookSecretEnc) {
            throw new common_1.UnauthorizedException('Invalid or disabled courier webhook');
        }
        let secret = '';
        try {
            secret = (0, credentials_crypto_util_1.decryptSecret)(row.webhookSecretEnc);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or disabled courier webhook');
        }
        const payload = (0, courier_webhook_util_1.readWebhookBody)(body);
        const handshake = (0, courier_webhook_util_1.isCourierWebhookHandshake)(provider, payload, headers);
        const signature = (0, courier_webhook_util_1.courierSignatureHeader)(provider, headers);
        const event = (0, courier_webhook_util_1.webhookEventName)(payload) || (handshake ? 'webhook_integration' : null);
        const consignmentId = (0, courier_webhook_util_1.extractConsignmentId)(payload);
        const merchantOrderId = (0, courier_webhook_util_1.extractMerchantOrderId)(payload);
        if (!signature || !(0, courier_webhook_util_1.secretsEqual)(signature, secret)) {
            await this.markWebhook(row.id, 'Webhook secret did not match');
            await this.writeLog({
                organizationId: row.organizationId,
                provider,
                event,
                consignmentId,
                merchantOrderId,
                result: 'rejected',
                message: 'Webhook secret did not match',
            });
            throw new common_1.UnauthorizedException('Invalid courier webhook secret');
        }
        const replyHeaders = this.handshakeHeaders(provider, row.webhookHandshakeEnc, headers);
        if (handshake) {
            await this.markWebhook(row.id, null);
            await this.writeLog({
                organizationId: row.organizationId,
                provider,
                event,
                consignmentId,
                merchantOrderId,
                result: 'handshake',
                message: 'Webhook handshake accepted',
            });
            return {
                status: 202,
                headers: replyHeaders,
                body: { ok: true, message: 'Webhook handshake accepted' },
            };
        }
        if (!consignmentId && !merchantOrderId) {
            await this.markWebhook(row.id, 'Webhook had no consignment or order number');
            await this.writeLog({
                organizationId: row.organizationId,
                provider,
                event,
                result: 'skipped',
                message: 'No consignment on webhook',
            });
            return {
                status: 202,
                headers: replyHeaders,
                body: { ok: true, accepted: false, message: 'No consignment on webhook' },
            };
        }
        const order = await this.findOrderWithRetry(row.organizationId, provider, consignmentId, merchantOrderId);
        if (!order?.courierConsignmentId) {
            const message = order
                ? 'Order consignment is not saved yet'
                : 'Order not in this shop';
            await this.markWebhook(row.id, order ? message : null);
            await this.writeLog({
                organizationId: row.organizationId,
                provider,
                event,
                consignmentId,
                merchantOrderId,
                orderId: order?.id,
                orderNumber: order?.orderNumber,
                result: 'skipped',
                message,
            });
            return {
                status: 202,
                headers: replyHeaders,
                body: { ok: true, accepted: false, message },
            };
        }
        try {
            const synced = provider === 'pathao'
                ? await this.pathaoSync.syncOrder(row.organizationId, order.id, {
                    fromWebhook: true,
                })
                : await this.carrybeeSync.syncOrder(row.organizationId, order.id, {
                    fromWebhook: true,
                });
            if (!synced.ok) {
                const message = synced.error || 'Courier status could not be re-read';
                await this.markWebhook(row.id, message.slice(0, 500));
                await this.writeLog({
                    organizationId: row.organizationId,
                    provider,
                    event,
                    consignmentId,
                    merchantOrderId,
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    result: 'failed',
                    message,
                });
            }
            else {
                await this.markWebhook(row.id, null);
                await this.writeLog({
                    organizationId: row.organizationId,
                    provider,
                    event,
                    consignmentId,
                    merchantOrderId,
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    result: synced.updated ? 'updated' : 'unchanged',
                    message: synced.updated
                        ? 'Courier status updated from live re-read'
                        : 'Courier status already current',
                });
            }
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.warn(`${provider} webhook sync failed for ${order.id}: ${message}`);
            await this.markWebhook(row.id, message.slice(0, 500));
            await this.writeLog({
                organizationId: row.organizationId,
                provider,
                event,
                consignmentId,
                merchantOrderId,
                orderId: order.id,
                orderNumber: order.orderNumber,
                result: 'failed',
                message,
            });
        }
        return {
            status: 202,
            headers: replyHeaders,
            body: { ok: true, accepted: true },
        };
    }
    async findOrderWithRetry(organizationId, provider, consignmentId, merchantOrderId) {
        for (let attempt = 0; attempt < LOOKUP_RETRY_ATTEMPTS; attempt += 1) {
            const order = await this.findOrder(organizationId, provider, consignmentId, merchantOrderId);
            if (order?.courierConsignmentId)
                return order;
            if (attempt < LOOKUP_RETRY_ATTEMPTS - 1) {
                await this.pause(LOOKUP_RETRY_MS);
            }
            else {
                return order;
            }
        }
        return null;
    }
    /** Consignment wins. Merchant order number is only a fallback. */
    async findOrder(organizationId, provider, consignmentId, merchantOrderId) {
        if (consignmentId) {
            const byConsignment = await this.prisma.order.findFirst({
                where: {
                    organizationId,
                    courierProvider: provider,
                    courierConsignmentId: consignmentId,
                },
                select: { id: true, orderNumber: true, courierConsignmentId: true },
            });
            if (byConsignment)
                return byConsignment;
        }
        if (!merchantOrderId)
            return null;
        return this.prisma.order.findFirst({
            where: {
                organizationId,
                courierProvider: provider,
                OR: [{ orderNumber: merchantOrderId }, { id: merchantOrderId }],
            },
            select: { id: true, orderNumber: true, courierConsignmentId: true },
        });
    }
    handshakeHeaders(provider, handshakeEnc, headers) {
        if (provider === 'pathao') {
            return { [courier_webhook_util_1.PATHAO_HANDSHAKE_HEADER]: courier_webhook_util_1.PATHAO_WEBHOOK_HANDSHAKE_SECRET };
        }
        let stored = '';
        if (handshakeEnc) {
            try {
                stored = (0, credentials_crypto_util_1.decryptSecret)(handshakeEnc).trim();
            }
            catch {
                stored = '';
            }
        }
        const echoed = (0, courier_webhook_util_1.headerValue)(headers, courier_webhook_util_1.CARRYBEE_HANDSHAKE_HEADER);
        const value = stored || echoed;
        return value ? { [courier_webhook_util_1.CARRYBEE_HANDSHAKE_HEADER]: value } : {};
    }
    async markWebhook(id, error) {
        await this.prisma.courierIntegration.update({
            where: { id },
            data: {
                lastWebhookAt: new Date(),
                lastWebhookError: error,
            },
        });
    }
    async writeLog(input) {
        try {
            await this.prisma.courierWebhookLog.create({
                data: {
                    organizationId: input.organizationId,
                    provider: input.provider,
                    event: input.event?.slice(0, 80) || null,
                    consignmentId: input.consignmentId?.slice(0, 80) || null,
                    merchantOrderId: input.merchantOrderId?.slice(0, 80) || null,
                    orderId: input.orderId || null,
                    orderNumber: input.orderNumber || null,
                    result: input.result,
                    message: input.message?.slice(0, 500) || null,
                },
            });
            const extra = await this.prisma.courierWebhookLog.findMany({
                where: {
                    organizationId: input.organizationId,
                    provider: input.provider,
                },
                orderBy: { createdAt: 'desc' },
                skip: LOG_KEEP,
                select: { id: true },
            });
            if (extra.length) {
                await this.prisma.courierWebhookLog.deleteMany({
                    where: { id: { in: extra.map((row) => row.id) } },
                });
            }
        }
        catch (err) {
            this.logger.warn(`Courier webhook log skipped: ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    pause(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
};
exports.CourierWebhookService = CourierWebhookService;
exports.CourierWebhookService = CourierWebhookService = CourierWebhookService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        pathao_sync_service_1.PathaoSyncService,
        carrybee_sync_service_1.CarrybeeSyncService])
], CourierWebhookService);
