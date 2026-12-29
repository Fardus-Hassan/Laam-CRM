"use strict";
var TikTokAdsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TikTokAdsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const address_location_1 = require("./address-location");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const meta_ads_util_1 = require("./meta-ads.util");
const API = 'https://business-api.tiktok.com/open_api/v1.3';
const LEVELS = ['campaign', 'adgroup', 'ad'];
const FETCH_TIMEOUT_MS = 60_000;
let TikTokAdsService = TikTokAdsService_1 = class TikTokAdsService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(TikTokAdsService_1.name);
        this.syncing = new Set();
    }
    async getSettings(organizationId) {
        const row = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
        return this.toSettings(row);
    }
    async saveSettings(organizationId, input) {
        (0, meta_ads_util_1.assertNotMaskedSecret)(input.accessToken, 'TikTok token');
        const existing = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
        const accessTokenEnc = input.accessToken?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(input.accessToken.trim())
            : existing?.accessTokenEnc;
        const advertiserIds = [...new Set(input.advertiserIds.map((id) => id.trim()).filter(Boolean))];
        if (input.enabled && (!accessTokenEnc || advertiserIds.length === 0)) {
            throw new common_1.BadRequestException('Add an advertiser id and token before turning TikTok on.');
        }
        const row = await this.prisma.tikTokAdsSettings.upsert({
            where: { organizationId },
            create: {
                organizationId,
                enabled: input.enabled,
                advertiserIds,
                accessTokenEnc: accessTokenEnc ?? null,
                currency: input.currency,
            },
            update: {
                enabled: input.enabled,
                advertiserIds,
                currency: input.currency,
                ...(input.accessToken?.trim() ? { accessTokenEnc } : {}),
            },
        });
        return this.toSettings(row);
    }
    async testConnection(organizationId) {
        const row = await this.requireReady(organizationId, false);
        const token = this.token(row);
        const names = { ...(row.accountNames ?? {}) };
        const accounts = [];
        for (const id of row.advertiserIds) {
            if (id === types_1.TIKTOK_SAMPLE_ADVERTISER_ID)
                continue;
            const info = await this.advertiserName(id, token);
            names[id] = info.name;
            accounts.push({ id, name: info.name });
        }
        await this.prisma.tikTokAdsSettings.update({
            where: { organizationId },
            data: { accountNames: names, lastTestedAt: new Date(), lastError: null },
        });
        return { ok: true, accounts };
    }
    async sync(organizationId, request = {}) {
        if (this.syncing.has(organizationId)) {
            throw new common_1.BadRequestException('A TikTok sync is already running.');
        }
        const row = await this.requireReady(organizationId, true);
        const range = this.syncRange(request.from, request.to);
        const ids = this.syncAccountIds(row.advertiserIds, request.advertiserIds);
        const token = this.token(row);
        this.syncing.add(organizationId);
        const failed = [];
        let rows = 0;
        const names = { ...(row.accountNames ?? {}) };
        try {
            for (const advertiserId of ids) {
                if (advertiserId === types_1.TIKTOK_SAMPLE_ADVERTISER_ID)
                    continue;
                try {
                    const result = await this.syncAdvertiser(organizationId, advertiserId, token, range.from, range.to);
                    names[advertiserId] = result.name;
                    rows += result.rows;
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : 'TikTok sync failed';
                    failed.push(`${names[advertiserId] || advertiserId}: ${message}`);
                    this.logger.warn(`TikTok sync ${advertiserId} failed: ${message}`);
                }
            }
            if (ids.length > 0 && failed.length === ids.filter((id) => id !== types_1.TIKTOK_SAMPLE_ADVERTISER_ID).length) {
                await this.markError(organizationId, failed[0] ?? 'TikTok sync failed');
                throw new common_1.BadRequestException(failed[0] ?? 'TikTok sync failed');
            }
            const syncedAt = new Date();
            await this.prisma.tikTokAdsSettings.update({
                where: { organizationId },
                data: {
                    accountNames: names,
                    lastSyncAt: syncedAt,
                    lastTestedAt: syncedAt,
                    lastError: failed.length ? failed.join(' ').slice(0, 500) : null,
                },
            });
            const live = ids.filter((id) => id !== types_1.TIKTOK_SAMPLE_ADVERTISER_ID);
            return {
                syncedAt: syncedAt.toISOString(),
                accounts: live.length - failed.length,
                rows,
                failed: failed.length ? failed : undefined,
            };
        }
        finally {
            this.syncing.delete(organizationId);
        }
    }
    async syncEnabledOrganizations() {
        const due = await this.prisma.tikTokAdsSettings.findMany({
            where: {
                enabled: true,
                accessTokenEnc: { not: null },
                OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - 3 * 60 * 60 * 1000) } }],
            },
            select: { organizationId: true },
            take: 20,
        });
        for (const row of due) {
            try {
                await this.sync(row.organizationId);
            }
            catch (error) {
                this.logger.warn(`TikTok sync ${row.organizationId} skipped: ${error instanceof Error ? error.message : error}`);
            }
        }
    }
    async dashboard(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
        const names = (settings?.accountNames ?? {});
        const accountIds = query.advertiserIds?.filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const [current, compare, objectiveOptions, accounts] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, objectives),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, objectives),
            this.listObjectives(organizationId),
            this.accountOptions(organizationId, settings?.advertiserIds ?? [], names),
        ]);
        const status = query.status?.trim().toUpperCase();
        const items = [...current.values()]
            .map((row) => {
            const previous = compare.get(row.campaignId) ?? emptyTotal();
            const metrics = metricsOf(row);
            const compareMetrics = metricsOf(previous);
            return {
                advertiserId: row.advertiserId,
                accountName: names[row.advertiserId] ?? (row.advertiserId === types_1.TIKTOK_SAMPLE_ADVERTISER_ID ? 'Sample shop (local)' : null),
                campaignId: row.campaignId,
                campaignName: row.campaignName,
                status: row.status,
                objective: row.objective || null,
                dailyBudget: row.dailyBudget,
                ...metrics,
                compare: compareMetrics,
                change: metricChange(metrics, compareMetrics),
            };
        })
            .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
            .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
            .sort((a, b) => b.spend - a.spend);
        return {
            from: query.from,
            to: query.to,
            compareFrom: query.compareFrom,
            compareTo: query.compareTo,
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.advertiserIds.length),
            currency: this.currencyOf(settings?.currency),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
            sample: accounts.some((account) => account.id === types_1.TIKTOK_SAMPLE_ADVERTISER_ID),
            accounts,
            objectives: objectiveOptions,
            items,
        };
    }
    async list(organizationId, query) {
        this.assertRange(query.from, query.to);
        if (query.compareFrom && query.compareTo)
            this.assertRange(query.compareFrom, query.compareTo);
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 25));
        const accountIds = query.advertiserIds?.filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const where = {
            organizationId,
            level: query.level,
            date: { gte: query.from, lte: query.to },
            ...(accountIds.length ? { advertiserId: { in: accountIds } } : {}),
            ...(objectives.length ? { objective: { in: objectives } } : {}),
        };
        const grouped = await this.prisma.tikTokAdsInsight.groupBy({
            by: ['objectId'],
            where,
            _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
        });
        const compareGrouped = query.compareFrom && query.compareTo
            ? await this.prisma.tikTokAdsInsight.groupBy({
                by: ['objectId'],
                where: { ...where, date: { gte: query.compareFrom, lte: query.compareTo } },
                _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
            })
            : [];
        const compareById = new Map(compareGrouped.map((row) => [row.objectId, row]));
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.tikTokAdsInsight.findMany({
                where: { organizationId, level: query.level, objectId: { in: ids } },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    advertiserId: true,
                    campaignId: true,
                    campaignName: true,
                    adgroupId: true,
                    adgroupName: true,
                    status: true,
                    objective: true,
                    dailyBudget: true,
                },
            })
            : [];
        const byId = new Map(latest.map((row) => [row.objectId, row]));
        const settings = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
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
            const budget = meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0 ? null : Number(meta.dailyBudget);
            return {
                objectId: row.objectId,
                objectName: meta?.objectName ?? row.objectId,
                advertiserId: meta?.advertiserId ?? '',
                accountName: meta ? names[meta.advertiserId] ?? null : null,
                campaignId: meta?.campaignId ?? null,
                campaignName: meta?.campaignName ?? null,
                adgroupId: meta?.adgroupId ?? null,
                adgroupName: meta?.adgroupName ?? null,
                status: meta?.status ?? null,
                objective: meta?.objective || null,
                dailyBudget: query.level === 'ad' ? null : budget,
                impressions,
                clicks,
                ...metrics,
                compare,
                change: metricChange(metrics, compare),
            };
        })
            .filter((row) => {
            if (status && (row.status ?? '').toUpperCase() !== status)
                return false;
            if (!matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
                return false;
            if (!needle)
                return true;
            return [row.objectName, row.campaignName, row.adgroupName, row.objectId]
                .filter(Boolean)
                .some((value) => value.toLowerCase().includes(needle));
        });
        if (query.level === 'campaign') {
            const missing = rows.filter((row) => row.dailyBudget == null).map((row) => row.objectId);
            const sums = await this.adgroupBudgetSums(organizationId, missing);
            for (const row of rows) {
                if (row.dailyBudget == null)
                    row.dailyBudget = sums.get(row.objectId) ?? null;
            }
        }
        const sortBy = SORT_KEYS.has(query.sort ?? '') ? query.sort : 'spend';
        const sortDesc = query.order !== 'asc';
        rows.sort((a, b) => compareRows(a, b, sortBy, sortDesc) || a.objectId.localeCompare(b.objectId));
        const totals = rows.reduce((sum, row) => ({
            count: sum.count + 1,
            spend: sum.spend + row.spend,
            impressions: sum.impressions + row.impressions,
            clicks: sum.clicks + row.clicks,
            purchases: sum.purchases + row.purchases,
            purchaseValue: sum.purchaseValue + row.purchaseValue,
        }), { count: 0, spend: 0, impressions: 0, clicks: 0, purchases: 0, purchaseValue: 0 });
        const accounts = await this.accountOptions(organizationId, settings?.advertiserIds ?? [], names);
        return {
            from: query.from,
            to: query.to,
            level: query.level,
            total: rows.length,
            page,
            pageSize,
            totals,
            currency: this.currencyOf(settings?.currency),
            sample: accounts.some((account) => account.id === types_1.TIKTOK_SAMPLE_ADVERTISER_ID),
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.advertiserIds.length),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            accounts,
            objectives: await this.listObjectives(organizationId),
            items: rows.slice((page - 1) * pageSize, page * pageSize),
        };
    }
    async realSales(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
        const names = (settings?.accountNames ?? {});
        const accountIds = query.advertiserIds?.filter(Boolean) ?? [];
        const districts = query.districts?.map((item) => item.trim()).filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const [current, compare, orders, previousOrders, objectiveOptions, accounts] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, objectives),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, objectives),
            this.loadOrders(organizationId, query.from, query.to, districts),
            this.loadOrders(organizationId, query.compareFrom, query.compareTo, districts),
            this.listObjectives(organizationId),
            this.accountOptions(organizationId, settings?.advertiserIds ?? [], names),
        ]);
        const currentRows = this.matchedSales(orders, [...current.values()]);
        const compareRows = new Map(this.matchedSales(previousOrders, [...compare.values()]).map((row) => [row.campaignId, row]));
        const status = query.status?.trim().toUpperCase();
        const items = currentRows
            .map((row) => {
            const previous = compareRows.get(row.campaignId);
            const metrics = salesMetrics(row);
            const compareMetrics = previous ? salesMetrics(previous) : emptySales();
            return {
                advertiserId: row.advertiserId,
                accountName: names[row.advertiserId] ?? null,
                campaignId: row.campaignId,
                campaignName: row.campaignName,
                status: row.status,
                dailyBudget: row.dailyBudget,
                matched: true,
                statuses: row.statuses,
                ...metrics,
                compare: compareMetrics,
                change: {
                    orders: (0, meta_ads_util_1.changePercent)(metrics.orders, compareMetrics.orders),
                    tiktokOrders: (0, meta_ads_util_1.changePercent)(metrics.tiktokOrders, compareMetrics.tiktokOrders),
                    courierSubmitted: (0, meta_ads_util_1.changePercent)(metrics.courierSubmitted, compareMetrics.courierSubmitted),
                    courierSubmittedAmount: (0, meta_ads_util_1.changePercent)(metrics.courierSubmittedAmount, compareMetrics.courierSubmittedAmount),
                    spend: (0, meta_ads_util_1.changePercent)(metrics.spend, compareMetrics.spend),
                    costPerPurchase: (0, meta_ads_util_1.changePercent)(metrics.costPerPurchase, compareMetrics.costPerPurchase),
                    roas: (0, meta_ads_util_1.changePercent)(metrics.roas, compareMetrics.roas),
                    conversion: (0, meta_ads_util_1.changePercent)(metrics.conversion, compareMetrics.conversion),
                },
            };
        })
            .filter((row) => row.orders > 0 || row.tiktokOrders > 0 || row.spend > 0)
            .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
            .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
            .sort((a, b) => b.spend - a.spend || b.orders - a.orders)
            .slice(0, 500);
        return {
            from: query.from,
            to: query.to,
            compareFrom: query.compareFrom,
            compareTo: query.compareTo,
            connected: Boolean(settings?.enabled && settings.accessTokenEnc && settings.advertiserIds.length),
            currency: this.currencyOf(settings?.currency),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            sample: accounts.some((account) => account.id === types_1.TIKTOK_SAMPLE_ADVERTISER_ID),
            accounts,
            districts: (0, address_location_1.listDistrictOptions)().map((option) => option.value),
            objectives: objectiveOptions,
            items,
        };
    }
    matchedSales(orders, campaigns) {
        const known = new Set(campaigns.map((row) => row.campaignId));
        const matched = orders.filter((order) => {
            const campaign = order.utmCampaign?.trim() ?? '';
            const utmId = order.utmId?.trim() ?? '';
            return known.has(campaign) || known.has(utmId);
        });
        return (0, meta_ads_util_1.buildRealSalesRows)(matched.map((order) => ({
            status: order.status,
            amount: Number(order.amount),
            utmCampaign: order.utmCampaign,
            utmId: order.utmId,
            courierConsignmentId: order.courierConsignmentId,
        })), campaigns.map((row) => ({
            campaignId: row.campaignId,
            campaignName: row.campaignName,
            adAccountId: row.advertiserId,
            status: row.status,
            dailyBudget: row.dailyBudget,
            spend: row.spend,
            purchases: row.purchases,
        }))).map((row) => ({
            ...row,
            advertiserId: row.adAccountId,
        }));
    }
    async campaignTotals(organizationId, from, to, advertiserIds, objectives) {
        const grouped = await this.prisma.tikTokAdsInsight.groupBy({
            by: ['objectId'],
            where: {
                organizationId,
                level: 'campaign',
                date: { gte: from, lte: to },
                ...(advertiserIds.length ? { advertiserId: { in: advertiserIds } } : {}),
                ...(objectives.length ? { objective: { in: objectives } } : {}),
            },
            _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
        });
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.tikTokAdsInsight.findMany({
                where: { organizationId, level: 'campaign', objectId: { in: ids } },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    advertiserId: true,
                    status: true,
                    objective: true,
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
                advertiserId: meta?.advertiserId ?? '',
                status: meta?.status ?? null,
                objective: meta?.objective ?? '',
                dailyBudget: meta?.dailyBudget == null || Number(meta.dailyBudget) <= 0 ? null : Number(meta.dailyBudget),
                spend: num(row._sum.spend),
                impressions: row._sum.impressions ?? 0,
                clicks: row._sum.clicks ?? 0,
                purchases: row._sum.purchases ?? 0,
                purchaseValue: num(row._sum.purchaseValue),
            });
        }
        const missing = [...out.values()].filter((row) => row.dailyBudget == null).map((row) => row.campaignId);
        const sums = await this.adgroupBudgetSums(organizationId, missing);
        for (const [campaignId, sum] of sums) {
            const row = out.get(campaignId);
            if (row && row.dailyBudget == null)
                row.dailyBudget = sum;
        }
        return out;
    }
    async adgroupBudgetSums(organizationId, campaignIds) {
        const sums = new Map();
        for (let index = 0; index < campaignIds.length; index += 200) {
            const rows = await this.prisma.tikTokAdsInsight.findMany({
                where: {
                    organizationId,
                    level: 'adgroup',
                    campaignId: { in: campaignIds.slice(index, index + 200) },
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
    async listObjectives(organizationId) {
        const rows = await this.prisma.tikTokAdsInsight.groupBy({
            by: ['objective'],
            where: { organizationId, objective: { not: '' } },
            orderBy: { objective: 'asc' },
            take: 50,
        });
        return rows.map((row) => row.objective);
    }
    async accountOptions(organizationId, saved, names) {
        const found = await this.prisma.tikTokAdsInsight.findMany({
            where: { organizationId },
            distinct: ['advertiserId'],
            select: { advertiserId: true },
            take: 20,
        });
        const ids = [...new Set([...saved, ...found.map((row) => row.advertiserId)])];
        return ids.map((id) => ({
            id,
            name: names[id] || (id === types_1.TIKTOK_SAMPLE_ADVERTISER_ID ? 'Sample shop (local)' : id),
        }));
    }
    loadOrders(organizationId, from, to, districts) {
        return this.prisma.order.findMany({
            where: {
                organizationId,
                deletedAt: null,
                orderDate: {
                    gte: new Date(`${from}T00:00:00+06:00`),
                    lte: new Date(`${to}T23:59:59.999+06:00`),
                },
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
    async syncAdvertiser(organizationId, advertiserId, token, from, to) {
        const account = await this.advertiserName(advertiserId, token);
        const meta = await this.fetchObjectMeta(advertiserId, token);
        let rows = 0;
        for (const level of LEVELS) {
            const insights = await this.fetchReport(advertiserId, level, from, to, token);
            rows += await this.upsertInsights(organizationId, advertiserId, level, insights, meta);
        }
        return { name: account.name, rows };
    }
    async fetchObjectMeta(advertiserId, token) {
        const status = {
            campaign: new Map(),
            adgroup: new Map(),
            ad: new Map(),
        };
        const budget = new Map();
        const objective = new Map();
        const names = {
            campaign: new Map(),
            adgroup: new Map(),
            ad: new Map(),
        };
        const parents = new Map();
        const campaigns = await this.collectList(advertiserId, 'campaign/get/', token);
        for (const row of campaigns) {
            const id = text(row['campaign_id']);
            if (!id)
                continue;
            names.campaign.set(id, text(row['campaign_name']) || id);
            status.campaign.set(id, tiktokStatus(text(row['operation_status'])));
            const goal = text(row['objective_type']);
            if (goal)
                objective.set(id, goal.slice(0, 80));
            if (text(row['budget_mode']) === 'BUDGET_MODE_DAY') {
                const amount = Number(row['budget']);
                if (amount > 0)
                    budget.set(id, amount);
            }
        }
        const groups = await this.collectList(advertiserId, 'adgroup/get/', token);
        for (const row of groups) {
            const id = text(row['adgroup_id']);
            if (!id)
                continue;
            names.adgroup.set(id, text(row['adgroup_name']) || id);
            status.adgroup.set(id, tiktokStatus(text(row['operation_status'])));
            const campaignId = text(row['campaign_id']);
            parents.set(id, {
                campaignId: campaignId || undefined,
                campaignName: campaignId ? names.campaign.get(campaignId) : undefined,
            });
            if (text(row['budget_mode']) === 'BUDGET_MODE_DAY') {
                const amount = Number(row['budget']);
                if (amount > 0)
                    budget.set(id, amount);
            }
        }
        const ads = await this.collectList(advertiserId, 'ad/get/', token);
        for (const row of ads) {
            const id = text(row['ad_id']);
            if (!id)
                continue;
            names.ad.set(id, text(row['ad_name']) || id);
            status.ad.set(id, tiktokStatus(text(row['operation_status'])));
            const adgroupId = text(row['adgroup_id']);
            const campaignId = text(row['campaign_id']);
            const parent = adgroupId ? parents.get(adgroupId) : undefined;
            parents.set(id, {
                campaignId: campaignId || parent?.campaignId,
                campaignName: (campaignId && names.campaign.get(campaignId)) || parent?.campaignName,
                adgroupId: adgroupId || undefined,
                adgroupName: adgroupId ? names.adgroup.get(adgroupId) : undefined,
            });
        }
        return { status, budget, objective, names, parents };
    }
    async fetchReport(advertiserId, level, from, to, token) {
        const dataLevel = level === 'campaign' ? 'AUCTION_CAMPAIGN' : level === 'adgroup' ? 'AUCTION_ADGROUP' : 'AUCTION_AD';
        const idField = level === 'campaign' ? 'campaign_id' : level === 'adgroup' ? 'adgroup_id' : 'ad_id';
        const metrics = [
            'spend',
            'impressions',
            'clicks',
            'reach',
            'complete_payment',
            'total_complete_payment',
            level === 'campaign' ? 'campaign_name' : level === 'adgroup' ? 'adgroup_name' : 'ad_name',
            ...(level !== 'campaign' ? ['campaign_id', 'campaign_name'] : []),
            ...(level === 'ad' ? ['adgroup_id', 'adgroup_name'] : []),
        ];
        const rows = [];
        for (let page = 1; page <= 20; page += 1) {
            const body = await this.getJson(`${API}/report/integrated/get/`, token, {
                advertiser_id: advertiserId,
                service_type: 'AUCTION',
                report_type: 'BASIC',
                data_level: dataLevel,
                dimensions: JSON.stringify([idField, 'stat_time_day']),
                metrics: JSON.stringify(metrics),
                start_date: from,
                end_date: to,
                page: String(page),
                page_size: '100',
            });
            const list = (body.data?.list ?? []);
            for (const item of list) {
                const dimensions = item.dimensions ?? {};
                const values = item.metrics ?? {};
                const objectId = text(dimensions[idField]);
                const date = text(dimensions['stat_time_day']).slice(0, 10);
                if (!objectId || !/^\d{4}-\d{2}-\d{2}$/.test(date))
                    continue;
                rows.push({
                    objectId,
                    objectName: text(values[level === 'campaign' ? 'campaign_name' : level === 'adgroup' ? 'adgroup_name' : 'ad_name']) ||
                        objectId,
                    campaignId: text(values['campaign_id']) || (level === 'campaign' ? objectId : null),
                    campaignName: text(values['campaign_name']) || (level === 'campaign' ? text(values['campaign_name']) : null),
                    adgroupId: text(values['adgroup_id']) || (level === 'adgroup' ? objectId : null),
                    adgroupName: text(values['adgroup_name']) || null,
                    date,
                    spend: Number(values['spend']) || 0,
                    impressions: int(values['impressions']),
                    clicks: int(values['clicks']),
                    reach: int(values['reach']),
                    purchases: int(values['complete_payment']),
                    purchaseValue: Number(values['total_complete_payment']) || 0,
                });
            }
            const total = Number(body.data?.page_info?.total_page ?? 1);
            if (page >= total || list.length === 0)
                break;
        }
        return rows;
    }
    async upsertInsights(organizationId, advertiserId, level, rows, meta) {
        let saved = 0;
        for (const row of rows) {
            const parent = meta.parents.get(row.objectId);
            const campaignId = row.campaignId || parent?.campaignId || (level === 'campaign' ? row.objectId : null);
            const data = {
                objectName: (meta.names[level].get(row.objectId) || row.objectName).slice(0, 300),
                campaignId,
                campaignName: (row.campaignName || parent?.campaignName || (campaignId ? meta.names.campaign.get(campaignId) : null) || null)?.slice(0, 300) ?? null,
                adgroupId: row.adgroupId || parent?.adgroupId || (level === 'adgroup' ? row.objectId : null),
                adgroupName: (row.adgroupName || parent?.adgroupName || null)?.slice(0, 300) ?? null,
                status: meta.status[level].get(row.objectId) ?? null,
                objective: (campaignId && meta.objective.get(campaignId)) || '',
                dailyBudget: level !== 'ad' && meta.budget.has(row.objectId) ? new client_1.Prisma.Decimal(meta.budget.get(row.objectId)) : null,
                spend: new client_1.Prisma.Decimal(row.spend),
                impressions: row.impressions,
                clicks: row.clicks,
                reach: row.reach,
                purchases: row.purchases,
                purchaseValue: new client_1.Prisma.Decimal(row.purchaseValue),
            };
            await this.prisma.tikTokAdsInsight.upsert({
                where: {
                    organizationId_level_objectId_date: {
                        organizationId,
                        level,
                        objectId: row.objectId,
                        date: row.date,
                    },
                },
                create: { organizationId, advertiserId, level, objectId: row.objectId, date: row.date, ...data },
                update: { advertiserId, ...data },
            });
            saved += 1;
        }
        return saved;
    }
    async collectList(advertiserId, path, token) {
        const rows = [];
        for (let page = 1; page <= 20; page += 1) {
            const body = await this.getJson(`${API}/${path}`, token, {
                advertiser_id: advertiserId,
                page: String(page),
                page_size: '100',
            });
            const list = (body.data?.list ?? []);
            rows.push(...list);
            const total = Number(body.data?.page_info?.total_page ?? 1);
            if (page >= total || list.length === 0)
                break;
        }
        return rows;
    }
    async advertiserName(advertiserId, token) {
        const body = await this.getJson(`${API}/advertiser/info/`, token, {
            advertiser_ids: JSON.stringify([advertiserId]),
        });
        const list = (body.data?.list ?? []);
        const name = text(list[0]?.['name'] ?? list[0]?.['advertiser_name']) || advertiserId;
        return { name };
    }
    async getJson(url, token, query) {
        const target = new URL(url);
        for (const [key, value] of Object.entries(query))
            target.searchParams.set(key, value);
        let last = 'TikTok did not respond';
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
            try {
                const response = await fetch(target, {
                    headers: { 'Access-Token': token },
                    signal: controller.signal,
                });
                const body = (await response.json());
                if (body.code && body.code !== 0) {
                    throw new common_1.BadRequestException(body.message || 'TikTok rejected the request');
                }
                if (!response.ok)
                    throw new common_1.BadRequestException(body.message || 'TikTok request failed');
                return body;
            }
            catch (error) {
                if (error instanceof common_1.BadRequestException)
                    throw error;
                last = error instanceof Error ? error.message : 'TikTok did not respond';
                await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
            }
            finally {
                clearTimeout(timer);
            }
        }
        throw new common_1.BadRequestException(last);
    }
    toSettings(row) {
        const names = (row?.accountNames ?? {});
        return {
            enabled: row?.enabled ?? false,
            advertiserIds: (row?.advertiserIds ?? []).filter((id) => id !== types_1.TIKTOK_SAMPLE_ADVERTISER_ID),
            accountNames: names,
            hasAccessToken: Boolean(row?.accessTokenEnc),
            currency: this.currencyOf(row?.currency),
            lastTestedAt: row?.lastTestedAt?.toISOString() ?? null,
            lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
            lastError: row?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
        };
    }
    currencyOf(value) {
        return value === 'BDT' ? 'BDT' : 'USD';
    }
    async requireReady(organizationId, mustBeEnabled) {
        const row = await this.prisma.tikTokAdsSettings.findUnique({ where: { organizationId } });
        const ids = (row?.advertiserIds ?? []).filter((id) => id !== types_1.TIKTOK_SAMPLE_ADVERTISER_ID);
        if (!row?.accessTokenEnc || ids.length === 0) {
            throw new common_1.BadRequestException('TikTok is not set up. Add an advertiser id and token in Settings → Integrations → TikTok.');
        }
        if (mustBeEnabled && !row.enabled) {
            throw new common_1.BadRequestException('Turn TikTok on in Settings before syncing.');
        }
        return { ...row, advertiserIds: ids };
    }
    token(row) {
        try {
            const token = (0, credentials_crypto_util_1.decryptSecret)(row.accessTokenEnc).trim();
            if (!token)
                throw new Error('empty');
            return token;
        }
        catch {
            throw new common_1.BadRequestException('Saved TikTok token could not be read. Paste it again and save.');
        }
    }
    syncRange(from, to) {
        const end = to ?? (0, meta_ads_util_1.ymdInDhaka)();
        const start = from ?? (0, meta_ads_util_1.addDaysYmd)(end, -(meta_ads_util_1.META_SYNC_DAYS - 1));
        this.assertRange(start, end);
        if (end > (0, meta_ads_util_1.ymdInDhaka)())
            throw new common_1.BadRequestException('The end date cannot be in the future.');
        const span = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
        if (span > meta_ads_util_1.META_SYNC_MAX_DAYS) {
            throw new common_1.BadRequestException(`Sync up to ${meta_ads_util_1.META_SYNC_MAX_DAYS} days at a time.`);
        }
        return { from: start, to: end };
    }
    syncAccountIds(saved, requested) {
        if (!requested?.length)
            return saved;
        const allowed = new Set(saved);
        const unknown = requested.filter((id) => !allowed.has(id));
        if (unknown.length)
            throw new common_1.BadRequestException('That advertiser is not connected to this organization.');
        return requested;
    }
    assertRange(from, to) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
            throw new common_1.BadRequestException('Use a valid date range (YYYY-MM-DD).');
        }
    }
    async markError(organizationId, message) {
        await this.prisma.tikTokAdsSettings.update({
            where: { organizationId },
            data: { lastError: message.slice(0, 500) },
        });
    }
};
exports.TikTokAdsService = TikTokAdsService;
exports.TikTokAdsService = TikTokAdsService = TikTokAdsService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TikTokAdsService);
function emptyTotal() {
    return {
        campaignId: '',
        campaignName: '',
        advertiserId: '',
        status: null,
        objective: '',
        dailyBudget: null,
        spend: 0,
        impressions: 0,
        clicks: 0,
        purchases: 0,
        purchaseValue: 0,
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
function metricChange(current, previous) {
    return {
        purchases: (0, meta_ads_util_1.changePercent)(current.purchases, previous.purchases),
        costPerPurchase: (0, meta_ads_util_1.changePercent)(current.costPerPurchase, previous.costPerPurchase),
        spend: (0, meta_ads_util_1.changePercent)(current.spend, previous.spend),
        purchaseValue: (0, meta_ads_util_1.changePercent)(current.purchaseValue, previous.purchaseValue),
        roas: (0, meta_ads_util_1.changePercent)(current.roas, previous.roas),
        ctr: (0, meta_ads_util_1.changePercent)(current.ctr, previous.ctr),
        cpm: (0, meta_ads_util_1.changePercent)(current.cpm, previous.cpm),
    };
}
function salesMetrics(row) {
    return {
        orders: row.orders,
        tiktokOrders: row.metaOrders,
        courierSubmitted: row.courierSubmitted,
        courierSubmittedAmount: Math.round(row.courierSubmittedAmount * 100) / 100,
        spend: row.spend,
        costPerPurchase: (0, meta_ads_util_1.rate)(row.spend, row.courierSubmitted),
        roas: (0, meta_ads_util_1.rate)(row.courierSubmittedAmount, row.spend),
        conversion: (0, meta_ads_util_1.rate)(row.courierSubmitted, row.orders, 100),
    };
}
function emptySales() {
    return {
        orders: 0,
        tiktokOrders: 0,
        courierSubmitted: 0,
        courierSubmittedAmount: 0,
        spend: 0,
        costPerPurchase: 0,
        roas: 0,
        conversion: 0,
    };
}
const SORT_KEYS = new Set([
    'objectName',
    'status',
    'campaignName',
    'adgroupName',
    'purchases',
    'costPerPurchase',
    'spend',
    'purchaseValue',
    'roas',
    'ctr',
    'cpm',
    'dailyBudget',
]);
function compareRows(a, b, sort, desc) {
    const left = a[sort];
    const right = b[sort];
    const result = typeof left === 'string' || typeof right === 'string'
        ? String(left ?? '').localeCompare(String(right ?? ''))
        : Number(left ?? 0) - Number(right ?? 0);
    return desc ? -result : result;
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
    return String(value ?? '').trim();
}
function tiktokStatus(value) {
    if (value === 'ENABLE' || value === 'ACTIVE')
        return 'ACTIVE';
    if (value === 'DISABLE' || value === 'PAUSED')
        return 'PAUSED';
    return value ? value.slice(0, 40) : 'PAUSED';
}
