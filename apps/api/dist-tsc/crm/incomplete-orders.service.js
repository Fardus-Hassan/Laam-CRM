"use strict";
var IncompleteOrdersService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.IncompleteOrdersService = void 0;
exports.wooModifiedGmt = wooModifiedGmt;
const tslib_1 = require("tslib");
const promises_1 = require("dns/promises");
const net_1 = require("net");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const incomplete_settings_1 = require("./incomplete-settings");
const failed_orders_service_1 = require("./failed-orders.service");
const order_realtime_service_1 = require("./order-realtime.service");
const website_order_mapper_1 = require("./website-order-mapper");
const website_integrations_service_1 = require("./website-integrations.service");
const website_orders_ingest_service_1 = require("./website-orders-ingest.service");
const woo_auto_sync_util_1 = require("./woo-auto-sync.util");
const DHAKA_OFFSET = '+06:00';
const DAY_MS = 24 * 60 * 60 * 1000;
function clockMinute(value, fullHour) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
    if (!match)
        return undefined;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    return hour * 60 + (fullHour && minute === 0 ? 59 : minute);
}
function incompleteClockSql(timeFrom, timeTo) {
    const start = clockMinute(timeFrom, false);
    const end = clockMinute(timeTo, true);
    if (start == null || end == null || start > end)
        return client_1.Prisma.empty;
    return client_1.Prisma.sql `AND (
    EXTRACT(HOUR FROM "incompleteAt" AT TIME ZONE 'Asia/Dhaka') * 60
    + EXTRACT(MINUTE FROM "incompleteAt" AT TIME ZONE 'Asia/Dhaka')
  ) BETWEEN ${start} AND ${end}`;
}
const MAX_REPORT_DAYS = 366;
const SYNC_PAGE_SIZE = 50;
const SYNC_MAX_PAGES = 6;
const SYNC_TIMEOUT_MS = 15_000;
const SYNC_COOLDOWN_MS = 30_000;
/** Open Incomplete leads this recent are re-checked by Woo id on every sync. */
const LEAD_RECHECK_DAYS = 3;
const LEAD_RECHECK_MAX = 300;
/**
 * Woo REST `status=any` skips plugin statuses (checkout / abandoned / blocked),
 * so they are requested by name. Unknown slugs (plugin removed) are skipped.
 */
const SYNC_EXTRA_STATUSES = [
    'page-visit',
    'checkout-progress',
    'abandoned-cart',
    'blocked',
    'blocked-ip',
    'blocked-repeat',
    'blocked-origin',
    'blocked-noad',
    'blocked-bot',
];
function rate(part, total) {
    return total > 0 ? Math.round((part / total) * 10_000) / 100 : 0;
}
function dhakaDayKey(date) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}
function eachDhakaDay(from, to) {
    const days = [];
    let cursor = new Date(`${from}T12:00:00${DHAKA_OFFSET}`);
    const last = new Date(`${to}T12:00:00${DHAKA_OFFSET}`);
    while (cursor.getTime() <= last.getTime() && days.length < 400) {
        days.push(dhakaDayKey(cursor));
        cursor = new Date(cursor.getTime() + DAY_MS);
    }
    return days;
}
/** Woo `date_modified_gmt` ("2026-10-07T05:00:00", no zone) as a UTC Date. */
function wooModifiedGmt(wooOrder) {
    const raw = wooOrder?.date_modified_gmt;
    if (typeof raw !== 'string' || !raw.trim())
        return undefined;
    const value = raw.trim();
    const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`);
    return Number.isNaN(date.getTime()) ? undefined : date;
}
function isPrivateAddress(ip) {
    if ((0, net_1.isIP)(ip) === 6) {
        const v = ip.toLowerCase();
        if (v === '::1' || v === '::')
            return true;
        if (v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80'))
            return true;
        const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
        return mapped ? isPrivateAddress(mapped[1]) : false;
    }
    const [a = 0, b = 0] = ip.split('.').map(Number);
    return (a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        a >= 224);
}
let IncompleteOrdersService = IncompleteOrdersService_1 = class IncompleteOrdersService {
    constructor(prisma, websites, ingest, legacyFailed, orderRealtime) {
        this.prisma = prisma;
        this.websites = websites;
        this.ingest = ingest;
        this.legacyFailed = legacyFailed;
        this.orderRealtime = orderRealtime;
        this.logger = new common_1.Logger(IncompleteOrdersService_1.name);
        this.lastSyncAt = new Map();
    }
    /** One-time move of the old Failed-orders queue; never blocks the page. */
    async ensureLegacyMigrated(organizationId) {
        try {
            await this.legacyFailed.migratePendingToIncomplete(organizationId);
        }
        catch (error) {
            this.logger.warn(`Legacy failed-order migration skipped: ${error instanceof Error ? error.message : error}`);
        }
    }
    /**
     * Funnel for leads that entered Incomplete within [from, to] (Dhaka dates).
     * Recovered = became a real order; cancelled = moved to Cancelled; deleted =
     * sent to the recycle bin while still incomplete.
     */
    async report(organizationId, raw, websiteStoreIds = []) {
        const parsed = types_1.incompleteReportQuerySchema.safeParse(raw);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid date range');
        }
        const query = parsed.data;
        const start = new Date(`${query.from}T00:00:00${DHAKA_OFFSET}`);
        const end = new Date(new Date(`${query.to}T00:00:00${DHAKA_OFFSET}`).getTime() + DAY_MS);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            throw new common_1.BadRequestException('Invalid date range');
        }
        if ((end.getTime() - start.getTime()) / DAY_MS > MAX_REPORT_DAYS) {
            throw new common_1.BadRequestException(`Date range can be at most ${MAX_REPORT_DAYS} days`);
        }
        const clockSql = incompleteClockSql(query.timeFrom, query.timeTo);
        await this.ensureLegacyMigrated(organizationId);
        const [settings, returnStatuses] = await Promise.all([
            (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, organizationId),
            this.prisma.orgOrderStatus.findMany({
                where: { organizationId, group: 'returns' },
                select: { slug: true },
            }),
        ]);
        const excludeSql = (0, incomplete_settings_1.statusInList)(settings.excludeStatusSlugs);
        const returnSlugs = returnStatuses.map((row) => row.slug);
        const returnSql = (0, incomplete_settings_1.statusInList)(returnSlugs.length ? returnSlugs : ['returned', 'pending_return']);
        const countsAsConversion = client_1.Prisma.sql `"deletedAt" IS NULL AND "status" <> 'incomplete' AND NOT (${excludeSql})`;
        const storeIds = websiteStoreIds
            .map((id) => id.trim())
            .filter(Boolean)
            .slice(0, 50);
        const storeSql = storeIds.length
            ? client_1.Prisma.sql `AND "websiteStoreId" IN (${client_1.Prisma.join(storeIds.map((id) => client_1.Prisma.sql `${id}`))})`
            : client_1.Prisma.empty;
        const funnel = async (rangeStart, rangeEnd) => this.prisma.$queryRaw `
        SELECT COALESCE("incompleteReason", 'other') AS reason,
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE ${countsAsConversion} AND "incompleteResolvedVia" IS DISTINCT FROM 'customer'
          )::int AS recovered,
          COUNT(*) FILTER (
            WHERE ${countsAsConversion} AND "incompleteResolvedVia" = 'customer'
          )::int AS "selfCompleted",
          COUNT(*) FILTER (WHERE "deletedAt" IS NOT NULL)::int AS deleted,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND "status" = 'incomplete'
          )::int AS still,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND "status" = 'delivered'
          )::int AS delivered,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND (${returnSql})
          )::int AS returned,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND ("status" = 'incomplete' OR (${excludeSql}))
          )::int AS "notConverted"
        FROM "Order"
        WHERE "organizationId" = ${organizationId}
          AND "incompleteAt" >= ${rangeStart}
          AND "incompleteAt" < ${rangeEnd}
          ${storeSql}
          ${clockSql}
        GROUP BY 1
        ORDER BY 2 DESC`;
        const span = end.getTime() - start.getTime();
        const prevEnd = start;
        const prevStart = new Date(start.getTime() - span);
        const [rows, previousRows, trendRows, websiteRows, stores] = await Promise.all([
            funnel(start, end),
            funnel(prevStart, prevEnd),
            this.prisma.$queryRaw `
        SELECT to_char("incompleteAt" AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS orders,
          COUNT(*) FILTER (WHERE ${countsAsConversion})::int AS converted,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND "status" = 'delivered'
          )::int AS delivered,
          COUNT(*) FILTER (
            WHERE "deletedAt" IS NULL AND (${excludeSql})
          )::int AS moved
        FROM "Order"
        WHERE "organizationId" = ${organizationId}
          AND "incompleteAt" >= ${start}
          AND "incompleteAt" < ${end}
          ${storeSql}
          ${clockSql}
        GROUP BY 1
        ORDER BY 1`,
            this.prisma.$queryRaw `
        SELECT COALESCE("websiteStoreId", '') AS "storeId",
          COUNT(*)::int AS total
        FROM "Order"
        WHERE "organizationId" = ${organizationId}
          AND "incompleteAt" >= ${start}
          AND "incompleteAt" < ${end}
          ${storeSql}
          ${clockSql}
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 12`,
            this.prisma.websiteStore.findMany({
                where: { organizationId },
                select: { id: true, name: true },
            }),
        ]);
        const sum = (source, key) => source.reduce((acc, row) => acc + Number(row[key] ?? 0), 0);
        const total = sum(rows, 'total');
        const recovered = sum(rows, 'recovered');
        const selfCompleted = sum(rows, 'selfCompleted');
        const deleted = sum(rows, 'deleted');
        const stillIncomplete = sum(rows, 'still');
        const delivered = sum(rows, 'delivered');
        const returned = sum(rows, 'returned');
        const notConverted = sum(rows, 'notConverted');
        const byReasonMap = new Map(rows.map((row) => [row.reason, row]));
        const storeNames = new Map(stores.map((store) => [store.id, store.name]));
        const trendMap = new Map(trendRows.map((row) => [row.day, row]));
        const prevFrom = dhakaDayKey(prevStart);
        const prevTo = dhakaDayKey(new Date(prevEnd.getTime() - DAY_MS));
        return {
            from: query.from,
            to: query.to,
            total,
            recovered,
            selfCompleted,
            stillIncomplete,
            deleted,
            delivered,
            returned,
            notConverted,
            notConvertedRate: rate(notConverted, total),
            cancelled: Math.max(0, notConverted - stillIncomplete),
            recoveryRate: rate(recovered, total),
            selfRate: rate(selfCompleted, total),
            conversionRate: rate(recovered + selfCompleted, total),
            reasonLabels: Object.fromEntries(settings.websiteStatuses.map((row) => [(0, incomplete_settings_1.pluginReasonSlug)(row.wooSlug), row.label])),
            compare: {
                from: prevFrom,
                to: prevTo,
                total: sum(previousRows, 'total'),
                recovered: sum(previousRows, 'recovered'),
                selfCompleted: sum(previousRows, 'selfCompleted'),
                delivered: sum(previousRows, 'delivered'),
                stillIncomplete: sum(previousRows, 'still'),
            },
            trend: eachDhakaDay(query.from, query.to).map((date) => {
                const row = trendMap.get(date);
                return {
                    date,
                    orders: Number(row?.orders ?? 0),
                    converted: Number(row?.converted ?? 0),
                    delivered: Number(row?.delivered ?? 0),
                    moved: Number(row?.moved ?? 0),
                };
            }),
            byWebsite: websiteRows.map((row) => ({
                id: row.storeId || 'none',
                name: storeNames.get(row.storeId) || (row.storeId ? 'Website' : 'No website'),
                total: Number(row.total),
            })),
            byReason: [
                ...types_1.incompleteReasonSchema.options,
                ...new Set([
                    ...settings.websiteStatuses.map((row) => (0, incomplete_settings_1.pluginReasonSlug)(row.wooSlug)),
                    ...rows.map((row) => row.reason),
                ].filter((reason) => !types_1.incompleteReasonSchema.options.includes(reason))),
            ].map((reason) => {
                const row = byReasonMap.get(reason);
                return {
                    reason,
                    total: Number(row?.total ?? 0),
                    recovered: Number(row?.recovered ?? 0),
                    selfCompleted: Number(row?.selfCompleted ?? 0),
                    stillIncomplete: Number(row?.still ?? 0),
                };
            }),
        };
    }
    async getSettings(organizationId) {
        return (0, incomplete_settings_1.readIncompleteSettings)(this.prisma, organizationId);
    }
    async updateSettings(organizationId, raw) {
        const parsed = types_1.incompleteSettingsSchema.safeParse(raw);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid Incomplete settings');
        }
        const known = await this.prisma.orgOrderStatus.findMany({
            where: { organizationId },
            select: { slug: true },
        });
        const allowed = new Set(known.map((row) => row.slug));
        const keepKnown = (slug) => slug !== 'incomplete' && (allowed.size === 0 || allowed.has(slug));
        const excludeStatusSlugs = parsed.data.excludeStatusSlugs
            .map((slug) => slug.trim().toLowerCase())
            .filter(keepKnown);
        const underIncompleteSlugs = parsed.data.underIncompleteSlugs
            .map((slug) => slug.trim().toLowerCase())
            .filter(keepKnown);
        return (0, incomplete_settings_1.writeIncompleteSettings)(this.prisma, organizationId, {
            excludeStatusSlugs,
            underIncompleteSlugs,
            websiteStatuses: parsed.data.websiteStatuses,
        });
    }
    async syncStatus(organizationId) {
        const targets = await this.websites.listWooSyncTargets(organizationId);
        const config = (0, woo_auto_sync_util_1.wooAutoSyncConfig)();
        const runs = targets.ready.map((t) => t.lastAutoSyncAt?.getTime() ?? 0);
        const oldestRun = runs.length && runs.every((t) => t > 0) ? Math.min(...runs) : 0;
        const lastError = targets.ready
            .filter((t) => t.lastAutoSyncError)
            .map((t) => `${t.store.name}: ${t.lastAutoSyncError}`)
            .join(' · ');
        return {
            syncableStores: targets.ready.length,
            storesMissingKeys: targets.missingKeys,
            autoSync: {
                enabled: config.enabled,
                intervalMinutes: config.intervalMinutes,
                lastRunAt: oldestRun ? new Date(oldestRun).toISOString() : undefined,
                lastError: lastError || undefined,
            },
        };
    }
    /**
     * Pull recently modified Woo orders over REST and run each through the same
     * ingest path as webhooks. Catches missed webhooks and live CIP edits.
     */
    async syncFromWoo(organizationId) {
        const last = this.lastSyncAt.get(organizationId) ?? 0;
        const waitMs = SYNC_COOLDOWN_MS - (Date.now() - last);
        if (waitMs > 0) {
            throw new common_1.HttpException(`Sync just ran — try again in ${Math.ceil(waitMs / 1000)}s`, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const targets = await this.websites.listWooSyncTargets(organizationId);
        if (!targets.ready.length) {
            throw new common_1.BadRequestException(targets.missingKeys
                ? 'Add the WooCommerce REST consumer key/secret and store URL in Settings → Website integrations to sync.'
                : 'No enabled WooCommerce store is connected.');
        }
        this.lastSyncAt.set(organizationId, Date.now());
        await this.ensureLegacyMigrated(organizationId);
        const modifiedAfter = new Date(Date.now() - woo_auto_sync_util_1.WOO_SYNC_LOOKBACK_MS);
        const stores = [];
        for (const target of targets.ready) {
            const { summary } = await this.syncStore(target, modifiedAfter, {
                channel: 'manual_sync',
                order: 'desc',
            });
            if (summary.error) {
                await this.websites.markIngestError(target.store.id, `Woo sync: ${summary.error}`);
            }
            stores.push(summary);
        }
        return { syncedAt: new Date().toISOString(), stores };
    }
    /**
     * Pull one store's Woo orders modified since `modifiedAfter` through the
     * webhook ingest path. Never throws — store-level failure is `summary.error`.
     * Shared by the manual button and the background auto-sync.
     *
     * Newest-first (`desc`) so a new order is on the first page. The 5-minute
     * job asks for the last 2 hours; the hourly reconcile and the manual button
     * ask for 3 days. `order: 'asc'` still returns `resumeFrom` when a caller
     * needs to walk a backlog oldest-first.
     */
    async syncStore(target, modifiedAfter, opts) {
        return this.orderRealtime.batch(target.store.organizationId, () => this.syncStoreInner(target, modifiedAfter, opts));
    }
    async syncStoreInner(target, modifiedAfter, opts) {
        const summary = {
            storeId: target.store.id,
            name: target.store.name,
            fetched: 0,
            created: 0,
            updated: 0,
            failed: 0,
        };
        let resumeFrom;
        try {
            const base = await this.assertSafeStoreUrl(target.storeUrl);
            const auth = Buffer.from(`${target.consumerKey}:${target.consumerSecret}`).toString('base64');
            const fetched = await this.fetchRecentWooOrders(base, auth, modifiedAfter.toISOString(), opts.maxPages ?? SYNC_MAX_PAGES, opts.order);
            const wooOrders = fetched.orders;
            if (fetched.truncated)
                summary.truncated = true;
            if (opts.order === 'asc')
                resumeFrom = fetched.resumeFrom;
            const seen = new Set();
            for (const wooOrder of wooOrders) {
                seen.add(String(wooOrder?.id ?? ''));
                await this.ingestOne(target, wooOrder, opts.channel, summary);
            }
            // Open Incomplete leads re-read by id: a missed / failed update must not leave
            // a lead stuck after the shop moved it on (modified_after alone never retries).
            const leads = await this.openLeadExternalIds(target.store.id, seen);
            const leadIds = [...leads.keys()];
            for (let i = 0; i < leadIds.length; i += SYNC_PAGE_SIZE) {
                const url = new URL('wp-json/wc/v3/orders', base);
                url.searchParams.set('include', leadIds.slice(i, i + SYNC_PAGE_SIZE).join(','));
                url.searchParams.set('per_page', String(SYNC_PAGE_SIZE));
                for (const wooOrder of await this.fetchWooPage(url, auth)) {
                    const id = String(wooOrder?.id ?? '');
                    if (!id || seen.has(id) || !leads.has(id))
                        continue;
                    seen.add(id);
                    const intake = (0, website_order_mapper_1.classifyWooStatus)(String(wooOrder.status ?? ''));
                    const unchanged = intake.status === types_1.INCOMPLETE_ORDER_STATUS &&
                        (intake.externalStatus ?? '') === (leads.get(id) ?? '');
                    if (unchanged)
                        continue;
                    wooOrders.push(wooOrder);
                    await this.ingestOne(target, wooOrder, opts.channel, summary);
                }
            }
            summary.fetched = wooOrders.length;
        }
        catch (error) {
            summary.error = error instanceof Error ? error.message : 'Sync failed';
            resumeFrom = undefined;
        }
        return { summary, resumeFrom };
    }
    async ingestOne(target, wooOrder, channel, summary) {
        try {
            const result = await this.ingest.ingestWooCommerce(target.store, wooOrder, { channel });
            if (result.action === 'created')
                summary.created += 1;
            else if (result.action === 'updated' || result.action === 'linked')
                summary.updated += 1;
        }
        catch (error) {
            summary.failed += 1;
            const message = error instanceof Error ? error.message : 'Ingest failed';
            const externalOrderId = String(wooOrder?.id ?? '?');
            this.logger.warn(`Woo sync ${target.store.name} #${externalOrderId}: ${message}`);
            if ((summary.failures ??= []).length < 5) {
                summary.failures.push({ externalOrderId, message: message.slice(0, 200) });
            }
        }
    }
    /** Woo id → stored Woo status for this store's recent, still-open Incomplete leads. */
    async openLeadExternalIds(storeId, skip) {
        const rows = await this.prisma.order.findMany({
            where: {
                websiteStoreId: storeId,
                status: types_1.INCOMPLETE_ORDER_STATUS,
                deletedAt: null,
                externalOrderId: { not: null },
                createdAt: { gte: new Date(Date.now() - LEAD_RECHECK_DAYS * DAY_MS) },
            },
            select: { externalOrderId: true, externalStatus: true },
            orderBy: { createdAt: 'desc' },
            take: LEAD_RECHECK_MAX,
        });
        const out = new Map();
        for (const row of rows) {
            const id = row.externalOrderId.trim();
            if (/^\d+$/.test(id) && !skip.has(id)) {
                out.set(id, (row.externalStatus ?? '').trim().toLowerCase());
            }
        }
        return out;
    }
    /**
     * Recently modified Woo orders (core + plugin statuses), de-duplicated by id.
     * `truncated` when any status query hit `maxPages`; with `order: 'asc'`,
     * `resumeFrom` is the earliest last-read `date_modified_gmt` among those queries.
     */
    async fetchRecentWooOrders(base, auth, modifiedAfter, maxPages, order) {
        const byId = new Map();
        let truncated = false;
        let resumeFrom;
        for (const status of [undefined, ...SYNC_EXTRA_STATUSES]) {
            let lastItem;
            let hitCap = false;
            for (let page = 1; page <= maxPages; page += 1) {
                const url = new URL('wp-json/wc/v3/orders', base);
                url.searchParams.set('modified_after', modifiedAfter);
                url.searchParams.set('dates_are_gmt', 'true');
                url.searchParams.set('per_page', String(SYNC_PAGE_SIZE));
                url.searchParams.set('page', String(page));
                url.searchParams.set('orderby', 'modified');
                url.searchParams.set('order', order);
                if (status)
                    url.searchParams.set('status', status);
                const batch = await this.fetchWooPage(url, auth, { skipBadRequest: Boolean(status) });
                for (const wooOrder of batch) {
                    const id = String(wooOrder?.id ?? '');
                    if (id && !byId.has(id))
                        byId.set(id, wooOrder);
                }
                if (batch.length)
                    lastItem = batch[batch.length - 1];
                if (batch.length < SYNC_PAGE_SIZE)
                    break;
                if (page === maxPages)
                    hitCap = true;
            }
            if (!hitCap)
                continue;
            truncated = true;
            const cursor = wooModifiedGmt(lastItem);
            if (order === 'asc' && cursor && (!resumeFrom || cursor < resumeFrom)) {
                resumeFrom = cursor;
            }
        }
        return { orders: [...byId.values()], truncated, resumeFrom };
    }
    async fetchWooPage(url, auth, opts) {
        let res;
        try {
            res = await fetch(url, {
                headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
                redirect: 'error',
                signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
            });
        }
        catch (error) {
            const timeout = error instanceof Error && error.name === 'TimeoutError';
            throw new Error(timeout
                ? `Store did not respond within ${SYNC_TIMEOUT_MS / 1000}s`
                : `Could not reach the store (${url.host})`);
        }
        if (res.status === 401 || res.status === 403) {
            throw new Error('WooCommerce rejected the REST keys (need Read access).');
        }
        if (res.status === 404) {
            throw new Error('WooCommerce REST API not found at this store URL.');
        }
        if (res.status === 400 && opts?.skipBadRequest)
            return [];
        if (!res.ok) {
            throw new Error(`WooCommerce returned HTTP ${res.status}`);
        }
        const body = (await res.json().catch(() => null));
        if (!Array.isArray(body))
            throw new Error('Unexpected WooCommerce response');
        return body;
    }
    /** Store URL must be a public http(s) host; production requires https. */
    async assertSafeStoreUrl(raw) {
        let url;
        try {
            url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        }
        catch {
            throw new Error('Store URL is not valid');
        }
        const production = process.env['NODE_ENV'] === 'production';
        if (url.protocol !== 'https:' && (production || url.protocol !== 'http:')) {
            throw new Error('Store URL must use https');
        }
        if (url.username || url.password)
            throw new Error('Store URL must not contain credentials');
        if (production) {
            const host = url.hostname.replace(/^\[|\]$/g, '');
            const addresses = (0, net_1.isIP)(host)
                ? [host]
                : (await (0, promises_1.lookup)(host, { all: true }).catch(() => [])).map((a) => a.address);
            if (!addresses.length)
                throw new Error(`Store host ${host} does not resolve`);
            if (addresses.some(isPrivateAddress)) {
                throw new Error('Store URL points to a private network address');
            }
        }
        if (!url.pathname.endsWith('/'))
            url.pathname = `${url.pathname}/`;
        url.search = '';
        url.hash = '';
        return url;
    }
};
exports.IncompleteOrdersService = IncompleteOrdersService;
exports.IncompleteOrdersService = IncompleteOrdersService = IncompleteOrdersService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        website_integrations_service_1.WebsiteIntegrationsService,
        website_orders_ingest_service_1.WebsiteOrdersIngestService,
        failed_orders_service_1.FailedOrdersService,
        order_realtime_service_1.OrderRealtimeService])
], IncompleteOrdersService);
