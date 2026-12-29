"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PathaoCourierService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const courier_integrations_service_1 = require("./courier-integrations.service");
let PathaoCourierService = class PathaoCourierService {
    constructor(integrations) {
        this.integrations = integrations;
        /** Token cache keyed by organizationId + clientId */
        this.tokenCache = new Map();
    }
    async credentials(organizationId) {
        return this.integrations.resolvePathaoCredentials(organizationId);
    }
    async auth(organizationId) {
        return this.integrations.resolvePathaoAuth(organizationId);
    }
    cacheKey(organizationId, clientId) {
        return `${organizationId}:${clientId}`;
    }
    async getAccessToken(organizationId) {
        const cfg = await this.auth(organizationId);
        const key = this.cacheKey(organizationId, cfg.clientId);
        const now = Date.now();
        const cached = this.tokenCache.get(key);
        if (cached && cached.expiresAt > now + 30_000) {
            return { token: cached.accessToken, cfg };
        }
        const res = await fetch(`${cfg.baseUrl}/aladdin/api/v1/issue-token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            body: JSON.stringify({
                client_id: cfg.clientId,
                client_secret: cfg.clientSecret,
                username: cfg.username,
                password: cfg.password,
                grant_type: cfg.grantType,
            }),
        });
        const json = (await res.json().catch(() => ({})));
        if (!res.ok || !json.access_token) {
            throw new common_1.BadGatewayException(json.message || json.error || `Pathao token failed (${res.status})`);
        }
        const expiresInSec = Number(json.expires_in ?? 3600);
        this.tokenCache.set(key, {
            accessToken: json.access_token,
            expiresAt: now + expiresInSec * 1000,
        });
        return { token: json.access_token, cfg };
    }
    async pathaoGet(organizationId, path) {
        const { token, cfg } = await this.getAccessToken(organizationId);
        const res = await fetch(`${cfg.baseUrl}${path}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
        });
        const json = (await res.json().catch(() => ({})));
        if (!res.ok) {
            throw new common_1.BadGatewayException(formatPathaoError(json, `Pathao GET failed (${res.status}) for ${path}`));
        }
        return json.data ?? json;
    }
    async pathaoPost(organizationId, path, 
    /** Pathao cancel expects an empty JSON array (`[]`), matching their merchant SDKs. */
    body = {}) {
        const { token, cfg } = await this.getAccessToken(organizationId);
        const res = await fetch(`${cfg.baseUrl}${path}`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
        });
        const json = (await res.json().catch(() => ({})));
        const softType = typeof json.type === 'string' ? json.type.toLowerCase() : '';
        const softCode = Number(json.code);
        const message = typeof json.message === 'string' ? json.message : '';
        // Pathao cancel often returns HTTP 200 with `{ error: true, message: "Unauthorized!" }`.
        const softFail = softType === 'error' ||
            json.error === true ||
            /unauthorized/i.test(message) ||
            (Number.isFinite(softCode) && softCode >= 400);
        if (!res.ok || softFail) {
            throw new common_1.BadGatewayException(formatPathaoError(json, `Pathao request failed (${res.ok ? softCode || softType || message || 'error' : res.status})`));
        }
        return json.data ?? json;
    }
    async resolveStoreId(organizationId) {
        const cfg = await this.credentials(organizationId);
        if (!cfg.storeId) {
            throw new common_1.ServiceUnavailableException('Pathao store ID missing. Configure in Settings → Integrations → Pathao.');
        }
        return cfg.storeId;
    }
    async testConnection(organizationId) {
        const stores = await this.listStores(organizationId);
        await this.integrations.markSyncResult(organizationId, { ok: true });
        return { ok: true, storeCount: stores.length };
    }
    async listStores(organizationId) {
        const list = this.unwrapList(await this.pathaoGet(organizationId, '/aladdin/api/v1/stores'));
        return list
            .map((s) => ({
            id: Number(s['store_id'] ?? s['id'] ?? 0),
            name: String(s['store_name'] ?? s['name'] ?? ''),
        }))
            .filter((s) => s.id > 0);
    }
    async createOrder(organizationId, input) {
        const payload = {
            store_id: input.storeId,
            merchant_order_id: input.merchantOrderId,
            recipient_name: input.recipientName,
            recipient_phone: input.recipientPhone,
            recipient_secondary_phone: input.recipientSecondaryPhone || undefined,
            recipient_address: input.recipientAddress,
            delivery_type: input.deliveryType ?? 48,
            item_type: input.itemType ?? 2,
            special_instruction: input.specialInstruction || undefined,
            item_quantity: input.itemQuantity,
            item_weight: input.itemWeight ?? 0.5,
            item_description: input.itemDescription || undefined,
            amount_to_collect: Math.max(0, Math.round(input.amountToCollect)),
        };
        // City/zone/area optional — Pathao can auto-detect from address.
        if (input.recipientCity && input.recipientCity > 0) {
            payload.recipient_city = input.recipientCity;
        }
        if (input.recipientZone && input.recipientZone > 0) {
            payload.recipient_zone = input.recipientZone;
        }
        if (input.recipientArea && input.recipientArea > 0) {
            payload.recipient_area = input.recipientArea;
        }
        const data = (await this.pathaoPost(organizationId, '/aladdin/api/v1/orders', payload));
        const consignmentId = String(data['consignment_id'] ?? data['consignmentId'] ?? '');
        if (!consignmentId) {
            throw new common_1.BadGatewayException('Pathao booking succeeded but consignment_id was missing');
        }
        return {
            consignmentId,
            merchantOrderId: data['merchant_order_id']
                ? String(data['merchant_order_id'])
                : undefined,
            orderStatus: data['order_status']
                ? String(data['order_status'])
                : data['status']
                    ? String(data['status'])
                    : undefined,
            deliveryFee: data['delivery_fee'] !== undefined
                ? Number(data['delivery_fee'])
                : undefined,
        };
    }
    async cancelOrder(organizationId, consignmentId, _reason = 'Cancelled from CRM') {
        const id = consignmentId.trim();
        if (!id) {
            throw new common_1.BadGatewayException('Pathao consignment id is required to cancel');
        }
        // Pathao merchant SDKs POST an empty JSON array. Some accounts still get
        // HTTP 200 + `{ error: true, message: "Unauthorized!" }` — treat as failure.
        try {
            await this.pathaoPost(organizationId, `/aladdin/api/v1/orders/${encodeURIComponent(id)}/cancel`, []);
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (/unauthorized/i.test(msg)) {
                throw new common_1.BadGatewayException(`Pathao API rejected cancel for ${id} (Unauthorized). These API credentials can book/track but Pathao is blocking cancel. Cancel the parcel in the Pathao merchant panel, then use Cancel courier / Unlink here. Ask Pathao support to enable order-cancel on your developer app if you need CRM cancel.`);
            }
            throw e;
        }
        return { ok: true };
    }
    async getOrderInfo(organizationId, consignmentId) {
        const data = (await this.pathaoGet(organizationId, `/aladdin/api/v1/orders/${encodeURIComponent(consignmentId)}/info`));
        const orderStatus = String(data['order_status'] ?? data['order_status_slug'] ?? data['status'] ?? '');
        if (!orderStatus) {
            throw new common_1.BadGatewayException('Pathao order info missing order_status');
        }
        return {
            consignmentId: String(data['consignment_id'] ?? consignmentId),
            merchantOrderId: data['merchant_order_id']
                ? String(data['merchant_order_id'])
                : undefined,
            orderStatus,
            orderStatusSlug: data['order_status_slug']
                ? String(data['order_status_slug'])
                : undefined,
            updatedAt: data['updated_at'] ? String(data['updated_at']) : undefined,
            invoiceId: pathaoInvoiceId(data['invoice_id']),
        };
    }
    unwrapList(payload) {
        if (Array.isArray(payload))
            return payload;
        if (payload && typeof payload === 'object') {
            const obj = payload;
            if (Array.isArray(obj.data))
                return obj.data;
        }
        return [];
    }
    async listCities(organizationId) {
        const list = this.unwrapList(await this.pathaoGet(organizationId, '/aladdin/api/v1/city-list'));
        return list
            .map((c) => ({
            id: String(c['city_id'] ?? ''),
            name: String(c['city_name'] ?? ''),
        }))
            .filter((c) => c.id && c.name);
    }
    async listZones(organizationId, cityId) {
        if (!cityId)
            return [];
        const list = this.unwrapList(await this.pathaoGet(organizationId, `/aladdin/api/v1/cities/${encodeURIComponent(cityId)}/zone-list`));
        return list
            .map((z) => ({
            id: String(z['zone_id'] ?? ''),
            name: String(z['zone_name'] ?? ''),
        }))
            .filter((z) => z.id && z.name);
    }
    async listAreas(organizationId, zoneId) {
        if (!zoneId)
            return [];
        const list = this.unwrapList(await this.pathaoGet(organizationId, `/aladdin/api/v1/zones/${encodeURIComponent(zoneId)}/area-list`));
        return list
            .map((a) => ({
            id: String(a['area_id'] ?? ''),
            name: String(a['area_name'] ?? ''),
        }))
            .filter((a) => a.id && a.name);
    }
    /**
     * Phone → network delivery success (merchant Pathao history, not shop CRM orders).
     * Uses Aladdin bearer token against merchant.pathao.com/api/v1/user/success.
     */
    async getUserSuccessRate(organizationId, phone) {
        const digits = phone.replace(/\D/g, '');
        const local = digits.length === 13 && digits.startsWith('880')
            ? `0${digits.slice(3)}`
            : digits.length === 11
                ? digits
                : phone;
        const { token } = await this.getAccessToken(organizationId);
        const res = await fetch('https://merchant.pathao.com/api/v1/user/success', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ phone: local }),
        });
        const json = (await res.json().catch(() => ({})));
        if (!res.ok) {
            throw new common_1.BadGatewayException(formatPathaoError(json, `Pathao user success failed (${res.status})`));
        }
        const customer = json.data?.customer ?? {};
        const showCount = customer.show_count !== false;
        const total = Number(customer.total_delivery ?? 0);
        const success = Number(customer.successful_delivery ?? 0);
        const rating = typeof customer.customer_rating === 'string' ? customer.customer_rating : undefined;
        const countsAvailable = showCount &&
            (Number.isFinite(total) || Number.isFinite(success)) &&
            (total > 0 || success > 0 || customer.total_delivery !== undefined);
        return {
            total: Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0,
            success: Number.isFinite(success) ? Math.max(0, Math.floor(success)) : 0,
            failed: Math.max(0, (Number.isFinite(total) ? Math.floor(total) : 0) -
                (Number.isFinite(success) ? Math.floor(success) : 0)),
            countsAvailable: Boolean(countsAvailable),
            rating,
            raw: json.data,
        };
    }
};
exports.PathaoCourierService = PathaoCourierService;
exports.PathaoCourierService = PathaoCourierService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [courier_integrations_service_1.CourierIntegrationsService])
], PathaoCourierService);
function pathaoInvoiceId(raw) {
    if (raw == null)
        return undefined;
    const value = String(raw).trim();
    if (!value || value.toLowerCase() === 'null')
        return undefined;
    return value;
}
function formatPathaoError(json, fallback) {
    const parts = [];
    if (typeof json.message === 'string' && json.message.trim()) {
        parts.push(json.message.trim());
    }
    if (json.errors) {
        parts.push(typeof json.errors === 'string' ? json.errors : JSON.stringify(json.errors));
    }
    return parts.length > 0 ? parts.join(' — ') : fallback;
}
