"use strict";
var WebsiteOrdersIngestController_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebsiteOrdersIngestController = exports.WebsiteIntegrationsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const website_ingest_rate_limit_1 = require("./website-ingest-rate-limit");
const website_ingest_security_util_1 = require("./website-ingest-security.util");
const website_ingest_log_service_1 = require("./website-ingest-log.service");
const website_integrations_service_1 = require("./website-integrations.service");
const website_orders_ingest_service_1 = require("./website-orders-ingest.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
function extractIngestToken(headers, query) {
    const header = headers['x-laam-ingest-token'] ??
        headers['x-website-token'] ??
        headers['authorization'];
    const headerValue = Array.isArray(header) ? header[0] : header;
    if (headerValue) {
        const raw = headerValue.trim();
        if (raw.toLowerCase().startsWith('bearer '))
            return raw.slice(7).trim();
        return raw;
    }
    const q = query['token'];
    const qValue = Array.isArray(q) ? q[0] : q;
    return (qValue ?? '').trim();
}
/** WooCommerce sends `{"webhook_id":N}` when saving/activating a webhook (not an order). */
function isWooCommerceWebhookPing(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body))
        return false;
    const root = body;
    const hasWebhookId = root['webhook_id'] != null;
    const hasOrderId = root['id'] != null;
    const hasLines = Array.isArray(root['line_items']) && root['line_items'].length > 0;
    return hasWebhookId && !hasOrderId && !hasLines;
}
function tooManyRequests(message, retryAfter) {
    return new common_1.HttpException({ statusCode: common_1.HttpStatus.TOO_MANY_REQUESTS, message, retryAfter }, common_1.HttpStatus.TOO_MANY_REQUESTS);
}
/**
 * Rate limits + token auth for public ingest:
 * 1. IP with too many wrong tokens → 429 (before any DB lookup)
 * 2. IP flood guard
 * 3. resolve token — a wrong token counts against the IP
 * 4. per-store limit
 */
async function authenticateIngest(websites, token, requestIp) {
    const ipKey = `ip:${requestIp || 'unknown'}`;
    if (website_ingest_rate_limit_1.websiteIngestInvalidTokenByIpLimiter.isLimited(ipKey)) {
        throw tooManyRequests('Too many invalid ingest tokens from this IP. Retry later.', 600);
    }
    const flood = website_ingest_rate_limit_1.websiteIngestFloodByIpLimiter.check(ipKey);
    if (!flood.allowed) {
        throw tooManyRequests('Ingest rate limit exceeded from this IP. Retry later.', flood.retryAfterSec);
    }
    let store;
    try {
        store = await websites.resolveByIngestToken(token);
    }
    catch (error) {
        if (error instanceof common_1.UnauthorizedException)
            website_ingest_rate_limit_1.websiteIngestInvalidTokenByIpLimiter.check(ipKey);
        throw error;
    }
    const byStore = website_ingest_rate_limit_1.websiteIngestByStoreLimiter.check(`store:${store.id}`);
    if (!byStore.allowed) {
        throw tooManyRequests('Ingest rate limit exceeded for this store. Retry later.', byStore.retryAfterSec);
    }
    return store;
}
let WebsiteIntegrationsController = class WebsiteIntegrationsController {
    constructor(websites, ingestLog) {
        this.websites = websites;
        this.ingestLog = ingestLog;
    }
    list(user) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.list(user.organizationId);
    }
    create(user, body) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.create(user.organizationId, parseBody(types_1.createWebsiteStorePayloadSchema, body));
    }
    getIngestConfig(user) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.getIngestConfig(user.organizationId);
    }
    updateIngestConfig(user, body) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.updateIngestConfig(user.organizationId, parseBody(types_1.updateWebsiteIngestConfigPayloadSchema, body));
    }
    ingestSummary(user, id, from, to, tz) {
        this.websites.requireOrg(user.organizationId);
        return this.ingestLog.summary(user.organizationId, id, { from, to, timeZone: tz });
    }
    ingestLogs(user, id, from, to, result, channel, search, page, pageSize) {
        this.websites.requireOrg(user.organizationId);
        return this.ingestLog.list(user.organizationId, id, {
            from,
            to,
            result,
            channel,
            search,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 25,
        });
    }
    get(user, id) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.get(user.organizationId, id);
    }
    update(user, id, body) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.update(user.organizationId, id, parseBody(types_1.updateWebsiteStorePayloadSchema, body));
    }
    rotate(user, id) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.rotateToken(user.organizationId, id);
    }
    rotateWebhookSecret(user, id) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.rotateWebhookSecret(user.organizationId, id);
    }
    disconnect(user, id) {
        this.websites.requireOrg(user.organizationId);
        return this.websites.disconnect(user.organizationId, id);
    }
};
exports.WebsiteIntegrationsController = WebsiteIntegrationsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List connected website / e-commerce stores' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create website store + ingest token (shown once)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Get)('ingest-config'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get website ingest ops rules (duplicate match window for Incomplete ↔ Pending linking)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "getIngestConfig", null);
tslib_1.__decorate([
    (0, common_1.Put)('ingest-config'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update website ingest duplicate-match window' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "updateIngestConfig", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/ingest-summary'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Orders per day from this store + rejected deliveries' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('from')),
    tslib_1.__param(3, (0, common_1.Query)('to')),
    tslib_1.__param(4, (0, common_1.Query)('tz')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "ingestSummary", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/ingest-logs'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Delivery log for this store (webhook / auto-sync / manual sync)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('from')),
    tslib_1.__param(3, (0, common_1.Query)('to')),
    tslib_1.__param(4, (0, common_1.Query)('result')),
    tslib_1.__param(5, (0, common_1.Query)('channel')),
    tslib_1.__param(6, (0, common_1.Query)('search')),
    tslib_1.__param(7, (0, common_1.Query)('page')),
    tslib_1.__param(8, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "ingestLogs", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get website store' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Put)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update website store' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/rotate-token'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Rotate ingest token (new token shown once)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "rotate", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/rotate-webhook-secret'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Rotate WooCommerce webhook HMAC secret (shown once; paste into Woo Secret field)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "rotateWebhookSecret", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Disconnect / delete website store' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], WebsiteIntegrationsController.prototype, "disconnect", null);
exports.WebsiteIntegrationsController = WebsiteIntegrationsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Website stores'),
    (0, common_1.Controller)('crm/settings/websites'),
    tslib_1.__metadata("design:paramtypes", [website_integrations_service_1.WebsiteIntegrationsService,
        website_ingest_log_service_1.WebsiteIngestLogService])
], WebsiteIntegrationsController);
let WebsiteOrdersIngestController = WebsiteOrdersIngestController_1 = class WebsiteOrdersIngestController {
    constructor(websites, ingest) {
        this.websites = websites;
        this.ingest = ingest;
        this.logger = new common_1.Logger(WebsiteOrdersIngestController_1.name);
    }
    async ingestCanonical(headers, query, body, req) {
        const token = extractIngestToken(headers, query);
        if (!token)
            throw new common_1.UnauthorizedException('Missing ingest token');
        const requestIp = (0, website_ingest_security_util_1.clientIpFromRequestLike)(req);
        const store = await authenticateIngest(this.websites, token, requestIp);
        return this.ingest.ingestCanonical(store, body, {
            channel: 'webhook',
            clientIp: requestIp,
        });
    }
    async ingestWooCommerce(headers, query, body, req) {
        const token = extractIngestToken(headers, query);
        if (!token)
            throw new common_1.UnauthorizedException('Missing ingest token');
        const requestIp = (0, website_ingest_security_util_1.clientIpFromRequestLike)(req);
        const store = await authenticateIngest(this.websites, token, requestIp);
        const webhookSecret = this.websites.getWebhookSecret(store.credentialsEnc);
        const signatureHeader = headers['x-wc-webhook-signature'];
        const hasSignatureHeader = Boolean((Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader)?.trim());
        const forceRequireSig = process.env['LAAM_REQUIRE_WOO_SIGNATURE'] === 'true' ||
            process.env['LAAM_REQUIRE_WOO_SIGNATURE'] === '1';
        // Token in the Delivery URL is always required.
        // HMAC: verify when Woo sends X-WC-Webhook-Signature (Secret field filled).
        // If Secret is left empty in Woo, no signature header → token-only auth (common setup).
        // Set LAAM_REQUIRE_WOO_SIGNATURE=1 to require HMAC even when header is missing.
        if (hasSignatureHeader || forceRequireSig) {
            if (!webhookSecret) {
                throw new common_1.UnauthorizedException('WooCommerce webhook secret not configured. Rotate webhook secret in CRM settings and paste into WooCommerce webhook Secret field.');
            }
            (0, website_ingest_security_util_1.verifyWooWebhookSignature)({
                rawBody: req.rawBody,
                signatureHeader,
                secret: webhookSecret,
            });
        }
        // Save/activate in Woo sends a ping body — acknowledge so admin UI does not show 400.
        if (isWooCommerceWebhookPing(body)) {
            return { ok: true, message: 'WooCommerce webhook endpoint is reachable' };
        }
        // Woo disables a webhook after 5 failed deliveries in a row, so an order we
        // turn down (no phone, no items) must still get a 2xx. It is in the ingest log,
        // and the background sync re-reads anything a crash dropped.
        try {
            return await this.ingest.ingestWooCommerce(store, body, {
                channel: 'webhook',
                // Transport IP is Woo/hosting — only use if mapper has no customer IP meta.
                clientIp: requestIp,
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Order not accepted';
            if (!(error instanceof common_1.HttpException) || error.getStatus() >= 500) {
                this.logger.error(`Woo webhook ${store.name} (${store.id}) failed: ${message}`);
            }
            return { ok: false, accepted: false, message };
        }
    }
};
exports.WebsiteOrdersIngestController = WebsiteOrdersIngestController;
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)(),
    (0, swagger_1.ApiOperation)({
        summary: 'Canonical website order ingest (custom sites). Auth: X-Laam-Ingest-Token or Bearer. Rate limited.',
    }),
    (0, swagger_1.ApiHeader)({ name: 'X-Laam-Ingest-Token', required: true }),
    tslib_1.__param(0, (0, common_1.Headers)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__param(3, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], WebsiteOrdersIngestController.prototype, "ingestCanonical", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('woocommerce'),
    (0, swagger_1.ApiOperation)({
        summary: 'WooCommerce order webhook adapter → CRM. Auth: ingest token + X-WC-Webhook-Signature when secret configured.',
    }),
    (0, swagger_1.ApiHeader)({ name: 'X-Laam-Ingest-Token', required: true }),
    (0, swagger_1.ApiHeader)({ name: 'X-WC-Webhook-Signature', required: false }),
    tslib_1.__param(0, (0, common_1.Headers)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__param(3, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], WebsiteOrdersIngestController.prototype, "ingestWooCommerce", null);
exports.WebsiteOrdersIngestController = WebsiteOrdersIngestController = WebsiteOrdersIngestController_1 = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Website order ingest'),
    (0, common_1.Controller)('crm/integrations/website-orders'),
    tslib_1.__metadata("design:paramtypes", [website_integrations_service_1.WebsiteIntegrationsService,
        website_orders_ingest_service_1.WebsiteOrdersIngestService])
], WebsiteOrdersIngestController);
