"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebsiteOrdersIngestService = void 0;
exports.shopperTimestamp = shopperTimestamp;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const order_realtime_service_1 = require("./order-realtime.service");
const orders_service_1 = require("./orders.service");
const org_order_statuses_service_1 = require("./org-order-statuses.service");
const security_blocks_service_1 = require("./security-blocks.service");
const website_ingest_security_util_1 = require("./website-ingest-security.util");
const website_order_ingest_match_util_1 = require("./website-order-ingest-match.util");
const website_order_mapper_1 = require("./website-order-mapper");
const website_ingest_log_service_1 = require("./website-ingest-log.service");
const website_integrations_service_1 = require("./website-integrations.service");
const incomplete_settings_1 = require("./incomplete-settings");
function textField(value) {
    if (typeof value === 'number')
        return String(value);
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
/** Who/what a canonical body is about, read defensively (body may be invalid). */
function canonicalLogIdentity(raw) {
    const body = (raw && typeof raw === 'object' ? raw : {});
    return {
        externalOrderId: textField(body['externalOrderId']),
        externalStatus: textField(body['externalStatus']) ?? textField(body['status']),
        customerName: textField(body['customerName']),
        customerPhone: textField(body['customerPhone']),
    };
}
/** Same for a raw WooCommerce order that failed mapping. */
function wooLogIdentity(raw) {
    const root = (raw && typeof raw === 'object' ? raw : {});
    const order = (root['id'] != null
        ? root
        : (root['data'] ?? root['order'] ?? root));
    const billing = (order['billing'] ?? {});
    const name = [textField(billing['first_name']), textField(billing['last_name'])]
        .filter(Boolean)
        .join(' ');
    return {
        externalOrderId: textField(order['id']),
        externalStatus: textField(order['status']),
        customerName: name || undefined,
        customerPhone: textField(billing['phone']),
    };
}
/**
 * Phone + cart matching of a new Woo order id onto an earlier CRM order.
 * Off: every new Woo order id becomes its own order (same id still updates in place).
 */
const SAME_JOURNEY_LINK_ENABLED = false;
const EXISTING_ORDER_SELECT = {
    id: true,
    orderNumber: true,
    status: true,
    notes: true,
    externalStatus: true,
    incompleteReason: true,
    incompleteAt: true,
    courierConsignmentId: true,
    customerName: true,
    customerPhone: true,
    customerEmail: true,
    altMobile: true,
    shippingAddress: true,
    shippingArea: true,
    district: true,
    paymentMethod: true,
    paidAmount: true,
    deliveryCharge: true,
    discount: true,
    amount: true,
    utmSource: true,
    utmMedium: true,
    utmCampaign: true,
    utmContent: true,
    utmId: true,
    landingUrl: true,
    referrerUrl: true,
    lineItems: {
        select: { sku: true, productName: true, quantity: true, unitPrice: true, discount: true },
    },
};
const ATTRIBUTION_FIELDS = [
    'utmSource',
    'utmMedium',
    'utmCampaign',
    'utmContent',
    'utmId',
    'landingUrl',
    'referrerUrl',
];
function payloadAttribution(payload) {
    const out = {};
    for (const key of ATTRIBUTION_FIELDS) {
        const raw = payload[key]?.trim();
        const value = key === 'landingUrl'
            ? (0, website_order_mapper_1.safeHttpUrl)(raw, 2000)
            : key === 'referrerUrl'
                ? (0, website_order_mapper_1.safeHttpUrl)(raw, 500)
                : raw?.slice(0, 200);
        if (value)
            out[key] = value;
    }
    return out;
}
function exceptionMessage(error) {
    if (error instanceof common_1.BadRequestException) {
        const res = error.getResponse();
        if (typeof res === 'string')
            return res;
        if (res && typeof res === 'object' && 'message' in res) {
            const m = res.message;
            return Array.isArray(m) ? m.join(', ') : String(m);
        }
    }
    return error instanceof Error ? error.message : 'Ingest failed';
}
function isUniqueExternalOrderConflict(error) {
    return (error instanceof client_1.Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002');
}
const SHOPPER_TIME_FUTURE_TOLERANCE_MS = 5 * 60_000;
const SHOPPER_TIME_EARLIEST_MS = Date.UTC(2015, 0, 1);
/**
 * Shop-reported time (ISO). Rejected when unparseable, absurdly old, or ahead of
 * our clock beyond skew tolerance — callers then fall back to "now".
 */
function shopperTimestamp(raw, now = new Date()) {
    const text = raw?.trim();
    if (!text)
        return undefined;
    const at = new Date(text);
    const ms = at.getTime();
    if (Number.isNaN(ms) || ms < SHOPPER_TIME_EARLIEST_MS)
        return undefined;
    if (ms > now.getTime() + SHOPPER_TIME_FUTURE_TOLERANCE_MS)
        return undefined;
    return ms > now.getTime() ? now : at;
}
function appendNote(existing, line) {
    const base = (existing ?? '').trim();
    return base ? `${base}\n${line}` : line;
}
function sameText(a, b) {
    return (a ?? '').trim() === (b ?? '').trim();
}
function sameMoney(a, b) {
    return Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
}
function linesFingerprint(lines) {
    return lines
        .map((l) => [
        (l.sku ?? '').trim().toUpperCase() || l.productName.trim().toLowerCase(),
        Math.max(1, Math.floor(l.quantity)),
        (Number(l.unitPrice) || 0).toFixed(2),
        (Number(l.discount) || 0).toFixed(2),
    ].join('|'))
        .sort()
        .join(';');
}
let WebsiteOrdersIngestService = class WebsiteOrdersIngestService {
    constructor(prisma, orders, websites, securityBlocks, orgOrderStatuses, orderRealtime, ingestLog) {
        this.prisma = prisma;
        this.orders = orders;
        this.websites = websites;
        this.securityBlocks = securityBlocks;
        this.orgOrderStatuses = orgOrderStatuses;
        this.orderRealtime = orderRealtime;
        this.ingestLog = ingestLog;
    }
    async getIngestConfig(organizationId) {
        return this.websites.getIngestConfig(organizationId);
    }
    /** WooCommerce order JSON (webhook body or REST row) → canonical ingest, logged. */
    async ingestWooCommerce(store, body, opts) {
        let canonical;
        try {
            canonical = (0, website_order_mapper_1.mapWooCommercePayload)(body);
        }
        catch (error) {
            await this.ingestLog.record({
                ...wooLogIdentity(body),
                organizationId: store.organizationId,
                websiteStoreId: store.id,
                channel: opts.channel,
                result: 'rejected',
                message: exceptionMessage(error),
            });
            await this.websites.markIngestError(store.id, exceptionMessage(error));
            throw error;
        }
        return this.ingestCanonical(store, canonical, opts);
    }
    /**
     * Canonical ingest path — used by custom sites, the WooCommerce webhook and
     * "Sync from Woo". Real submits become `pending`; everything else (checkout
     * in progress, abandoned, repeat/IP blocked, cancelled, CRM-blocked shopper)
     * is parked in Incomplete and kept live as the shop updates it.
     * Every outcome is written to the store's ingest log (sync no-ops excepted).
     */
    async ingestCanonical(store, raw, opts) {
        const identity = canonicalLogIdentity(raw);
        const base = {
            ...identity,
            organizationId: store.organizationId,
            websiteStoreId: store.id,
            channel: opts.channel,
        };
        let result;
        try {
            result = await this.ingestCanonicalInner(store, raw, opts);
        }
        catch (error) {
            await this.ingestLog.record({ ...base, result: 'rejected', message: exceptionMessage(error) });
            throw error;
        }
        const noOpSync = result.action === 'duplicate' && opts.channel !== 'webhook';
        if (!noOpSync) {
            await this.ingestLog.record({
                ...base,
                result: result.action ?? (result.duplicate ? 'duplicate' : 'created'),
                orderId: result.orderId,
                message: result.message,
            });
        }
        return result;
    }
    async ingestCanonicalInner(store, raw, opts) {
        let payload;
        try {
            payload = website_order_mapper_1.websiteIngestPayloadSchema.parse(raw);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Invalid website order payload';
            await this.websites.markIngestError(store.id, message);
            throw new common_1.BadRequestException(message);
        }
        const externalOrderId = payload.externalOrderId.trim();
        const clientIp = (0, website_ingest_security_util_1.resolveIngestShopperIp)({
            payloadIp: payload.clientIp,
            requestIp: opts.clientIp,
            sanitize: (rawIp) => this.securityBlocks.sanitizeClientIp(rawIp),
        });
        const intake = await this.resolveIntake(store, payload, clientIp);
        const { lineItems, unmatchedSkus } = await this.resolveLines(store.organizationId, payload.lineItems);
        const deleted = await this.findDeletedByExternalId(store, externalOrderId);
        if (deleted) {
            if (intake.status === types_1.INCOMPLETE_ORDER_STATUS ||
                deleted.status !== types_1.INCOMPLETE_ORDER_STATUS) {
                await this.websites.markIngestSuccess(store.id);
                return {
                    ok: true,
                    duplicate: true,
                    action: 'duplicate',
                    orderId: deleted.id,
                    orderNumber: deleted.orderNumber,
                    unmatchedSkus: [],
                    message: `Order ${deleted.orderNumber} is in the recycle bin — website update ignored`,
                };
            }
            // Customer really submitted after the team deleted the Incomplete lead: never lose it.
            await this.orders.restoreDeleted(store.organizationId, deleted.id, {
                name: `Website · ${store.name}`,
            });
        }
        const existing = await this.findByExternalId(store, externalOrderId);
        if (existing) {
            const synced = await this.syncExistingExternalOrder({
                store,
                existing,
                payload,
                intake,
                lineItems,
            });
            await this.websites.markIngestSuccess(store.id);
            return synced;
        }
        if (SAME_JOURNEY_LINK_ENABLED && intake.status !== types_1.INCOMPLETE_ORDER_STATUS) {
            const linked = await this.tryLinkSameJourney({
                store,
                payload,
                intake,
                externalOrderId,
                unmatchedSkus,
            });
            if (linked) {
                await this.websites.markIngestSuccess(store.id);
                return linked;
            }
        }
        const source = store.platform === 'woocommerce' ? 'ecommerce' : 'website';
        // Only keep a real shopper/site note — do not dump system ingest boilerplate
        // into Order.notes (that was showing up as "Note updated" in Activity).
        const noteParts = [payload.notes?.trim()].filter(Boolean);
        const placedAt = intake.status === types_1.INCOMPLETE_ORDER_STATUS
            ? shopperTimestamp(payload.orderDate)
            : (shopperTimestamp(payload.submittedAt) ?? shopperTimestamp(payload.orderDate));
        try {
            const order = await this.orders.create(store.organizationId, {
                customerName: payload.customerName,
                customerPhone: payload.customerPhone,
                customerEmail: payload.customerEmail || undefined,
                altMobile: payload.altMobile,
                shippingAddress: payload.shippingAddress,
                shippingArea: payload.shippingArea || payload.district || 'Unknown',
                district: payload.district,
                source: source,
                status: intake.status,
                incompleteReason: intake.incompleteReason,
                externalStatus: intake.externalStatus,
                paymentMethod: payload.paymentMethod,
                paidAmount: payload.paidAmount,
                deliveryCharge: payload.deliveryCharge ?? 0,
                discount: payload.discount ?? 0,
                notes: noteParts.join('\n'),
                orderDate: placedAt?.toISOString(),
                createdAt: placedAt,
                referenceNo: externalOrderId,
                websiteStoreId: store.id,
                externalOrderId,
                clientIp,
                ...payloadAttribution(payload),
                lineItems,
            }, { name: `Website · ${store.name}` }, { allowBlockedAsIncomplete: true });
            await this.websites.markIngestSuccess(store.id);
            return {
                ok: true,
                duplicate: false,
                action: 'created',
                orderId: order.id,
                orderNumber: order.orderNumber,
                unmatchedSkus,
                message: unmatchedSkus.length
                    ? `Created ${order.orderNumber} with unmatched SKU warning`
                    : `Created ${order.orderNumber}`,
            };
        }
        catch (error) {
            if (isUniqueExternalOrderConflict(error)) {
                const raced = await this.findByExternalId(store, externalOrderId);
                if (raced) {
                    const synced = await this.syncExistingExternalOrder({
                        store,
                        existing: raced,
                        payload,
                        intake,
                        lineItems,
                    });
                    await this.websites.markIngestSuccess(store.id);
                    return synced;
                }
            }
            const message = exceptionMessage(error);
            await this.websites.markIngestError(store.id, message);
            throw error instanceof common_1.HttpException
                ? error
                : new common_1.BadRequestException(message);
        }
    }
    findDeletedByExternalId(store, externalOrderId) {
        return this.prisma.order.findFirst({
            where: {
                organizationId: store.organizationId,
                websiteStoreId: store.id,
                externalOrderId,
                deletedAt: { not: null },
            },
            select: { id: true, orderNumber: true, status: true },
        });
    }
    findByExternalId(store, externalOrderId) {
        return this.prisma.order.findFirst({
            where: {
                organizationId: store.organizationId,
                websiteStoreId: store.id,
                externalOrderId,
                deletedAt: null,
            },
            select: EXISTING_ORDER_SELECT,
        });
    }
    /**
     * CRM status + incomplete reason for this webhook.
     * Website `cancelled` never cancels anything in CRM — it is an Incomplete lead.
     * A CRM-blocked phone / IP never becomes a real order.
     */
    async resolveIntake(store, payload, clientIp) {
        const requested = (payload.status ?? '').trim().toLowerCase();
        const settings = await (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, store.organizationId);
        const wooSlug = (0, incomplete_settings_1.normalizeWooSlug)(payload.externalStatus || requested);
        const mapped = settings.websiteStatuses.find((row) => row.wooSlug === wooSlug);
        if (mapped) {
            return {
                status: types_1.INCOMPLETE_ORDER_STATUS,
                incompleteReason: (0, incomplete_settings_1.pluginReasonSlug)(mapped.wooSlug),
                externalStatus: wooSlug,
            };
        }
        const externalStatus = payload.externalStatus?.trim() ||
            (store.platform !== 'woocommerce' && requested ? requested : undefined);
        let intake;
        if (requested === 'cancelled' || requested === 'canceled') {
            intake = { status: types_1.INCOMPLETE_ORDER_STATUS, incompleteReason: 'cancelled' };
        }
        else if (requested === types_1.INCOMPLETE_ORDER_STATUS) {
            intake = {
                status: types_1.INCOMPLETE_ORDER_STATUS,
                incompleteReason: (0, orders_service_1.normalizeIncompleteReason)(payload.incompleteReason, 'other'),
            };
        }
        else {
            intake = { status: await this.resolveCreateStatus(store.organizationId, requested) };
        }
        if (externalStatus)
            intake.externalStatus = externalStatus.slice(0, 64);
        const hit = await this.securityBlocks.isBlocked(store.organizationId, {
            phone: payload.customerPhone,
            altMobile: payload.altMobile,
            ip: clientIp,
        });
        if (hit.blocked) {
            const label = hit.type === 'ip' ? 'IP address' : 'mobile number';
            intake.blockedNote = `Blocked in CRM: ${label} ${hit.value ?? ''} (${hit.reason ?? 'security'})`.trim();
            if (intake.status !== types_1.INCOMPLETE_ORDER_STATUS) {
                intake.status = types_1.INCOMPLETE_ORDER_STATUS;
                intake.incompleteReason = 'blocked';
            }
        }
        return intake;
    }
    async resolveCreateStatus(organizationId, requested) {
        const status = (requested ?? 'pending').trim() || 'pending';
        if (await this.orgOrderStatuses.isValidStatus(organizationId, status)) {
            return status;
        }
        if (await this.orgOrderStatuses.isValidStatus(organizationId, 'pending')) {
            return 'pending';
        }
        return status;
    }
    /** Changed customer / address / money / product fields vs the stored order. */
    diffIncompleteFields(existing, payload, lineItems) {
        const patch = {};
        if (!sameText(existing.customerName, payload.customerName)) {
            patch.customerName = payload.customerName;
        }
        if (!sameText(existing.customerPhone, payload.customerPhone)) {
            patch.customerPhone = payload.customerPhone;
        }
        if (!sameText(existing.customerEmail, payload.customerEmail || '')) {
            patch.customerEmail = payload.customerEmail || '';
        }
        if (!sameText(existing.altMobile, payload.altMobile)) {
            patch.altMobile = payload.altMobile ?? '';
        }
        if (!sameText(existing.shippingAddress, payload.shippingAddress)) {
            patch.shippingAddress = payload.shippingAddress;
        }
        const nextArea = payload.district?.trim() || payload.shippingArea?.trim() || '';
        if (nextArea && !sameText(existing.shippingArea, nextArea)) {
            patch.shippingArea = payload.shippingArea || nextArea;
            patch.district = payload.district || nextArea;
        }
        if (payload.paymentMethod && !sameText(existing.paymentMethod, payload.paymentMethod)) {
            patch.paymentMethod = payload.paymentMethod;
        }
        if (payload.paidAmount != null && !sameMoney(existing.paidAmount, payload.paidAmount)) {
            patch.paidAmount = payload.paidAmount;
        }
        if (!sameMoney(existing.deliveryCharge, payload.deliveryCharge ?? 0)) {
            patch.deliveryCharge = payload.deliveryCharge ?? 0;
        }
        if (!sameMoney(existing.discount, payload.discount ?? 0)) {
            patch.discount = payload.discount ?? 0;
        }
        if (linesFingerprint(existing.lineItems) !== linesFingerprint(lineItems)) {
            patch.lineItems = lineItems;
        }
        return patch;
    }
    /**
     * Team already took the Incomplete lead (confirm / cancel / hold / …).
     * Shopper later submitted the same Woo order (Woo status actually changed) →
     * park it back in Incomplete as `customer_again_submitted`.
     *
     * Do NOT reopen website-owned `pending` on every auto-sync of a stable
     * processing order — that flip-flopped Pending ↔ Incomplete and restamped
     * createdAt onto "today". Fulfilled / courier-booked rows stay with the team.
     */
    shouldReopenAsCustomerAgainSubmitted(existing, intake, externalChanged) {
        if (!externalChanged)
            return false;
        if (existing.status === types_1.INCOMPLETE_ORDER_STATUS)
            return false;
        if (intake.status === types_1.INCOMPLETE_ORDER_STATUS)
            return false;
        if (!existing.incompleteAt)
            return false;
        if (existing.courierConsignmentId?.trim())
            return false;
        const status = existing.status.trim().toLowerCase();
        // Website ingest converts Incomplete → pending; that is not a team takeover.
        if (status === 'pending' || status === 'pendings')
            return false;
        const locked = new Set([
            'delivered',
            'completed',
            'returned',
            'pending_return',
            'in_courier',
            'courier_hold',
        ]);
        return !locked.has(status);
    }
    /**
     * Same external order again. Incomplete leads follow the shop live (data,
     * reason, submit → Pending). If the team already moved the lead out of
     * Incomplete and the shopper submits again, reopen as Incomplete
     * (`customer_again_submitted`). Other real CRM rows only get externalStatus.
     */
    async syncExistingExternalOrder(params) {
        const { store, existing, payload, intake, lineItems } = params;
        const actor = { name: `Website · ${store.name}` };
        const organizationId = store.organizationId;
        const externalChanged = Boolean(intake.externalStatus) && !sameText(existing.externalStatus, intake.externalStatus);
        const noteLines = [];
        let changed = false;
        let publishedStatus = existing.status;
        // First-touch attribution: fill blanks only, never overwrite what CRM already has.
        const incomingAttribution = payloadAttribution(payload);
        const attributionFill = {};
        for (const key of ATTRIBUTION_FIELDS) {
            if (!existing[key]?.trim() && incomingAttribution[key]) {
                attributionFill[key] = incomingAttribution[key];
            }
        }
        if (Object.keys(attributionFill).length) {
            await this.prisma.order.update({ where: { id: existing.id }, data: attributionFill });
            changed = true;
        }
        if (existing.status === types_1.INCOMPLETE_ORDER_STATUS) {
            const patch = this.diffIncompleteFields(existing, payload, lineItems);
            if (Object.keys(patch).length > 0) {
                await this.orders.update(organizationId, existing.id, patch, actor, {
                    allowBlockedIncomplete: true,
                });
                changed = true;
                if (patch.lineItems) {
                    const fresh = await this.prisma.order.findUnique({
                        where: { id: existing.id },
                        select: { amount: true },
                    });
                    await this.prisma.order.update({
                        where: { id: existing.id },
                        data: {
                            incentiveFlags: client_1.Prisma.DbNull,
                            inboundOriginalSnapshot: {
                                amount: fresh?.amount ?? existing.amount,
                                lines: lineItems.map((l) => ({
                                    productId: l.productId ?? null,
                                    variantId: l.variantId ?? null,
                                    sku: l.sku ?? null,
                                    quantity: Math.max(1, Math.floor(l.quantity)),
                                    unitPrice: Number(l.unitPrice) || 0,
                                })),
                            },
                        },
                    });
                }
            }
            if (intake.status !== types_1.INCOMPLETE_ORDER_STATUS) {
                await this.orders.updateStatus(organizationId, existing.id, intake.status, actor, {
                    incompleteResolvedVia: 'customer',
                    resolvedAt: shopperTimestamp(payload.submittedAt),
                });
                noteLines.push(`Website submit · ext #${payload.externalOrderId} · incomplete → ${intake.status}`);
                changed = true;
                publishedStatus = intake.status;
            }
            else {
                const nextReason = intake.incompleteReason ?? existing.incompleteReason ?? 'other';
                const reasonChanged = !sameText(existing.incompleteReason, nextReason);
                if (reasonChanged || externalChanged) {
                    await this.prisma.order.update({
                        where: { id: existing.id },
                        data: {
                            incompleteReason: nextReason,
                            ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
                        },
                    });
                    changed = true;
                }
                if (externalChanged) {
                    noteLines.push(`Website status ${existing.externalStatus ?? '—'} → ${intake.externalStatus} · ext #${payload.externalOrderId}`);
                }
                if (intake.blockedNote && !(existing.notes ?? '').includes(intake.blockedNote)) {
                    noteLines.push(intake.blockedNote);
                }
                publishedStatus = types_1.INCOMPLETE_ORDER_STATUS;
            }
        }
        else if (this.shouldReopenAsCustomerAgainSubmitted(existing, intake, externalChanged)) {
            await this.orders.updateStatus(organizationId, existing.id, types_1.INCOMPLETE_ORDER_STATUS, actor, { incompleteReason: 'customer_again_submitted' });
            const patch = this.diffIncompleteFields(existing, payload, lineItems);
            if (Object.keys(patch).length > 0) {
                await this.orders.update(organizationId, existing.id, patch, actor, {
                    allowBlockedIncomplete: true,
                });
            }
            else if (externalChanged || intake.externalStatus) {
                await this.prisma.order.update({
                    where: { id: existing.id },
                    data: {
                        ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
                    },
                });
            }
            noteLines.push(`Website submit again · ext #${payload.externalOrderId} · ${existing.status} → incomplete (customer_again_submitted)`);
            changed = true;
            publishedStatus = types_1.INCOMPLETE_ORDER_STATUS;
        }
        else if (externalChanged) {
            await this.prisma.order.update({
                where: { id: existing.id },
                data: { externalStatus: intake.externalStatus },
            });
            noteLines.push(`Website status ${existing.externalStatus ?? '—'} → ${intake.externalStatus} · ext #${payload.externalOrderId} (CRM status kept: ${existing.status})`);
            changed = true;
        }
        // System sync lines stay out of Order.notes / Activity — status history
        // already covers website status moves. `noteLines` kept for future audit if needed.
        void noteLines;
        if (changed) {
            this.orderRealtime.publish(organizationId, {
                reason: 'updated',
                orderId: existing.id,
                status: publishedStatus,
            });
        }
        return {
            ok: true,
            duplicate: !changed,
            action: changed ? 'updated' : 'duplicate',
            orderId: existing.id,
            orderNumber: existing.orderNumber,
            unmatchedSkus: [],
            message: changed
                ? `Order ${existing.orderNumber} updated from website`
                : `Order ${existing.orderNumber} already up to date`,
        };
    }
    /**
     * Real submit with a new external id: same phone + store + window + same cart
     * → attach to the existing CRM order (e.g. team already confirmed the
     * Incomplete lead) instead of creating a second one.
     */
    async tryLinkSameJourney(params) {
        const { store, payload, intake, externalOrderId, unmatchedSkus } = params;
        const digits = (0, website_order_ingest_match_util_1.normalizePhoneDigits)(payload.customerPhone);
        if (digits.length < 5)
            return null;
        const config = await this.websites.getIngestConfig(store.organizationId);
        const windowMinutes = (0, types_1.websiteIngestMatchWindowMinutes)(config);
        const since = new Date(Date.now() - windowMinutes * 60_000);
        const candidates = await this.prisma.order.findMany({
            where: {
                organizationId: store.organizationId,
                websiteStoreId: store.id,
                deletedAt: null,
                createdAt: { gte: since },
                status: { in: [...website_order_ingest_match_util_1.WEBSITE_INGEST_LINKABLE_STATUSES] },
                OR: [
                    { customerPhone: { contains: digits.slice(-11) } },
                    { customerPhone: { contains: digits.slice(-10) } },
                ],
            },
            select: {
                id: true,
                orderNumber: true,
                status: true,
                externalOrderId: true,
                notes: true,
                createdAt: true,
                customerPhone: true,
                lineItems: {
                    select: { sku: true, productName: true, quantity: true },
                },
            },
            orderBy: { createdAt: 'desc' },
            take: 25,
        });
        const phoneMatched = candidates.filter((row) => (0, website_order_ingest_match_util_1.normalizePhoneDigits)(row.customerPhone) === digits);
        if (!phoneMatched.length)
            return null;
        const incomingCart = (0, website_order_ingest_match_util_1.cartFingerprintFromIngestLines)(payload.lineItems);
        const match = (0, website_order_ingest_match_util_1.pickLinkCandidate)({
            candidates: phoneMatched,
            incomingCart,
            windowMs: windowMinutes * 60_000,
        });
        if (!match)
            return null;
        const decision = (0, website_order_ingest_match_util_1.resolveLinkedStatus)({
            existingStatus: match.status,
            incomingStatus: intake.status,
        });
        let nextStatus = match.status;
        if (decision.nextStatus && decision.nextStatus !== match.status) {
            if (await this.orgOrderStatuses.isValidStatus(store.organizationId, decision.nextStatus)) {
                await this.orders.updateStatus(store.organizationId, match.id, decision.nextStatus, { name: `Website · ${store.name}` }, { incompleteResolvedVia: 'customer', resolvedAt: shopperTimestamp(payload.submittedAt) });
                nextStatus = decision.nextStatus;
            }
        }
        const shopperNote = payload.notes?.trim() || null;
        await this.prisma.order.update({
            where: { id: match.id },
            data: {
                externalOrderId,
                referenceNo: externalOrderId,
                // Only append a real shopper note — skip system "Linked website submit" spam.
                ...(shopperNote ? { notes: appendNote(match.notes, shopperNote) } : {}),
                ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
                ...(payload.paidAmount != null ? { paidAmount: payload.paidAmount } : {}),
                ...(payload.paymentMethod ? { paymentMethod: payload.paymentMethod } : {}),
            },
        });
        this.orderRealtime.publish(store.organizationId, {
            reason: 'updated',
            orderId: match.id,
            status: nextStatus,
        });
        return {
            ok: true,
            duplicate: false,
            action: 'linked',
            orderId: match.id,
            orderNumber: match.orderNumber,
            unmatchedSkus,
            message: `Linked to ${match.orderNumber} (same journey within ${windowMinutes}m)`,
        };
    }
    async resolveLines(organizationId, lines) {
        const unmatchedSkus = [];
        const resolved = [];
        for (const line of lines) {
            const sku = line.sku?.trim().toUpperCase();
            if (!sku) {
                resolved.push({
                    productName: line.productName,
                    sku: undefined,
                    quantity: line.quantity,
                    unitPrice: line.unitPrice,
                    discount: line.discount,
                    variationLabel: line.variationLabel,
                });
                continue;
            }
            const variant = await this.prisma.productVariant.findFirst({
                where: {
                    organizationId,
                    sku: { equals: sku, mode: 'insensitive' },
                    product: { deletedAt: null },
                },
                select: {
                    id: true,
                    sku: true,
                    label: true,
                    productId: true,
                    product: { select: { name: true } },
                },
            });
            if (!variant) {
                unmatchedSkus.push(sku);
                resolved.push({
                    productName: line.productName,
                    sku,
                    quantity: line.quantity,
                    unitPrice: line.unitPrice,
                    discount: line.discount,
                    variationLabel: line.variationLabel,
                });
                continue;
            }
            resolved.push({
                productId: variant.productId,
                variantId: variant.id,
                productName: variant.product.name,
                sku: variant.sku,
                variationLabel: line.variationLabel || variant.label,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                discount: line.discount,
            });
        }
        return { lineItems: resolved, unmatchedSkus };
    }
};
exports.WebsiteOrdersIngestService = WebsiteOrdersIngestService;
exports.WebsiteOrdersIngestService = WebsiteOrdersIngestService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        orders_service_1.OrdersService,
        website_integrations_service_1.WebsiteIntegrationsService,
        security_blocks_service_1.SecurityBlocksService,
        org_order_statuses_service_1.OrgOrderStatusesService,
        order_realtime_service_1.OrderRealtimeService,
        website_ingest_log_service_1.WebsiteIngestLogService])
], WebsiteOrdersIngestService);
