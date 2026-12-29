"use strict";
var MetaAdsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MetaAdsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const address_location_1 = require("./address-location");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const meta_capi_service_1 = require("./meta-capi.service");
const meta_ads_util_1 = require("./meta-ads.util");
const LEVELS = ['campaign', 'adset', 'ad'];
const FETCH_TIMEOUT_MS = 180_000;
const MAX_PAGES = 25;
let MetaAdsService = MetaAdsService_1 = class MetaAdsService {
    constructor(prisma, capi) {
        this.prisma = prisma;
        this.capi = capi;
        this.logger = new common_1.Logger(MetaAdsService_1.name);
        this.syncing = new Set();
    }
    async getSettings(organizationId) {
        const row = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
        });
        return this.toSettings(row);
    }
    async saveSettings(organizationId, payload) {
        (0, meta_ads_util_1.assertNotMaskedSecret)(payload.accessToken, 'Access token');
        (0, meta_ads_util_1.assertNotMaskedSecret)(payload.capiToken, 'Conversions API token');
        const adAccountIds = (0, meta_ads_util_1.uniqueAdAccountIds)(payload.adAccountIds);
        const pixelId = payload.pixelId?.trim() || null;
        if (pixelId && !/^\d{5,32}$/.test(pixelId)) {
            throw new common_1.BadRequestException('Pixel ID must be numeric');
        }
        const existing = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
        });
        const accessTokenEnc = payload.accessToken?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(payload.accessToken.trim())
            : existing?.accessTokenEnc ?? null;
        const capiTokenEnc = payload.capiToken?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(payload.capiToken.trim())
            : existing?.capiTokenEnc ?? null;
        if (payload.enabled && (!accessTokenEnc || adAccountIds.length === 0)) {
            throw new common_1.BadRequestException('Add an Ad Account ID and a System User token before turning Meta on.');
        }
        const accountsChanged = existing &&
            existing.adAccountIds.slice().sort().join() !== adAccountIds.slice().sort().join();
        const tokenChanged = Boolean(payload.accessToken?.trim());
        const row = await this.prisma.metaAdsSettings.upsert({
            where: { organizationId },
            create: {
                organizationId,
                enabled: payload.enabled,
                adAccountIds,
                accessTokenEnc,
                pixelId,
                capiTokenEnc,
                saleBasis: payload.saleBasis,
            },
            update: {
                enabled: payload.enabled,
                adAccountIds,
                accessTokenEnc,
                pixelId,
                capiTokenEnc,
                saleBasis: payload.saleBasis,
                ...(accountsChanged || tokenChanged
                    ? { lastError: null, lastTestedAt: null }
                    : {}),
            },
        });
        return this.toSettings(row);
    }
    async testConnection(organizationId) {
        const row = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
        const hasAds = Boolean(row?.accessTokenEnc && row.adAccountIds.length);
        const hasCapi = Boolean(row?.pixelId && row.capiTokenEnc);
        if (!row || (!hasAds && !hasCapi)) {
            throw new common_1.BadRequestException('Meta is not set up. Add an Ad Account ID and token, or a Pixel ID and Conversions API token.');
        }
        const token = hasAds ? this.token(row) : '';
        const accounts = [];
        if (!hasAds) {
            // Pixel-only check below.
        }
        else
            for (const id of row.adAccountIds) {
                const url = (0, meta_ads_util_1.graphUrl)(`act_${id}`);
                url.searchParams.set('fields', 'name,account_status,currency');
                url.searchParams.set('access_token', token);
                try {
                    const body = await this.getJson(url);
                    if (body && typeof body === 'object' && 'error' in body) {
                        accounts.push({
                            id,
                            name: id,
                            currency: null,
                            error: (0, meta_ads_util_1.metaErrorMessage)(body, 'Meta rejected this ad account'),
                        });
                        continue;
                    }
                    const record = body;
                    accounts.push({
                        id,
                        name: record.name?.trim() || id,
                        currency: record.currency ?? null,
                    });
                }
                catch (error) {
                    accounts.push({
                        id,
                        name: id,
                        currency: null,
                        error: error instanceof Error ? error.message : 'Could not reach Meta',
                    });
                }
            }
        const failed = accounts.filter((account) => account.error);
        const pixel = hasCapi && this.capi
            ? await this.capi.testPixel(row.pixelId, row.capiTokenEnc).catch((error) => ({
                ok: false,
                name: null,
                error: error instanceof Error ? error.message : 'Could not reach Meta',
            }))
            : undefined;
        const names = Object.fromEntries(accounts.filter((account) => !account.error).map((account) => [account.id, account.name]));
        const problems = [
            ...failed.map((account) => `${account.id}: ${account.error}`),
            ...(pixel && !pixel.ok ? [`Pixel: ${pixel.error}`] : []),
        ];
        await this.prisma.metaAdsSettings.update({
            where: { organizationId },
            data: {
                lastTestedAt: new Date(),
                ...(hasAds ? { accountNames: names } : {}),
                lastError: problems.length ? problems.join(' · ').slice(0, 500) : null,
            },
        });
        return { ok: problems.length === 0, accounts, pixel };
    }
    async sync(organizationId, request = {}) {
        if (this.syncing.has(organizationId)) {
            throw new common_1.BadRequestException('A Meta sync is already running. Try again in a minute.');
        }
        this.syncing.add(organizationId);
        try {
            const row = await this.requireReady(organizationId, true);
            const token = this.token(row);
            const range = this.syncRange(request.from, request.to);
            const accountIds = this.syncAccountIds(row.adAccountIds, request.adAccountIds);
            const depth = request.depth ?? 'full';
            const statuses = request.statuses?.length ? [...new Set(request.statuses)] : [];
            let rows = 0;
            const names = { ...(row.accountNames ?? {}) };
            const failed = [];
            for (const adAccountId of accountIds) {
                try {
                    const saved = await this.syncAdAccount(organizationId, adAccountId, token, range.from, range.to, depth, statuses);
                    names[adAccountId] = saved.name;
                    rows += saved.rows;
                }
                catch (error) {
                    const message = error instanceof common_1.BadRequestException ? error.message : 'Meta request failed';
                    failed.push(`${adAccountId}: ${message}`);
                }
            }
            if (failed.length === accountIds.length) {
                await this.markError(organizationId, failed.join(' | '));
                throw new common_1.BadRequestException(failed[0] ?? 'Meta request failed');
            }
            const syncedAt = new Date();
            await this.prisma.metaAdsSettings.update({
                where: { organizationId },
                data: {
                    lastSyncAt: syncedAt,
                    lastError: failed.length ? failed.join(' | ').slice(0, 500) : null,
                    accountNames: names,
                    lastTestedAt: syncedAt,
                },
            });
            return {
                syncedAt: syncedAt.toISOString(),
                accounts: accountIds.length - failed.length,
                rows,
                failed,
            };
        }
        finally {
            this.syncing.delete(organizationId);
        }
    }
    async dashboard(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
        });
        const names = (settings?.accountNames ?? {});
        const locations = query.locations?.map((item) => item.trim()).filter(Boolean) ?? [];
        const genders = query.genders?.map((item) => item.trim().toLowerCase()).filter(Boolean) ?? [];
        const ages = query.ages?.map((item) => item.trim()).filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const accountIds = query.adAccountIds?.filter(Boolean) ?? [];
        const audience = { genders, ages, objectives };
        const [current, compare, locationRows, objectiveOptions, audienceReady] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, locations, audience),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, locations, audience),
            this.prisma.metaAdsInsight.findMany({
                where: { organizationId, level: 'campaign', gender: '', age: '', NOT: { location: '' } },
                distinct: ['location'],
                select: { location: true },
                orderBy: { location: 'asc' },
                take: 200,
            }),
            this.listObjectives(organizationId),
            this.prisma.metaAdsInsight.findFirst({
                where: { organizationId, gender: { not: '' } },
                select: { id: true },
            }),
        ]);
        const status = query.status?.trim().toUpperCase();
        const items = [...current.values()]
            .map((row) => {
            const previous = compare.get(row.campaignId) ?? emptyMetrics();
            const metrics = metricsOf(row);
            const compareMetrics = metricsOf(previous);
            return {
                adAccountId: row.adAccountId,
                accountName: names[row.adAccountId] ?? null,
                campaignId: row.campaignId,
                campaignName: row.campaignName,
                status: row.status,
                dailyBudget: row.dailyBudget,
                ...metrics,
                compare: compareMetrics,
                change: {
                    purchases: (0, meta_ads_util_1.changePercent)(metrics.purchases, compareMetrics.purchases),
                    costPerPurchase: (0, meta_ads_util_1.changePercent)(metrics.costPerPurchase, compareMetrics.costPerPurchase),
                    spend: (0, meta_ads_util_1.changePercent)(metrics.spend, compareMetrics.spend),
                    purchaseValue: (0, meta_ads_util_1.changePercent)(metrics.purchaseValue, compareMetrics.purchaseValue),
                    roas: (0, meta_ads_util_1.changePercent)(metrics.roas, compareMetrics.roas),
                    ctr: (0, meta_ads_util_1.changePercent)(metrics.ctr, compareMetrics.ctr),
                    cpm: (0, meta_ads_util_1.changePercent)(metrics.cpm, compareMetrics.cpm),
                },
            };
        })
            .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
            .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr));
        return {
            from: query.from,
            to: query.to,
            compareFrom: query.compareFrom,
            compareTo: query.compareTo,
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
            accounts: (settings?.adAccountIds ?? []).map((id) => ({ id, name: names[id] || id })),
            locations: locationRows.map((row) => row.location),
            objectives: objectiveOptions,
            audienceReady: Boolean(audienceReady),
            items,
        };
    }
    async realSales(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
        const names = (settings?.accountNames ?? {});
        const accountIds = query.adAccountIds?.filter(Boolean) ?? [];
        const districts = query.districts?.map((item) => item.trim()).filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const [current, compare, orders, previousOrders, objectiveOptions] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, [], { objectives }),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, [], { objectives }),
            this.loadRealSalesOrders(organizationId, query.from, query.to, districts),
            this.loadRealSalesOrders(organizationId, query.compareFrom, query.compareTo, districts),
            this.listObjectives(organizationId),
        ]);
        const currentRows = (0, meta_ads_util_1.buildRealSalesRows)(orders, [...current.values()]).filter((row) => !objectives.length || current.has(row.campaignId));
        const compareRows = new Map((0, meta_ads_util_1.buildRealSalesRows)(previousOrders, [...compare.values()]).map((row) => [row.campaignId, row]));
        const status = query.status?.trim().toUpperCase();
        const items = currentRows
            .map((row) => {
            const previous = compareRows.get(row.campaignId);
            const metrics = this.realSalesMetrics(row);
            const compareMetrics = previous
                ? this.realSalesMetrics(previous)
                : {
                    orders: 0,
                    metaOrders: 0,
                    courierSubmitted: 0,
                    courierSubmittedAmount: 0,
                    spend: 0,
                    costPerPurchase: 0,
                    roas: 0,
                    conversion: 0,
                };
            return {
                adAccountId: row.adAccountId,
                accountName: names[row.adAccountId] ?? null,
                campaignId: row.campaignId,
                campaignName: row.campaignName,
                status: row.status,
                dailyBudget: row.dailyBudget,
                matched: row.matched,
                statuses: row.statuses,
                ...metrics,
                compare: compareMetrics,
                change: {
                    orders: (0, meta_ads_util_1.changePercent)(metrics.orders, compareMetrics.orders),
                    metaOrders: (0, meta_ads_util_1.changePercent)(metrics.metaOrders, compareMetrics.metaOrders),
                    courierSubmitted: (0, meta_ads_util_1.changePercent)(metrics.courierSubmitted, compareMetrics.courierSubmitted),
                    courierSubmittedAmount: (0, meta_ads_util_1.changePercent)(metrics.courierSubmittedAmount, compareMetrics.courierSubmittedAmount),
                    spend: (0, meta_ads_util_1.changePercent)(metrics.spend, compareMetrics.spend),
                    costPerPurchase: (0, meta_ads_util_1.changePercent)(metrics.costPerPurchase, compareMetrics.costPerPurchase),
                    roas: (0, meta_ads_util_1.changePercent)(metrics.roas, compareMetrics.roas),
                    conversion: (0, meta_ads_util_1.changePercent)(metrics.conversion, compareMetrics.conversion),
                },
            };
        })
            .filter((row) => row.orders > 0 || row.metaOrders > 0 || row.spend > 0)
            .filter((row) => !accountIds.length || accountIds.includes(row.adAccountId))
            .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
            .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
            .sort((a, b) => b.spend - a.spend || b.orders - a.orders)
            .slice(0, 500);
        return {
            from: query.from,
            to: query.to,
            compareFrom: query.compareFrom,
            compareTo: query.compareTo,
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            accounts: (settings?.adAccountIds ?? []).map((id) => ({ id, name: names[id] || id })),
            districts: (0, address_location_1.listDistrictOptions)().map((option) => option.value),
            objectives: objectiveOptions,
            items,
        };
    }
    async summary(organizationId, from, to, objectives = []) {
        this.assertRange(from, to);
        const settings = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
        });
        const objectiveList = objectives.map((item) => item.trim()).filter(Boolean);
        const [totals, objectiveOptions, locationRows, audienceReady] = await Promise.all([
            this.prisma.metaAdsInsight.aggregate({
                where: {
                    organizationId,
                    level: 'campaign',
                    location: '',
                    gender: '',
                    age: '',
                    date: { gte: from, lte: to },
                    ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
                },
                _sum: {
                    spend: true,
                    impressions: true,
                    clicks: true,
                    reach: true,
                    purchases: true,
                    purchaseValue: true,
                },
            }),
            this.listObjectives(organizationId),
            this.prisma.metaAdsInsight.findMany({
                where: { organizationId, level: 'campaign', gender: '', age: '', NOT: { location: '' } },
                distinct: ['location'],
                select: { location: true },
                orderBy: { location: 'asc' },
                take: 200,
            }),
            this.prisma.metaAdsInsight.findFirst({
                where: { organizationId, gender: { not: '' } },
                select: { id: true },
            }),
        ]);
        const spend = num(totals._sum.spend);
        const impressions = totals._sum.impressions ?? 0;
        const clicks = totals._sum.clicks ?? 0;
        return {
            from,
            to,
            spend,
            impressions,
            clicks,
            reach: totals._sum.reach ?? 0,
            purchases: totals._sum.purchases ?? 0,
            purchaseValue: num(totals._sum.purchaseValue),
            ctr: (0, meta_ads_util_1.rate)(clicks, impressions, 100),
            cpc: (0, meta_ads_util_1.rate)(spend, clicks),
            cpm: (0, meta_ads_util_1.rate)(spend, impressions, 1000),
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.adAccountIds.length),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
            accounts: (settings?.adAccountIds ?? []).map((id) => ({
                id,
                name: (settings?.accountNames ?? {})[id] || id,
            })),
            objectives: objectiveOptions,
            locations: locationRows.map((row) => row.location),
            audienceReady: Boolean(audienceReady),
        };
    }
    async list(organizationId, query) {
        this.assertRange(query.from, query.to);
        if (query.compareFrom && query.compareTo)
            this.assertRange(query.compareFrom, query.compareTo);
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 25));
        const objectiveList = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const genders = query.genders?.map((item) => item.trim().toLowerCase()).filter(Boolean) ?? [];
        const ages = query.ages?.map((item) => item.trim()).filter(Boolean) ?? [];
        const locations = query.locations?.map((item) => item.trim()).filter(Boolean) ?? [];
        const accountIds = [
            ...(query.adAccountIds ?? []),
            ...(query.adAccountId ? [query.adAccountId] : []),
        ].filter(Boolean);
        const demographic = genders.length > 0 || ages.length > 0;
        const slice = demographic
            ? {
                location: '',
                gender: genders.length ? { in: genders } : { not: '' },
                age: ages.length ? { in: ages } : { not: '' },
            }
            : {
                gender: '',
                age: '',
                ...(locations.length ? { location: { in: locations } } : { location: '' }),
            };
        const emptyTotals = { count: 0, spend: 0, impressions: 0, clicks: 0, purchases: 0, purchaseValue: 0 };
        let campaignIds;
        if (query.level !== 'campaign' && (demographic || locations.length > 0)) {
            const matched = await this.prisma.metaAdsInsight.groupBy({
                by: ['objectId'],
                where: {
                    organizationId,
                    level: 'campaign',
                    date: { gte: query.from, lte: query.to },
                    ...(accountIds.length ? { adAccountId: { in: accountIds } } : {}),
                    ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
                    ...slice,
                },
            });
            campaignIds = matched.map((row) => row.objectId);
            if (!campaignIds.length) {
                return {
                    from: query.from,
                    to: query.to,
                    level: query.level,
                    total: 0,
                    page,
                    pageSize,
                    totals: emptyTotals,
                    items: [],
                };
            }
        }
        const where = {
            organizationId,
            level: query.level,
            date: { gte: query.from, lte: query.to },
            ...(accountIds.length ? { adAccountId: { in: accountIds } } : {}),
            ...(objectiveList.length ? { objective: { in: objectiveList } } : {}),
            ...(query.level === 'campaign'
                ? slice
                : {
                    gender: '',
                    age: '',
                    location: '',
                    ...(campaignIds ? { campaignId: { in: campaignIds } } : {}),
                }),
        };
        const grouped = await this.prisma.metaAdsInsight.groupBy({
            by: ['objectId'],
            where,
            _sum: {
                spend: true,
                impressions: true,
                clicks: true,
                reach: true,
                purchases: true,
                purchaseValue: true,
            },
        });
        const compareGrouped = query.compareFrom && query.compareTo
            ? await this.prisma.metaAdsInsight.groupBy({
                by: ['objectId'],
                where: { ...where, date: { gte: query.compareFrom, lte: query.compareTo } },
                _sum: {
                    spend: true,
                    impressions: true,
                    clicks: true,
                    purchases: true,
                    purchaseValue: true,
                },
            })
            : [];
        const compareById = new Map(compareGrouped.map((row) => [row.objectId, row]));
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.metaAdsInsight.findMany({
                where: { organizationId, level: query.level, objectId: { in: ids }, location: '', gender: '', age: '' },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    adAccountId: true,
                    campaignId: true,
                    campaignName: true,
                    adsetId: true,
                    adsetName: true,
                    status: true,
                    dailyBudget: true,
                },
            })
            : [];
        const byId = new Map(latest.map((row) => [row.objectId, row]));
        const settings = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
            select: { accountNames: true },
        });
        const names = (settings?.accountNames ?? {});
        const needle = query.q?.trim().toLowerCase();
        const status = query.status?.trim().toUpperCase();
        const rows = grouped
            .map((row) => {
            const meta = byId.get(row.objectId);
            const spend = num(row._sum.spend);
            const impressions = row._sum.impressions ?? 0;
            const clicks = row._sum.clicks ?? 0;
            const purchases = row._sum.purchases ?? 0;
            const purchaseValue = num(row._sum.purchaseValue);
            const metrics = listMetrics(spend, impressions, clicks, purchases, purchaseValue);
            const previous = compareById.get(row.objectId);
            const compare = listMetrics(num(previous?._sum.spend), previous?._sum.impressions ?? 0, previous?._sum.clicks ?? 0, previous?._sum.purchases ?? 0, num(previous?._sum.purchaseValue));
            return {
                objectId: row.objectId,
                objectName: meta?.objectName ?? row.objectId,
                adAccountId: meta?.adAccountId ?? '',
                accountName: meta ? names[meta.adAccountId] ?? null : null,
                campaignId: meta?.campaignId ?? null,
                campaignName: meta?.campaignName ?? null,
                adsetId: meta?.adsetId ?? null,
                adsetName: meta?.adsetName ?? null,
                status: meta?.status ?? null,
                dailyBudget: query.level === 'ad' || meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0
                    ? null
                    : Number(meta.dailyBudget),
                impressions,
                clicks,
                reach: row._sum.reach ?? 0,
                cpc: (0, meta_ads_util_1.rate)(spend, clicks),
                ...metrics,
                compare,
                change: {
                    purchases: (0, meta_ads_util_1.changePercent)(metrics.purchases, compare.purchases),
                    costPerPurchase: (0, meta_ads_util_1.changePercent)(metrics.costPerPurchase, compare.costPerPurchase),
                    spend: (0, meta_ads_util_1.changePercent)(metrics.spend, compare.spend),
                    purchaseValue: (0, meta_ads_util_1.changePercent)(metrics.purchaseValue, compare.purchaseValue),
                    roas: (0, meta_ads_util_1.changePercent)(metrics.roas, compare.roas),
                    ctr: (0, meta_ads_util_1.changePercent)(metrics.ctr, compare.ctr),
                    cpm: (0, meta_ads_util_1.changePercent)(metrics.cpm, compare.cpm),
                },
            };
        })
            .filter((row) => {
            if (status && (row.status ?? '').toUpperCase() !== status)
                return false;
            if (!matchesCpr((0, meta_ads_util_1.rate)(row.spend, row.purchases), query.cprOp, query.cpr))
                return false;
            if (!needle)
                return true;
            return [row.objectName, row.campaignName, row.adsetName, row.objectId]
                .filter(Boolean)
                .some((value) => value.toLowerCase().includes(needle));
        });
        if (query.level === 'campaign') {
            const missing = rows.filter((row) => row.dailyBudget == null).map((row) => row.objectId);
            const sums = await this.adsetDailyBudgetSums(organizationId, missing);
            for (const row of rows) {
                if (row.dailyBudget == null)
                    row.dailyBudget = sums.get(row.objectId) ?? null;
            }
        }
        const sortBy = LIST_SORT_KEYS.has(query.sort ?? '') ? query.sort : 'spend';
        const sortDesc = query.order !== 'asc';
        rows.sort((a, b) => compareListRows(a, b, sortBy, sortDesc) || a.objectId.localeCompare(b.objectId));
        const totals = rows.reduce((sum, row) => ({
            count: sum.count + 1,
            spend: sum.spend + row.spend,
            impressions: sum.impressions + row.impressions,
            clicks: sum.clicks + row.clicks,
            purchases: sum.purchases + row.purchases,
            purchaseValue: sum.purchaseValue + row.purchaseValue,
        }), { count: 0, spend: 0, impressions: 0, clicks: 0, purchases: 0, purchaseValue: 0 });
        return {
            from: query.from,
            to: query.to,
            level: query.level,
            total: rows.length,
            page,
            pageSize,
            totals,
            items: rows.slice((page - 1) * pageSize, page * pageSize),
        };
    }
    /** Background tick. Skips orgs that are not turned on. */
    async syncEnabledOrganizations() {
        const due = await this.prisma.metaAdsSettings.findMany({
            where: {
                enabled: true,
                accessTokenEnc: { not: null },
                OR: [
                    { lastSyncAt: null },
                    { lastSyncAt: { lt: new Date(Date.now() - 3 * 60 * 60 * 1000) } },
                ],
            },
            select: { organizationId: true },
            take: 20,
        });
        for (const row of due) {
            try {
                await this.sync(row.organizationId);
            }
            catch (error) {
                this.logger.warn(`Meta sync ${row.organizationId} skipped: ${error instanceof Error ? error.message : error}`);
            }
        }
    }
    async requireReady(organizationId, mustBeEnabled) {
        const row = await this.prisma.metaAdsSettings.findUnique({ where: { organizationId } });
        if (!row?.accessTokenEnc || row.adAccountIds.length === 0) {
            throw new common_1.BadRequestException('Meta is not set up. Add an Ad Account ID and token in Settings → Integrations → Meta.');
        }
        if (mustBeEnabled && !row.enabled) {
            throw new common_1.BadRequestException('Turn Meta on in Settings before syncing.');
        }
        return row;
    }
    token(row) {
        try {
            const token = (0, credentials_crypto_util_1.decryptSecret)(row.accessTokenEnc).trim();
            if (!token)
                throw new Error('empty');
            return token;
        }
        catch {
            throw new common_1.BadRequestException('Saved Meta token could not be read. Paste it again and save.');
        }
    }
    toSettings(row) {
        const names = (row?.accountNames ?? {});
        return {
            enabled: row?.enabled ?? false,
            adAccountIds: row?.adAccountIds ?? [],
            accountNames: names,
            hasAccessToken: Boolean(row?.accessTokenEnc),
            pixelId: row?.pixelId ?? null,
            hasCapiToken: Boolean(row?.capiTokenEnc),
            saleBasis: row?.saleBasis === 'confirm' ? 'confirm' : 'delivered',
            lastTestedAt: row?.lastTestedAt?.toISOString() ?? null,
            lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
            lastError: row?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
            usdToBdt: row?.usdToBdt == null ? null : Number(row.usdToBdt),
        };
    }
    async getFx(organizationId) {
        const row = await this.prisma.metaAdsSettings.findUnique({
            where: { organizationId },
            select: { usdToBdt: true },
        });
        return { usdToBdt: row?.usdToBdt == null ? null : Number(row.usdToBdt) };
    }
    async setFx(organizationId, usdToBdt) {
        const row = await this.prisma.metaAdsSettings.upsert({
            where: { organizationId },
            create: { organizationId, usdToBdt },
            update: { usdToBdt },
            select: { usdToBdt: true },
        });
        return { usdToBdt: row.usdToBdt == null ? null : Number(row.usdToBdt) };
    }
    assertRange(from, to) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
            throw new common_1.BadRequestException('Use a valid date range (YYYY-MM-DD).');
        }
        const span = (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000;
        if (span > 366)
            throw new common_1.BadRequestException('Date range cannot be longer than 366 days.');
    }
    dhakaBounds(from, to) {
        return {
            gte: new Date(`${from}T00:00:00+06:00`),
            lte: new Date(`${to}T23:59:59.999+06:00`),
        };
    }
    loadRealSalesOrders(organizationId, from, to, districts) {
        return this.prisma.order.findMany({
            where: {
                organizationId,
                deletedAt: null,
                orderDate: this.dhakaBounds(from, to),
                ...(districts.length
                    ? {
                        OR: [
                            { district: { in: districts } },
                            ...(0, address_location_1.addressFieldMatches)(['district', 'shippingArea', 'shippingAddress'], districts.flatMap((name) => (0, address_location_1.needlesForDistrict)(name))),
                        ],
                    }
                    : {}),
            },
            select: {
                status: true,
                amount: true,
                utmCampaign: true,
                utmId: true,
                courierConsignmentId: true,
            },
        });
    }
    realSalesMetrics(row) {
        return {
            orders: row.orders,
            metaOrders: row.metaOrders,
            courierSubmitted: row.courierSubmitted,
            courierSubmittedAmount: Math.round(row.courierSubmittedAmount * 100) / 100,
            spend: row.spend,
            costPerPurchase: (0, meta_ads_util_1.rate)(row.spend, row.courierSubmitted),
            roas: (0, meta_ads_util_1.rate)(row.courierSubmittedAmount, row.spend),
            conversion: (0, meta_ads_util_1.rate)(row.courierSubmitted, row.orders, 100),
        };
    }
    async listObjectives(organizationId) {
        const rows = await this.prisma.metaAdsInsight.groupBy({
            by: ['objective'],
            where: { organizationId, objective: { not: '' } },
            orderBy: { objective: 'asc' },
            take: 50,
        });
        return rows.map((row) => row.objective);
    }
    async campaignTotals(organizationId, from, to, adAccountIds, locations, audience = {}) {
        const genders = audience.genders?.filter(Boolean) ?? [];
        const ages = audience.ages?.filter(Boolean) ?? [];
        const objectives = audience.objectives?.filter(Boolean) ?? [];
        const demographic = genders.length > 0 || ages.length > 0;
        const where = {
            organizationId,
            level: 'campaign',
            date: { gte: from, lte: to },
            ...(adAccountIds.length ? { adAccountId: { in: adAccountIds } } : {}),
            ...(objectives.length ? { objective: { in: objectives } } : {}),
            ...(demographic
                ? {
                    location: '',
                    gender: genders.length ? { in: genders } : { not: '' },
                    age: ages.length ? { in: ages } : { not: '' },
                }
                : {
                    gender: '',
                    age: '',
                    ...(locations.length ? { location: { in: locations } } : { location: '' }),
                }),
        };
        const grouped = await this.prisma.metaAdsInsight.groupBy({
            by: ['objectId'],
            where,
            _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
        });
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.metaAdsInsight.findMany({
                where: { organizationId, level: 'campaign', objectId: { in: ids }, location: '', gender: '', age: '' },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    adAccountId: true,
                    status: true,
                    dailyBudget: true,
                },
            })
            : [];
        const byId = new Map(latest.map((row) => [row.objectId, row]));
        const out = new Map();
        for (const row of grouped) {
            const meta = byId.get(row.objectId);
            out.set(row.objectId, {
                campaignId: row.objectId,
                campaignName: meta?.objectName ?? row.objectId,
                adAccountId: meta?.adAccountId ?? '',
                status: meta?.status ?? null,
                dailyBudget: meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0 ? null : Number(meta.dailyBudget),
                spend: num(row._sum.spend),
                impressions: row._sum.impressions ?? 0,
                clicks: row._sum.clicks ?? 0,
                purchases: row._sum.purchases ?? 0,
                purchaseValue: num(row._sum.purchaseValue),
            });
        }
        await this.fillCampaignBudgetsFromAdsets(organizationId, out);
        return out;
    }
    /** Campaign budget when Meta set one. Otherwise the sum of that campaign's ad set daily budgets. */
    async fillCampaignBudgetsFromAdsets(organizationId, totals) {
        const ids = [...totals.values()].filter((row) => row.dailyBudget == null).map((row) => row.campaignId);
        const sums = await this.adsetDailyBudgetSums(organizationId, ids);
        for (const [campaignId, sum] of sums) {
            const row = totals.get(campaignId);
            if (row && row.dailyBudget == null)
                row.dailyBudget = sum;
        }
    }
    async adsetDailyBudgetSums(organizationId, campaignIds) {
        const sums = new Map();
        for (let index = 0; index < campaignIds.length; index += 200) {
            const rows = await this.prisma.metaAdsInsight.findMany({
                where: {
                    organizationId,
                    level: 'adset',
                    campaignId: { in: campaignIds.slice(index, index + 200) },
                    location: '',
                    gender: '',
                    age: '',
                    dailyBudget: { not: null },
                },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: { campaignId: true, dailyBudget: true },
            });
            for (const row of rows) {
                if (!row.campaignId || row.dailyBudget == null)
                    continue;
                const amount = Number(row.dailyBudget);
                if (!(amount > 0))
                    continue;
                sums.set(row.campaignId, Math.round(((sums.get(row.campaignId) ?? 0) + amount) * 100) / 100);
            }
        }
        return sums;
    }
    syncRange(from, to) {
        const end = to ?? (0, meta_ads_util_1.ymdInDhaka)();
        const start = from ?? (0, meta_ads_util_1.addDaysYmd)(end, -(meta_ads_util_1.META_SYNC_DAYS - 1));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
            throw new common_1.BadRequestException('Pick a valid date range.');
        }
        if (end > (0, meta_ads_util_1.ymdInDhaka)()) {
            throw new common_1.BadRequestException('The end date cannot be in the future.');
        }
        const span = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
        if (span > meta_ads_util_1.META_SYNC_MAX_DAYS) {
            throw new common_1.BadRequestException(`Sync up to ${meta_ads_util_1.META_SYNC_MAX_DAYS} days at a time.`);
        }
        return { from: start, to: end };
    }
    syncAccountIds(saved, requested) {
        if (!requested?.length)
            return saved;
        const ids = (0, meta_ads_util_1.uniqueAdAccountIds)(requested);
        const allowed = new Set(saved);
        const unknown = ids.filter((id) => !allowed.has(id));
        if (unknown.length) {
            throw new common_1.BadRequestException('That ad account is not connected to this organization.');
        }
        return ids;
    }
    async syncAdAccount(organizationId, adAccountId, token, from, to, depth, statuses) {
        const account = await this.fetchAccountName(adAccountId, token);
        if (account.error) {
            throw new common_1.BadRequestException(account.error);
        }
        const meta = await this.fetchObjectMeta(adAccountId, token, depth, statuses);
        const levels = depth === 'campaign' ? ['campaign'] : LEVELS;
        let rows = 0;
        for (const level of levels) {
            const insights = await this.fetchInsights(adAccountId, level, from, to, token, statuses);
            rows += await this.upsertInsights(organizationId, adAccountId, level, insights, meta.status, '', meta.dailyBudget, statuses, meta.objectives);
        }
        if (depth === 'full') {
            const byRegion = await this.fetchInsights(adAccountId, 'campaign', from, to, token, statuses, 'region');
            rows += await this.upsertInsights(organizationId, adAccountId, 'campaign', byRegion, meta.status, 'region', meta.dailyBudget, statuses, meta.objectives);
        }
        const audience = await this.fetchInsights(adAccountId, 'campaign', from, to, token, statuses, 'age,gender');
        rows += await this.replaceAudienceInsights(organizationId, adAccountId, from, to, audience, meta.status.campaign, meta.dailyBudget, statuses, meta.objectives);
        await this.applyObjectives(organizationId, from, to, meta.objectives);
        return { name: account.name, rows };
    }
    async markError(organizationId, message) {
        await this.prisma.metaAdsSettings.update({
            where: { organizationId },
            data: { lastError: message.slice(0, 500) },
        });
    }
    async fetchAccountName(adAccountId, token) {
        const url = (0, meta_ads_util_1.graphUrl)(`act_${adAccountId}`);
        url.searchParams.set('fields', 'name');
        url.searchParams.set('access_token', token);
        const body = await this.getJson(url);
        if (body && typeof body === 'object' && 'error' in body) {
            return { name: adAccountId, error: (0, meta_ads_util_1.metaErrorMessage)(body, 'Meta rejected this ad account') };
        }
        return { name: body.name?.trim() || adAccountId };
    }
    async fetchObjectMeta(adAccountId, token, depth, statuses) {
        const status = {
            campaign: new Map(),
            adset: new Map(),
            ad: new Map(),
        };
        const dailyBudget = new Map();
        const objectives = new Map();
        const edges = [
            ['campaign', 'campaigns', 'id,effective_status,daily_budget,objective'],
            ['adset', 'adsets', 'id,effective_status,daily_budget'],
            ['ad', 'ads', 'id,effective_status'],
        ];
        for (const [level, edge, fields] of edges) {
            if (depth === 'campaign' && level !== 'campaign')
                continue;
            const url = (0, meta_ads_util_1.graphUrl)(`act_${adAccountId}/${edge}`);
            url.searchParams.set('fields', fields);
            url.searchParams.set('limit', '200');
            url.searchParams.set('access_token', token);
            const levelStatuses = graphStatuses(statuses, level);
            if (levelStatuses.length) {
                url.searchParams.set('filtering', JSON.stringify([{ field: 'effective_status', operator: 'IN', value: levelStatuses }]));
            }
            const rows = await this.collectPages(url);
            for (const row of rows) {
                const id = String(row.id ?? '');
                const value = String(row.effective_status ?? '');
                if (id && value)
                    status[level].set(id, value);
                const budget = Number(row.daily_budget);
                if (id && Number.isFinite(budget) && budget > 0)
                    dailyBudget.set(id, budget / 100);
                const objective = String(row.objective ?? '').trim();
                if (level === 'campaign' && id && objective)
                    objectives.set(id, objective.slice(0, 80));
            }
        }
        return { status, dailyBudget, objectives };
    }
    async fetchInsights(adAccountId, level, from, to, token, statuses = [], breakdown) {
        const fields = level === 'campaign'
            ? 'campaign_id,campaign_name,spend,impressions,clicks,reach,actions,action_values'
            : level === 'adset'
                ? 'campaign_id,campaign_name,adset_id,adset_name,spend,impressions,clicks,reach,actions,action_values'
                : 'campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,reach,actions,action_values';
        const url = (0, meta_ads_util_1.graphUrl)(`act_${adAccountId}/insights`);
        url.searchParams.set('level', level);
        url.searchParams.set('time_increment', '1');
        url.searchParams.set('time_range', JSON.stringify({ since: from, until: to }));
        url.searchParams.set('fields', fields);
        url.searchParams.set('limit', '500');
        url.searchParams.set('access_token', token);
        if (breakdown)
            url.searchParams.set('breakdowns', breakdown);
        const levelStatuses = graphStatuses(statuses, level);
        if (levelStatuses.length) {
            const field = level === 'adset' ? 'adset.effective_status' : level === 'ad' ? 'ad.effective_status' : 'campaign.effective_status';
            url.searchParams.set('filtering', JSON.stringify([{ field, operator: 'IN', value: levelStatuses }]));
        }
        return this.collectPages(url);
    }
    async collectPages(first) {
        const rows = [];
        let url = first;
        for (let page = 0; page < MAX_PAGES && url; page += 1) {
            const body = await this.getJson(url);
            if (body && typeof body === 'object' && 'error' in body) {
                throw new common_1.BadRequestException((0, meta_ads_util_1.metaErrorMessage)(body, 'Meta request failed'));
            }
            const data = body.data;
            if (Array.isArray(data)) {
                rows.push(...data);
            }
            url = (0, meta_ads_util_1.safeGraphNext)(body.paging?.next);
        }
        return rows;
    }
    async upsertInsights(organizationId, adAccountId, level, rows, status, locationField = '', dailyBudget = new Map(), statuses = [], objectives = new Map()) {
        let saved = 0;
        for (const row of rows) {
            const objectId = String(row[level === 'campaign' ? 'campaign_id' : level === 'adset' ? 'adset_id' : 'ad_id'] ?? '');
            const date = String(row['date_start'] ?? '');
            const location = locationField === 'region' ? String(row['region'] ?? '').trim().slice(0, 120) : '';
            if (!objectId || !/^\d{4}-\d{2}-\d{2}$/.test(date))
                continue;
            if (locationField === 'region' && !location)
                continue;
            const objectStatus = status[level].get(objectId) ?? null;
            const allowed = graphStatuses(statuses, level);
            if (allowed.length && objectStatus && !allowed.includes(objectStatus))
                continue;
            const objectName = String(row[level === 'campaign' ? 'campaign_name' : level === 'adset' ? 'adset_name' : 'ad_name'] ??
                objectId);
            const data = {
                objectName: objectName.slice(0, 300),
                campaignId: text(row['campaign_id']),
                campaignName: text(row['campaign_name']),
                adsetId: text(row['adset_id']),
                adsetName: text(row['adset_name']),
                status: objectStatus,
                location,
                gender: '',
                age: '',
                objective: objectives.get(String(row['campaign_id'] ?? objectId)) ?? '',
                dailyBudget: level !== 'ad' && dailyBudget.has(objectId)
                    ? new client_1.Prisma.Decimal(dailyBudget.get(objectId))
                    : null,
                spend: new client_1.Prisma.Decimal(Number(row['spend']) || 0),
                impressions: int(row['impressions']),
                clicks: int(row['clicks']),
                reach: int(row['reach']),
                purchases: Math.round((0, meta_ads_util_1.metaActionValue)(row['actions'])),
                purchaseValue: new client_1.Prisma.Decimal((0, meta_ads_util_1.metaActionValue)(row['action_values'])),
            };
            await this.prisma.metaAdsInsight.upsert({
                where: {
                    organizationId_level_objectId_date_location_gender_age: {
                        organizationId,
                        level,
                        objectId,
                        date,
                        location,
                        gender: '',
                        age: '',
                    },
                },
                create: { organizationId, adAccountId, level, objectId, date, ...data },
                update: { adAccountId, ...data },
            });
            saved += 1;
        }
        return saved;
    }
    /** Replaces age-gender rows for the campaigns Meta returned. Totals and location rows stay. */
    async replaceAudienceInsights(organizationId, adAccountId, from, to, rows, status, dailyBudget, statuses, objectives) {
        const allowed = graphStatuses(statuses, 'campaign');
        const pending = [];
        const campaignIds = new Set();
        for (const row of rows) {
            const objectId = String(row['campaign_id'] ?? '');
            const date = String(row['date_start'] ?? '');
            const gender = String(row['gender'] ?? '').trim().toLowerCase().slice(0, 40);
            const age = String(row['age'] ?? '').trim().slice(0, 40);
            if (!objectId || !gender || !age || !/^\d{4}-\d{2}-\d{2}$/.test(date))
                continue;
            const objectStatus = status.get(objectId) ?? null;
            if (allowed.length && objectStatus && !allowed.includes(objectStatus))
                continue;
            campaignIds.add(objectId);
            const spend = Number(row['spend']) || 0;
            const impressions = int(row['impressions']);
            const clicks = int(row['clicks']);
            const purchases = Math.round((0, meta_ads_util_1.metaActionValue)(row['actions']));
            const purchaseValue = (0, meta_ads_util_1.metaActionValue)(row['action_values']);
            if (!spend && !impressions && !clicks && !purchases && !purchaseValue)
                continue;
            pending.push({
                organizationId,
                adAccountId,
                level: 'campaign',
                objectId,
                objectName: String(row['campaign_name'] ?? objectId).slice(0, 300),
                campaignId: text(row['campaign_id']),
                campaignName: text(row['campaign_name']),
                status: objectStatus,
                location: '',
                gender,
                age,
                objective: objectives.get(objectId) ?? '',
                dailyBudget: dailyBudget.has(objectId) ? new client_1.Prisma.Decimal(dailyBudget.get(objectId)) : null,
                date,
                spend: new client_1.Prisma.Decimal(spend),
                impressions,
                clicks,
                reach: int(row['reach']),
                purchases,
                purchaseValue: new client_1.Prisma.Decimal(purchaseValue),
            });
        }
        const ids = [...campaignIds];
        for (let index = 0; index < ids.length; index += 200) {
            await this.prisma.metaAdsInsight.deleteMany({
                where: {
                    organizationId,
                    adAccountId,
                    level: 'campaign',
                    objectId: { in: ids.slice(index, index + 200) },
                    date: { gte: from, lte: to },
                    gender: { not: '' },
                },
            });
        }
        for (let index = 0; index < pending.length; index += 500) {
            await this.prisma.metaAdsInsight.createMany({ data: pending.slice(index, index + 500) });
        }
        return pending.length;
    }
    async applyObjectives(organizationId, from, to, objectives) {
        const groups = new Map();
        for (const [id, objective] of objectives) {
            const list = groups.get(objective) ?? [];
            list.push(id);
            groups.set(objective, list);
        }
        for (const [objective, ids] of groups) {
            for (let index = 0; index < ids.length; index += 200) {
                await this.prisma.metaAdsInsight.updateMany({
                    where: {
                        organizationId,
                        campaignId: { in: ids.slice(index, index + 200) },
                        date: { gte: from, lte: to },
                    },
                    data: { objective },
                });
            }
        }
    }
    async getJson(url) {
        let lastMessage = 'Meta did not respond in time. Try again.';
        for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
                const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
                const body = await response.json().catch(() => null);
                if (isTransientMetaError(body) && attempt < 2) {
                    await wait(3_000 * (attempt + 1));
                    continue;
                }
                return body;
            }
            catch (error) {
                const timeout = error instanceof Error && error.name === 'TimeoutError';
                lastMessage = timeout ? 'Meta did not respond in time. Try again.' : 'Could not reach Meta.';
                if (attempt === 2) {
                    throw new common_1.BadRequestException(lastMessage);
                }
                await wait(3_000 * (attempt + 1));
            }
        }
        throw new common_1.BadRequestException(lastMessage);
    }
};
exports.MetaAdsService = MetaAdsService;
exports.MetaAdsService = MetaAdsService = MetaAdsService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__param(1, (0, common_1.Optional)()),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        meta_capi_service_1.MetaCapiService])
], MetaAdsService);
function graphStatuses(selected, level) {
    if (!selected.length)
        return [];
    const values = new Set(selected);
    if (selected.includes('PAUSED') && level !== 'campaign') {
        values.add('CAMPAIGN_PAUSED');
        if (level === 'ad')
            values.add('ADSET_PAUSED');
    }
    return [...values];
}
function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function isTransientMetaError(body) {
    if (!body || typeof body !== 'object' || !('error' in body))
        return false;
    const error = body.error;
    const code = error?.code;
    if (code === 1 || code === 2 || code === 4 || code === 17)
        return true;
    return /temporarily unavailable|unknown error|please retry/i.test(error?.message ?? '');
}
function emptyMetrics() {
    return {
        campaignId: '',
        campaignName: '',
        adAccountId: '',
        status: null,
        dailyBudget: null,
        spend: 0,
        impressions: 0,
        clicks: 0,
        purchases: 0,
        purchaseValue: 0,
    };
}
const LIST_SORT_KEYS = new Set([
    'objectName',
    'status',
    'campaignName',
    'adsetName',
    'purchases',
    'costPerPurchase',
    'spend',
    'purchaseValue',
    'roas',
    'ctr',
    'cpm',
    'dailyBudget',
]);
function compareListRows(a, b, sort, desc) {
    const left = a[sort];
    const right = b[sort];
    const result = typeof left === 'string' || typeof right === 'string'
        ? String(left ?? '').localeCompare(String(right ?? ''))
        : Number(left ?? 0) - Number(right ?? 0);
    return desc ? -result : result;
}
function listMetrics(spend, impressions, clicks, purchases, purchaseValue) {
    return {
        purchases,
        costPerPurchase: (0, meta_ads_util_1.rate)(spend, purchases),
        spend,
        purchaseValue,
        roas: (0, meta_ads_util_1.rate)(purchaseValue, spend),
        ctr: (0, meta_ads_util_1.rate)(clicks, impressions, 100),
        cpm: (0, meta_ads_util_1.rate)(spend, impressions, 1000),
    };
}
function metricsOf(row) {
    return {
        purchases: row.purchases,
        costPerPurchase: (0, meta_ads_util_1.rate)(row.spend, row.purchases),
        spend: row.spend,
        purchaseValue: row.purchaseValue,
        roas: (0, meta_ads_util_1.rate)(row.purchaseValue, row.spend),
        ctr: (0, meta_ads_util_1.rate)(row.clicks, row.impressions, 100),
        cpm: (0, meta_ads_util_1.rate)(row.spend, row.impressions, 1000),
        impressions: row.impressions,
        clicks: row.clicks,
    };
}
function matchesCpr(value, op, target) {
    if (!op || target == null || Number.isNaN(target))
        return true;
    if (op === 'gte')
        return value >= target;
    if (op === 'lte')
        return value <= target;
    return Math.abs(value - target) < 0.005;
}
function num(value) {
    return value == null ? 0 : Number(value);
}
function int(value) {
    return Math.max(0, Math.round(Number(value) || 0));
}
function text(value) {
    const trimmed = String(value ?? '').trim();
    return trimmed ? trimmed.slice(0, 300) : null;
}
