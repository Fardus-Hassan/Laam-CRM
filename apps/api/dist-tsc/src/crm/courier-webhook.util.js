"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CARRYBEE_HANDSHAKE_HEADER = exports.PATHAO_HANDSHAKE_HEADER = exports.PATHAO_WEBHOOK_HANDSHAKE_SECRET = void 0;
exports.hashWebhookToken = hashWebhookToken;
exports.generateWebhookToken = generateWebhookToken;
exports.generateWebhookSecret = generateWebhookSecret;
exports.publicApiBase = publicApiBase;
exports.courierWebhookUrl = courierWebhookUrl;
exports.headerValue = headerValue;
exports.secretsEqual = secretsEqual;
exports.readWebhookBody = readWebhookBody;
exports.webhookEventName = webhookEventName;
exports.isCourierWebhookHandshake = isCourierWebhookHandshake;
exports.extractConsignmentId = extractConsignmentId;
exports.extractMerchantOrderId = extractMerchantOrderId;
exports.courierSignatureHeader = courierSignatureHeader;
const crypto_1 = require("crypto");
/** Pathao official Woo plugin echoes this on every webhook reply. */
exports.PATHAO_WEBHOOK_HANDSHAKE_SECRET = 'f3992ecc-59da-4cbe-a049-a13da2018d51';
exports.PATHAO_HANDSHAKE_HEADER = 'X-Pathao-Merchant-Webhook-Integration-Secret';
exports.CARRYBEE_HANDSHAKE_HEADER = 'X-CB-Webhook-Integration-Header';
function hashWebhookToken(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
function generateWebhookToken() {
    return `laam_cw_${(0, crypto_1.randomBytes)(24).toString('base64url')}`;
}
function generateWebhookSecret() {
    return (0, crypto_1.randomBytes)(32).toString('hex');
}
function publicApiBase() {
    const raw = (process.env['PUBLIC_API_URL'] ??
        process.env['API_PUBLIC_URL'] ??
        process.env['NEXT_PUBLIC_API_URL'] ??
        '')
        .trim()
        .replace(/\/$/, '');
    if (raw) {
        return raw.endsWith('/api') ? raw : `${raw}/api`;
    }
    const web = (process.env['WEB_URL'] ?? '').trim().replace(/\/$/, '');
    if (web)
        return `${web}/api`;
    return `http://localhost:${process.env['PORT'] ?? '3333'}/api`;
}
function courierWebhookUrl(provider, token) {
    return `${publicApiBase()}/crm/webhooks/${provider}/${encodeURIComponent(token)}`;
}
function headerValue(headers, name) {
    const raw = headers[name] ?? headers[name.toLowerCase()];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return (value ?? '').trim();
}
function secretsEqual(provided, expected) {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) {
        (0, crypto_1.timingSafeEqual)(a, a);
        return false;
    }
    return (0, crypto_1.timingSafeEqual)(a, b);
}
function readWebhookBody(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body))
        return {};
    return body;
}
function webhookEventName(body) {
    const event = body['event'] ?? body['event_name'] ?? body['type'];
    return typeof event === 'string' ? event.trim().toLowerCase() : '';
}
function isCourierWebhookHandshake(provider, body, headers) {
    const event = webhookEventName(body);
    if (event === 'webhook_integration' ||
        event === 'integration' ||
        event === 'handshake') {
        return true;
    }
    if (provider === 'carrybee') {
        const handshake = headerValue(headers, exports.CARRYBEE_HANDSHAKE_HEADER);
        const consignment = extractConsignmentId(body);
        if (handshake && !consignment)
            return true;
    }
    return false;
}
function extractConsignmentId(body) {
    const keys = [
        'consignment_id',
        'consignmentId',
        'tracking_code',
        'trackingCode',
    ];
    for (const key of keys) {
        const value = body[key];
        if (typeof value === 'string' && value.trim())
            return value.trim();
        if (typeof value === 'number' && Number.isFinite(value))
            return String(value);
    }
    const nested = body['data'];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        return extractConsignmentId(nested);
    }
    const order = body['order'];
    if (order && typeof order === 'object' && !Array.isArray(order)) {
        return extractConsignmentId(order);
    }
    return '';
}
function extractMerchantOrderId(body) {
    const keys = ['merchant_order_id', 'merchantOrderId'];
    for (const key of keys) {
        const value = body[key];
        if (typeof value === 'string' && value.trim())
            return value.trim();
        if (typeof value === 'number' && Number.isFinite(value))
            return String(value);
    }
    const nested = body['data'];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        return extractMerchantOrderId(nested);
    }
    const order = body['order'];
    if (order && typeof order === 'object' && !Array.isArray(order)) {
        return extractMerchantOrderId(order);
    }
    return '';
}
function courierSignatureHeader(provider, headers) {
    if (provider === 'pathao') {
        return (headerValue(headers, 'x-pathao-signature') ||
            headerValue(headers, 'x-pathao-webhook-signature'));
    }
    return (headerValue(headers, 'x-carrybee-webhook-signature') ||
        headerValue(headers, 'x-cb-webhook-signature') ||
        headerValue(headers, 'x-carrybee-signature'));
}
