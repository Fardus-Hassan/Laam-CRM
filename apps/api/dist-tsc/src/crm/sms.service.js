"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SmsService = void 0;
exports.normalizeBdLocalMobile = normalizeBdLocalMobile;
exports.renderMessageTemplate = renderMessageTemplate;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const SMS_REQUEST_TIMEOUT_MS = 20_000;
const BULK_SMS_CONCURRENCY = 5;
const DEFAULT_TEMPLATES = [
    {
        slug: 'confirm',
        label: 'Order confirmed',
        message: 'Hi {customer_name}, Your order {invoice_id} has been confirmed. Thank you for choosing {business_name}.',
        sortOrder: 10,
    },
    {
        slug: 'in_courier',
        label: 'In courier',
        message: 'Hi {customer_name}, Your order {invoice_id} is on the way. Tracking: {courier_invoice}. — {business_name}',
        sortOrder: 20,
    },
    {
        slug: 'delivered',
        label: 'Delivered',
        message: 'Hi {customer_name}, Your order {invoice_id} has been delivered. Thank you — {business_name}.',
        sortOrder: 30,
    },
    {
        slug: 'custom',
        label: 'Custom message',
        message: '',
        sortOrder: 100,
    },
];
let SmsService = class SmsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    async getPublic(organizationId) {
        const row = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
        });
        if (!row) {
            return {
                provider: 'custom',
                enabled: false,
                hasCredentials: false,
                apiUrlMasked: null,
                httpMethod: 'GET',
                paramsTemplateMasked: null,
                hasHeaders: false,
                autoSmsOnStatusChange: false,
                statusSmsMap: {},
                lastSentAt: null,
                lastError: null,
                updatedAt: new Date().toISOString(),
            };
        }
        let secrets = null;
        if (row.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        const statusSmsMap = row.statusSmsMap &&
            typeof row.statusSmsMap === 'object' &&
            !Array.isArray(row.statusSmsMap)
            ? row.statusSmsMap
            : {};
        return {
            provider: 'custom',
            enabled: row.enabled,
            hasCredentials: Boolean(secrets?.apiUrl && secrets?.paramsTemplate),
            apiUrlMasked: secrets?.apiUrl ? maskUrl(secrets.apiUrl) : null,
            httpMethod: secrets?.httpMethod === 'POST' ? 'POST' : 'GET',
            paramsTemplateMasked: secrets?.paramsTemplate
                ? maskParamsTemplate(secrets.paramsTemplate)
                : null,
            hasHeaders: Boolean(secrets?.headersJson?.trim()),
            autoSmsOnStatusChange: row.autoSmsOnStatusChange ?? false,
            statusSmsMap,
            lastSentAt: row.lastSentAt?.toISOString() ?? null,
            lastError: row.lastError,
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async upsert(organizationId, input) {
        const existing = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
        });
        let secrets = null;
        if (existing?.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(existing.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        if (input.paramsTemplate?.includes('***')) {
            throw new common_1.BadRequestException('Paste the full Parameters string with your real api_token (masked *** values cannot be saved).');
        }
        const next = {
            apiUrl: input.apiUrl?.trim() || secrets?.apiUrl || '',
            httpMethod: input.httpMethod ?? secrets?.httpMethod ?? 'GET',
            paramsTemplate: input.paramsTemplate !== undefined
                ? input.paramsTemplate.trim()
                : secrets?.paramsTemplate || '',
            headersJson: input.headersJson === undefined
                ? (secrets?.headersJson ?? null)
                : input.headersJson?.trim() || null,
        };
        if (!next.apiUrl || !next.paramsTemplate) {
            throw new common_1.BadRequestException('apiUrl and paramsTemplate are required');
        }
        if (!next.paramsTemplate.includes('{mobile_number}') ||
            !next.paramsTemplate.includes('{sms_text}')) {
            throw new common_1.BadRequestException('paramsTemplate must include {mobile_number} and {sms_text}');
        }
        await this.prisma.smsIntegration.upsert({
            where: { organizationId },
            create: {
                organizationId,
                provider: 'custom',
                enabled: input.enabled ?? false,
                credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(next)),
                autoSmsOnStatusChange: input.autoSmsOnStatusChange ?? false,
                statusSmsMap: input.statusSmsMap ?? {},
                lastError: null,
            },
            update: {
                enabled: input.enabled ?? existing?.enabled ?? false,
                credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(next)),
                ...(input.autoSmsOnStatusChange !== undefined
                    ? { autoSmsOnStatusChange: input.autoSmsOnStatusChange }
                    : {}),
                ...(input.statusSmsMap !== undefined
                    ? { statusSmsMap: input.statusSmsMap }
                    : {}),
                lastError: null,
            },
        });
        await this.ensureDefaultTemplates(organizationId);
        return this.getPublic(organizationId);
    }
    async disconnect(organizationId) {
        await this.prisma.smsIntegration.deleteMany({ where: { organizationId } });
        return this.getPublic(organizationId);
    }
    /** Update auto-SMS toggle/map without requiring credential re-entry. */
    async updateStatusAutomation(organizationId, input) {
        const existing = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
        });
        if (!existing) {
            await this.prisma.smsIntegration.create({
                data: {
                    organizationId,
                    provider: 'custom',
                    enabled: false,
                    autoSmsOnStatusChange: input.autoSmsOnStatusChange ?? false,
                    statusSmsMap: input.statusSmsMap ?? {},
                },
            });
        }
        else {
            await this.prisma.smsIntegration.update({
                where: { organizationId },
                data: {
                    ...(input.autoSmsOnStatusChange !== undefined
                        ? { autoSmsOnStatusChange: input.autoSmsOnStatusChange }
                        : {}),
                    ...(input.statusSmsMap !== undefined
                        ? { statusSmsMap: input.statusSmsMap }
                        : {}),
                },
            });
        }
        await this.ensureDefaultTemplates(organizationId);
        return this.getPublic(organizationId);
    }
    async listTemplates(organizationId) {
        await this.ensureDefaultTemplates(organizationId);
        const rows = await this.prisma.smsTemplate.findMany({
            where: { organizationId },
            orderBy: { sortOrder: 'asc' },
        });
        return rows.map(toTemplateDto);
    }
    async upsertTemplate(organizationId, input) {
        const slug = input.slug
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_');
        if (!slug)
            throw new common_1.BadRequestException('slug required');
        if (!input.label.trim())
            throw new common_1.BadRequestException('label required');
        if (input.id) {
            const existing = await this.prisma.smsTemplate.findFirst({
                where: { id: input.id, organizationId },
            });
            if (!existing)
                throw new common_1.NotFoundException('Template not found');
            const row = await this.prisma.smsTemplate.update({
                where: { id: existing.id },
                data: {
                    slug,
                    label: input.label.trim(),
                    message: input.message,
                    enabled: input.enabled ?? existing.enabled,
                    sortOrder: input.sortOrder ?? existing.sortOrder,
                },
            });
            return toTemplateDto(row);
        }
        const row = await this.prisma.smsTemplate.upsert({
            where: { organizationId_slug: { organizationId, slug } },
            create: {
                organizationId,
                slug,
                label: input.label.trim(),
                message: input.message,
                enabled: input.enabled ?? true,
                sortOrder: input.sortOrder ?? 50,
            },
            update: {
                label: input.label.trim(),
                message: input.message,
                enabled: input.enabled ?? true,
                sortOrder: input.sortOrder ?? 50,
            },
        });
        return toTemplateDto(row);
    }
    async testSend(organizationId, phone, message, actor) {
        const text = message?.trim() ||
            `Laam CRM test SMS at ${new Date().toISOString().slice(0, 19)}`;
        return this.dispatch(organizationId, {
            phone,
            message: text,
            orderId: null,
            actor,
        });
    }
    async sendToCustomer(organizationId, customerId, message, actor) {
        const customer = await this.prisma.customer.findFirst({
            where: { id: customerId, organizationId },
            select: { name: true, phone: true },
        });
        if (!customer)
            throw new common_1.NotFoundException('Customer not found');
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { name: true },
        });
        const rendered = renderMessageTemplate(message, {
            customer_name: customer.name,
            phone: customer.phone,
            business_name: org?.name ?? 'Laam',
            invoice_id: '',
            order_number: '',
            courier_invoice: '',
            courier_tracking: '',
            reference_no: '',
        });
        return this.dispatch(organizationId, {
            phone: customer.phone,
            message: rendered,
            orderId: null,
            actor,
        });
    }
    async sendToOrder(organizationId, orderId, message, actor) {
        const result = await this.renderAndSendToOrder(organizationId, orderId, message, actor, false);
        return result;
    }
    /**
     * Delayed follow-up. A retry passes the claim time so a text that already
     * reached the gateway is not sent again after a crash.
     */
    async sendFollowupToOrder(organizationId, orderId, message, alreadySentSince) {
        await this.renderAndSendToOrder(organizationId, orderId, message, { name: 'SMS follow-up' }, false, alreadySentSince);
    }
    /** Employee or other non-order SMS. Same gateway as an order text. */
    async sendPlain(organizationId, phone, message, actor) {
        await this.dispatch(organizationId, {
            phone,
            message,
            orderId: null,
            actor,
        });
    }
    async renderAndSendToOrder(organizationId, orderId, message, actor, skipIfAlreadySent, alreadySentSince) {
        const order = await this.prisma.order.findFirst({
            where: { id: orderId, organizationId },
        });
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { name: true },
        });
        const rendered = renderMessageTemplate(message, {
            customer_name: order.customerName,
            invoice_id: order.orderNumber,
            order_number: order.orderNumber,
            business_name: org?.name ?? 'Laam',
            phone: order.customerPhone,
            courier_invoice: order.courierConsignmentId ?? '',
            courier_tracking: order.courierTrackingCode ?? '',
            reference_no: order.referenceNo ?? '',
        });
        if (skipIfAlreadySent || alreadySentSince) {
            // Status can bounce (e.g. In courier → Hold → In courier); the customer gets each text once.
            // Follow-up retries only look at logs written after this attempt was claimed.
            const already = await this.prisma.smsLog.findFirst({
                where: {
                    organizationId,
                    orderId: order.id,
                    status: 'sent',
                    message: rendered.trim(),
                    ...(alreadySentSince ? { createdAt: { gte: alreadySentSince } } : {}),
                },
                select: { id: true },
            });
            if (already)
                return null;
        }
        return this.dispatch(organizationId, {
            phone: order.customerPhone,
            message: rendered,
            orderId: order.id,
            actor,
        });
    }
    async sendBulkToOrders(organizationId, orderIds, message, actor) {
        const ids = [...new Set(orderIds.map((id) => id.trim()).filter(Boolean))];
        // Fail fast with the real reason instead of N identical per-order failures.
        await this.resolveSecrets(organizationId);
        let successCount = 0;
        let failedCount = 0;
        for (let i = 0; i < ids.length; i += BULK_SMS_CONCURRENCY) {
            const results = await Promise.allSettled(ids
                .slice(i, i + BULK_SMS_CONCURRENCY)
                .map((id) => this.sendToOrder(organizationId, id, message, actor)));
            for (const r of results) {
                if (r.status === 'fulfilled')
                    successCount += 1;
                else
                    failedCount += 1;
            }
        }
        return {
            successCount,
            failedCount,
            message: `SMS sent to ${successCount} order(s)`,
        };
    }
    /** Fire-and-forget from order status change when org toggle + map are set. */
    async tryAutoSmsOnStatusChange(organizationId, orderId, statusSlug) {
        const integration = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
        });
        if (!integration?.enabled || !integration.autoSmsOnStatusChange)
            return;
        const map = integration.statusSmsMap &&
            typeof integration.statusSmsMap === 'object' &&
            !Array.isArray(integration.statusSmsMap)
            ? integration.statusSmsMap
            : {};
        const templateSlug = map[statusSlug]?.trim();
        if (!templateSlug)
            return;
        await this.ensureDefaultTemplates(organizationId);
        const template = await this.prisma.smsTemplate.findFirst({
            where: { organizationId, slug: templateSlug, enabled: true },
        });
        if (!template?.message?.trim())
            return;
        await this.renderAndSendToOrder(organizationId, orderId, template.message, undefined, true);
    }
    async ensureDefaultTemplates(organizationId) {
        const count = await this.prisma.smsTemplate.count({
            where: { organizationId },
        });
        if (count > 0)
            return;
        await this.prisma.smsTemplate.createMany({
            data: DEFAULT_TEMPLATES.map((t) => ({
                organizationId,
                slug: t.slug,
                label: t.label,
                message: t.message,
                enabled: true,
                sortOrder: t.sortOrder,
            })),
        });
    }
    async resolveSecrets(organizationId) {
        const row = await this.prisma.smsIntegration.findUnique({
            where: { organizationId },
        });
        if (!row?.enabled) {
            throw new common_1.BadRequestException('SMS is not enabled. Open Settings → Integrations → SMS, enable, and Save.');
        }
        if (!row.credentialsEnc) {
            throw new common_1.BadRequestException('SMS credentials missing. Configure API URL and parameters.');
        }
        try {
            const secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            if (!secrets.apiUrl || !secrets.paramsTemplate) {
                throw new Error('incomplete');
            }
            return secrets;
        }
        catch {
            throw new common_1.BadRequestException('SMS credentials corrupt. Re-save in Settings → SMS.');
        }
    }
    async dispatch(organizationId, input) {
        const secrets = await this.resolveSecrets(organizationId);
        const localMobile = normalizeBdLocalMobile(input.phone);
        if (!localMobile) {
            throw new common_1.BadRequestException('Invalid mobile number');
        }
        if (!input.message.trim()) {
            throw new common_1.BadRequestException('Message required');
        }
        let headers = {};
        if (secrets.headersJson?.trim()) {
            try {
                headers = JSON.parse(secrets.headersJson);
            }
            catch {
                throw new common_1.BadRequestException('headersJson must be valid JSON object');
            }
        }
        const customContentType = Object.entries(headers).find(([key]) => key.toLowerCase() === 'content-type')?.[1];
        // Query strings and form bodies must be URL-encoded, or "&" / "+" in the text breaks the request.
        const urlEncoded = secrets.httpMethod === 'GET' ||
            !customContentType ||
            /x-www-form-urlencoded/i.test(customContentType);
        const encode = (value) => urlEncoded
            ? encodeURIComponent(value)
            : JSON.stringify(value).slice(1, -1);
        const uniqueId = (0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 20);
        const filled = secrets.paramsTemplate
            .replaceAll('{mobile_number}', encode(localMobile))
            .replaceAll('{sms_text}', encode(input.message.trim()))
            .replaceAll('{unique_id}', encode(uniqueId));
        let responseText = '';
        let ok = false;
        let error = null;
        try {
            let httpStatus = 0;
            if (secrets.httpMethod === 'POST') {
                const res = await fetch(secrets.apiUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                        ...headers,
                    },
                    body: filled,
                    signal: AbortSignal.timeout(SMS_REQUEST_TIMEOUT_MS),
                });
                httpStatus = res.status;
                responseText = await res.text();
                ok = res.ok;
            }
            else {
                const joiner = secrets.apiUrl.includes('?') ? '&' : '?';
                const url = `${secrets.apiUrl}${joiner}${filled}`;
                const res = await fetch(url, {
                    method: 'GET',
                    headers,
                    signal: AbortSignal.timeout(SMS_REQUEST_TIMEOUT_MS),
                });
                httpStatus = res.status;
                responseText = await res.text();
                ok = res.ok;
            }
            const providerError = parseSmsProviderError(responseText);
            if (providerError) {
                ok = false;
                error = providerError;
            }
            else if (!ok) {
                error = `HTTP ${httpStatus}: ${responseText.slice(0, 300)}`;
            }
        }
        catch (e) {
            ok = false;
            error = formatSmsNetworkError(e, secrets.apiUrl);
        }
        const log = await this.prisma.smsLog.create({
            data: {
                organizationId,
                orderId: input.orderId,
                toPhone: `88${localMobile}`,
                message: input.message.trim(),
                status: ok ? 'sent' : 'failed',
                providerRef: uniqueId,
                error,
            },
        });
        await this.prisma.smsIntegration.update({
            where: { organizationId },
            data: {
                lastSentAt: ok ? new Date() : undefined,
                lastError: ok ? null : error,
            },
        });
        if (input.orderId) {
            await this.prisma.orderActivity.create({
                data: {
                    organizationId,
                    orderId: input.orderId,
                    type: 'sms',
                    label: ok ? 'SMS sent' : 'SMS failed',
                    description: input.message.trim().slice(0, 500),
                    actorUserId: input.actor?.userId ?? null,
                    actorName: input.actor?.name ?? null,
                },
            });
            if (ok && input.actor?.userId) {
                const now = new Date();
                await this.prisma.order.updateMany({
                    where: { id: input.orderId, organizationId },
                    data: { memberEditedAt: now, memberOpenedAt: now },
                });
            }
        }
        if (!ok) {
            throw new common_1.BadGatewayException(error || 'SMS provider rejected the request');
        }
        return {
            ok: true,
            toPhone: `88${localMobile}`,
            logId: log.id,
            message: 'SMS sent',
        };
    }
};
exports.SmsService = SmsService;
exports.SmsService = SmsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SmsService);
function toTemplateDto(row) {
    return {
        id: row.id,
        slug: row.slug,
        label: row.label,
        message: row.message,
        enabled: row.enabled,
        sortOrder: row.sortOrder,
        updatedAt: row.updatedAt.toISOString(),
    };
}
/** BD local 11-digit mobile with leading 0 — e.g. 01722092671 (gateways prefix "88"). */
function normalizeBdLocalMobile(raw) {
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('880'))
        digits = digits.slice(3);
    else if (digits.startsWith('88'))
        digits = digits.slice(2);
    if (!digits.startsWith('0'))
        digits = `0${digits}`;
    return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}
function renderMessageTemplate(template, vars) {
    let out = template;
    for (const [key, value] of Object.entries(vars)) {
        out = out.replaceAll(`{${key}}`, value);
        out = out.replaceAll(`[${key}]`, value);
    }
    return out;
}
function maskUrl(url) {
    try {
        const u = new URL(url);
        return `${u.origin}${u.pathname}`;
    }
    catch {
        return url.slice(0, 48) + (url.length > 48 ? '…' : '');
    }
}
function maskParamsTemplate(params) {
    return params
        .replace(/(api_token=)[^&]*/gi, '$1***')
        .replace(/(api_key=)[^&]*/gi, '$1***')
        .replace(/(password=)[^&]*/gi, '$1***')
        .replace(/(secret=)[^&]*/gi, '$1***');
}
function formatSmsNetworkError(error, apiUrl) {
    const host = (() => {
        try {
            return new URL(apiUrl).host;
        }
        catch {
            return apiUrl;
        }
    })();
    const cause = error && typeof error === 'object' && 'cause' in error
        ? error.cause
        : undefined;
    const causeMsg = cause instanceof Error
        ? cause.message
        : cause && typeof cause === 'object' && 'code' in cause
            ? String(cause.code)
            : null;
    const code = cause && typeof cause === 'object' && 'code' in cause
        ? String(cause.code ?? '')
        : '';
    if (code === 'UND_ERR_CONNECT_TIMEOUT' ||
        /Connect Timeout/i.test(causeMsg ?? '')) {
        return (`Cannot reach SMS provider ${host} (connect timeout). ` +
            `Your server IP may be blocked or not whitelisted at the gateway — ask Gennet to allow your public IP, then retry.`);
    }
    if (code === 'ENOTFOUND' || /getaddrinfo/i.test(causeMsg ?? '')) {
        return `DNS lookup failed for ${host}. Check API URL.`;
    }
    if (code === 'ECONNREFUSED') {
        return `Connection refused by ${host}. Check API URL / firewall.`;
    }
    if (code === 'CERT_HAS_EXPIRED' || /certificate/i.test(causeMsg ?? '')) {
        return `TLS certificate error talking to ${host}.`;
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
        return `SMS provider ${host} did not respond within ${SMS_REQUEST_TIMEOUT_MS / 1000}s. Retry, or check the gateway status.`;
    }
    const top = error instanceof Error ? error.message : 'SMS provider request failed';
    return causeMsg && causeMsg !== top ? `${top}: ${causeMsg}` : top;
}
/** Gennet / common gateways often return HTTP 200 with status ERROR in JSON body. */
function parseSmsProviderError(responseText) {
    const trimmed = responseText.trim();
    if (!trimmed)
        return 'Empty response from SMS provider';
    try {
        const json = JSON.parse(trimmed);
        const status = String(json['status'] ?? json['Status'] ?? '').toUpperCase();
        const statusCode = Number(json['status_code'] ?? json['statusCode'] ?? NaN);
        const errMsg = String(json['error_message'] ?? json['error'] ?? json['message'] ?? '').trim();
        if (status &&
            !['SUCCESS', 'OK', 'SENT', 'ACCEPT', 'ACCEPTED'].includes(status)) {
            return errMsg || `Provider status: ${status}`;
        }
        if (Number.isFinite(statusCode) && statusCode >= 400) {
            return errMsg || `Provider status_code: ${statusCode}`;
        }
        if (json['success'] === false) {
            return errMsg || 'Provider reported failure';
        }
        return null;
    }
    catch {
        // Non-JSON success bodies (plain "OK", etc.)
        const upper = trimmed.toUpperCase();
        if (upper.includes('ERROR') ||
            upper.includes('FAILED') ||
            upper.includes('INVALID')) {
            return trimmed.slice(0, 300);
        }
        return null;
    }
}
