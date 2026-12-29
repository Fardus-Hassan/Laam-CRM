"use strict";
var GoogleAdsService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.GoogleAdsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const address_location_1 = require("./address-location");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const meta_ads_util_1 = require("./meta-ads.util");
const API = 'https://googleads.googleapis.com/v25';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const LEVELS = ['campaign', 'adgroup', 'ad'];
const FETCH_TIMEOUT_MS = 60_000;
let GoogleAdsService = GoogleAdsService_1 = class GoogleAdsService {
    constructor(prisma) {
        this.prisma = prisma;
        this.logger = new common_1.Logger(GoogleAdsService_1.name);
        this.syncing = new Set();
    }
    async getSettings(organizationId) {
        const row = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
        return this.toSettings(row);
    }
    async saveSettings(organizationId, input) {
        (0, meta_ads_util_1.assertNotMaskedSecret)(input.clientSecret, 'Google client secret');
        (0, meta_ads_util_1.assertNotMaskedSecret)(input.developerToken, 'Google developer token');
        (0, meta_ads_util_1.assertNotMaskedSecret)(input.refreshToken, 'Google refresh token');
        const existing = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
        const clientSecretEnc = input.clientSecret?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(input.clientSecret.trim())
            : existing?.clientSecretEnc;
        const developerTokenEnc = input.developerToken?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(input.developerToken.trim())
            : existing?.developerTokenEnc;
        const refreshTokenEnc = input.refreshToken?.trim()
            ? (0, credentials_crypto_util_1.encryptSecret)(input.refreshToken.trim())
            : existing?.refreshTokenEnc;
        const clientId = input.clientId?.trim() || existing?.clientId || null;
        const loginCustomerId = this.loginCustomerId(input.loginCustomerId ?? existing?.loginCustomerId);
        const customerIds = [...new Set(input.customerIds)];
        if (input.enabled &&
            (!clientId || !clientSecretEnc || !developerTokenEnc || !refreshTokenEnc || customerIds.length === 0)) {
            throw new common_1.BadRequestException('Add a customer id, OAuth client, developer token and refresh token before turning Google on.');
        }
        const row = await this.prisma.googleAdsSettings.upsert({
            where: { organizationId },
            create: {
                organizationId,
                enabled: input.enabled,
                customerIds,
                loginCustomerId,
                clientId,
                clientSecretEnc: clientSecretEnc ?? null,
                developerTokenEnc: developerTokenEnc ?? null,
                refreshTokenEnc: refreshTokenEnc ?? null,
                currency: input.currency,
            },
            update: {
                enabled: input.enabled,
                customerIds,
                loginCustomerId,
                currency: input.currency,
                ...(clientId ? { clientId } : {}),
                ...(input.clientSecret?.trim() ? { clientSecretEnc } : {}),
                ...(input.developerToken?.trim() ? { developerTokenEnc } : {}),
                ...(input.refreshToken?.trim() ? { refreshTokenEnc } : {}),
            },
        });
        return this.toSettings(row);
    }
    async testConnection(organizationId) {
        const row = await this.requireReady(organizationId, false);
        const token = await this.accessToken(row);
        const names = { ...(row.accountNames ?? {}) };
        const accounts = [];
        for (const id of row.customerIds) {
            if (id === types_1.GOOGLE_SAMPLE_CUSTOMER_ID)
                continue;
            const info = await this.customerInfo(id, token, row);
            this.assertCurrency(info.currency, row.currency, info.name);
            names[id] = info.name;
            accounts.push({ id, name: info.name });
        }
        await this.prisma.googleAdsSettings.update({
            where: { organizationId },
            data: { accountNames: names, lastTestedAt: new Date(), lastError: null },
        });
        return { ok: true, accounts };
    }
    async sync(organizationId, request = {}) {
        if (this.syncing.has(organizationId)) {
            throw new common_1.BadRequestException('A Google sync is already running.');
        }
        const row = await this.requireReady(organizationId, true);
        const range = this.syncRange(request.from, request.to);
        const ids = this.syncAccountIds(row.customerIds, request.customerIds);
        const token = await this.accessToken(row);
        this.syncing.add(organizationId);
        const failed = [];
        let rows = 0;
        const names = { ...(row.accountNames ?? {}) };
        try {
            for (const customerId of ids) {
                if (customerId === types_1.GOOGLE_SAMPLE_CUSTOMER_ID)
                    continue;
                try {
                    const result = await this.syncCustomer(organizationId, customerId, token, row, range.from, range.to);
                    names[customerId] = result.name;
                    rows += result.rows;
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : 'Google sync failed';
                    failed.push(`${names[customerId] || customerId}: ${message}`);
                    this.logger.warn(`Google sync ${customerId} failed: ${message}`);
                }
            }
            if (ids.length > 0 && failed.length === ids.filter((id) => id !== types_1.GOOGLE_SAMPLE_CUSTOMER_ID).length) {
                await this.markError(organizationId, failed[0] ?? 'Google sync failed');
                throw new common_1.BadRequestException(failed[0] ?? 'Google sync failed');
            }
            const syncedAt = new Date();
            await this.prisma.googleAdsSettings.update({
                where: { organizationId },
                data: {
                    accountNames: names,
                    lastSyncAt: syncedAt,
                    lastTestedAt: syncedAt,
                    lastError: failed.length ? failed.join(' ').slice(0, 500) : null,
                },
            });
            const live = ids.filter((id) => id !== types_1.GOOGLE_SAMPLE_CUSTOMER_ID);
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
        const due = await this.prisma.googleAdsSettings.findMany({
            where: {
                enabled: true,
                clientId: { not: null },
                clientSecretEnc: { not: null },
                developerTokenEnc: { not: null },
                refreshTokenEnc: { not: null },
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
                this.logger.warn(`Google sync ${row.organizationId} skipped: ${error instanceof Error ? error.message : error}`);
            }
        }
    }
    async dashboard(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
        const names = (settings?.accountNames ?? {});
        const accountIds = query.customerIds?.filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const [current, compare, objectiveOptions, accounts] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, objectives),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, objectives),
            this.listObjectives(organizationId),
            this.accountOptions(organizationId, settings?.customerIds ?? [], names),
        ]);
        const status = query.status?.trim().toUpperCase();
        const items = [...current.values()]
            .map((row) => {
            const previous = compare.get(row.campaignId) ?? emptyTotal();
            const metrics = metricsOf(row);
            const compareMetrics = metricsOf(previous);
            return {
                customerId: row.customerId,
                accountName: names[row.customerId] ?? (row.customerId === types_1.GOOGLE_SAMPLE_CUSTOMER_ID ? 'Sample account (local)' : null),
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
            connected: this.isConnected(settings),
            currency: this.currencyOf(settings?.currency),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
            sample: accounts.some((account) => account.id === types_1.GOOGLE_SAMPLE_CUSTOMER_ID),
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
        const accountIds = query.customerIds?.filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const where = {
            organizationId,
            level: query.level,
            date: { gte: query.from, lte: query.to },
            ...(accountIds.length ? { customerId: { in: accountIds } } : {}),
            ...(objectives.length ? { objective: { in: objectives } } : {}),
        };
        const grouped = await this.prisma.googleAdsInsight.groupBy({
            by: ['objectId'],
            where,
            _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
        });
        const compareGrouped = query.compareFrom && query.compareTo
            ? await this.prisma.googleAdsInsight.groupBy({
                by: ['objectId'],
                where: { ...where, date: { gte: query.compareFrom, lte: query.compareTo } },
                _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
            })
            : [];
        const compareById = new Map(compareGrouped.map((row) => [row.objectId, row]));
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.googleAdsInsight.findMany({
                where: { organizationId, level: query.level, objectId: { in: ids } },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    customerId: true,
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
        const settings = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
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
                customerId: meta?.customerId ?? '',
                accountName: meta ? names[meta.customerId] ?? null : null,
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
        const accounts = await this.accountOptions(organizationId, settings?.customerIds ?? [], names);
        return {
            from: query.from,
            to: query.to,
            level: query.level,
            total: rows.length,
            page,
            pageSize,
            totals,
            currency: this.currencyOf(settings?.currency),
            sample: accounts.some((account) => account.id === types_1.GOOGLE_SAMPLE_CUSTOMER_ID),
            connected: this.isConnected(settings),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            accounts,
            objectives: await this.listObjectives(organizationId),
            items: rows.slice((page - 1) * pageSize, page * pageSize),
        };
    }
    async realSales(organizationId, query) {
        this.assertRange(query.from, query.to);
        this.assertRange(query.compareFrom, query.compareTo);
        const settings = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
        const names = (settings?.accountNames ?? {});
        const accountIds = query.customerIds?.filter(Boolean) ?? [];
        const districts = query.districts?.map((item) => item.trim()).filter(Boolean) ?? [];
        const objectives = query.objectives?.map((item) => item.trim()).filter(Boolean) ?? [];
        const [current, compare, orders, previousOrders, objectiveOptions, accounts] = await Promise.all([
            this.campaignTotals(organizationId, query.from, query.to, accountIds, objectives),
            this.campaignTotals(organizationId, query.compareFrom, query.compareTo, accountIds, objectives),
            this.loadOrders(organizationId, query.from, query.to, districts),
            this.loadOrders(organizationId, query.compareFrom, query.compareTo, districts),
            this.listObjectives(organizationId),
            this.accountOptions(organizationId, settings?.customerIds ?? [], names),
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
                customerId: row.customerId,
                accountName: names[row.customerId] ?? null,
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
                    googleOrders: (0, meta_ads_util_1.changePercent)(metrics.googleOrders, compareMetrics.googleOrders),
                    courierSubmitted: (0, meta_ads_util_1.changePercent)(metrics.courierSubmitted, compareMetrics.courierSubmitted),
                    courierSubmittedAmount: (0, meta_ads_util_1.changePercent)(metrics.courierSubmittedAmount, compareMetrics.courierSubmittedAmount),
                    spend: (0, meta_ads_util_1.changePercent)(metrics.spend, compareMetrics.spend),
                    costPerPurchase: (0, meta_ads_util_1.changePercent)(metrics.costPerPurchase, compareMetrics.costPerPurchase),
                    roas: (0, meta_ads_util_1.changePercent)(metrics.roas, compareMetrics.roas),
                    conversion: (0, meta_ads_util_1.changePercent)(metrics.conversion, compareMetrics.conversion),
                },
            };
        })
            .filter((row) => row.orders > 0 || row.googleOrders > 0 || row.spend > 0)
            .filter((row) => !status || (row.status ?? '').toUpperCase() === status)
            .filter((row) => matchesCpr(row.costPerPurchase, query.cprOp, query.cpr))
            .sort((a, b) => b.spend - a.spend || b.orders - a.orders)
            .slice(0, 500);
        return {
            from: query.from,
            to: query.to,
            compareFrom: query.compareFrom,
            compareTo: query.compareTo,
            connected: this.isConnected(settings),
            currency: this.currencyOf(settings?.currency),
            lastSyncAt: settings?.lastSyncAt?.toISOString() ?? null,
            lastError: settings?.lastError ?? null,
            sample: accounts.some((account) => account.id === types_1.GOOGLE_SAMPLE_CUSTOMER_ID),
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
            adAccountId: row.customerId,
            status: row.status,
            dailyBudget: row.dailyBudget,
            spend: row.spend,
            purchases: row.purchases,
        }))).map((row) => ({
            ...row,
            customerId: row.adAccountId,
        }));
    }
    async campaignTotals(organizationId, from, to, customerIds, objectives) {
        const grouped = await this.prisma.googleAdsInsight.groupBy({
            by: ['objectId'],
            where: {
                organizationId,
                level: 'campaign',
                date: { gte: from, lte: to },
                ...(customerIds.length ? { customerId: { in: customerIds } } : {}),
                ...(objectives.length ? { objective: { in: objectives } } : {}),
            },
            _sum: { spend: true, impressions: true, clicks: true, purchases: true, purchaseValue: true },
        });
        const ids = grouped.map((row) => row.objectId);
        const latest = ids.length
            ? await this.prisma.googleAdsInsight.findMany({
                where: { organizationId, level: 'campaign', objectId: { in: ids } },
                orderBy: { date: 'desc' },
                distinct: ['objectId'],
                select: {
                    objectId: true,
                    objectName: true,
                    customerId: true,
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
                customerId: meta?.customerId ?? '',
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
            const rows = await this.prisma.googleAdsInsight.findMany({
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
        const rows = await this.prisma.googleAdsInsight.groupBy({
            by: ['objective'],
            where: { organizationId, objective: { not: '' } },
            orderBy: { objective: 'asc' },
            take: 50,
        });
        return rows.map((row) => row.objective);
    }
    async accountOptions(organizationId, saved, names) {
        const found = await this.prisma.googleAdsInsight.findMany({
            where: { organizationId },
            distinct: ['customerId'],
            select: { customerId: true },
            take: 20,
        });
        const ids = [...new Set([...saved, ...found.map((row) => row.customerId)])];
        return ids.map((id) => ({
            id,
            name: names[id] || (id === types_1.GOOGLE_SAMPLE_CUSTOMER_ID ? 'Sample account (local)' : id),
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
    async syncCustomer(organizationId, customerId, token, auth, from, to) {
        const account = await this.customerInfo(customerId, token, auth);
        this.assertCurrency(account.currency, auth.currency, account.name);
        const meta = emptyMeta();
        let rows = 0;
        for (const level of LEVELS) {
            const insights = await this.fetchLevel(customerId, level, from, to, token, auth, meta);
            rows += await this.upsertInsights(organizationId, customerId, level, insights, meta);
        }
        return { name: account.name, rows };
    }
    async fetchLevel(customerId, level, from, to, token, auth, meta) {
        const query = level === 'campaign'
            ? `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros, campaign_budget.period, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value, segments.date FROM campaign WHERE segments.date BETWEEN '${from}' AND '${to}' AND campaign.status != 'REMOVED'`
            : level === 'adgroup'
                ? `SELECT ad_group.id, ad_group.name, ad_group.status, campaign.id, campaign.name, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value, segments.date FROM ad_group WHERE segments.date BETWEEN '${from}' AND '${to}' AND ad_group.status != 'REMOVED'`
                : `SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.status, ad_group.id, ad_group.name, campaign.id, campaign.name, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value, segments.date FROM ad_group_ad WHERE segments.date BETWEEN '${from}' AND '${to}' AND ad_group_ad.status != 'REMOVED'`;
        const results = await this.search(customerId, token, auth, query);
        const rows = [];
        for (const item of results) {
            const campaign = record(item['campaign']);
            const group = record(item['adGroup']);
            const ad = record(record(item['adGroupAd'])['ad']);
            const adStatus = record(item['adGroupAd']);
            const metrics = record(item['metrics']);
            const budget = record(item['campaignBudget']);
            const date = text(record(item['segments'])['date']);
            const object = level === 'campaign' ? campaign : level === 'adgroup' ? group : ad;
            const objectId = text(object['id']);
            if (!objectId || !/^\d{4}-\d{2}-\d{2}$/.test(date))
                continue;
            const campaignId = text(campaign['id']) || (level === 'campaign' ? objectId : '');
            const campaignName = text(campaign['name']);
            const adgroupId = text(group['id']) || (level === 'adgroup' ? objectId : '');
            const adgroupName = text(group['name']);
            const status = googleStatus(text(level === 'ad' ? adStatus['status'] : object['status']));
            meta.status[level].set(objectId, status);
            meta.names[level].set(objectId, text(object['name']) || objectId);
            if (campaignId) {
                meta.names.campaign.set(campaignId, campaignName || meta.names.campaign.get(campaignId) || campaignId);
                const goal = text(campaign['advertisingChannelType']);
                if (goal)
                    meta.objective.set(campaignId, goal.slice(0, 80));
                if (text(budget['period']) === 'DAILY') {
                    const amount = micros(budget['amountMicros']);
                    if (amount > 0)
                        meta.budget.set(campaignId, amount);
                }
            }
            if (level !== 'campaign') {
                meta.parents.set(objectId, {
                    campaignId: campaignId || undefined,
                    campaignName: campaignName || undefined,
                    adgroupId: adgroupId || undefined,
                    adgroupName: adgroupName || undefined,
                });
            }
            rows.push({
                objectId,
                objectName: text(object['name']) || objectId,
                campaignId: campaignId || null,
                campaignName: campaignName || null,
                adgroupId: adgroupId || null,
                adgroupName: adgroupName || null,
                date,
                spend: micros(metrics['costMicros']),
                impressions: int(metrics['impressions']),
                clicks: int(metrics['clicks']),
                reach: 0,
                purchases: int(metrics['conversions']),
                purchaseValue: Math.round((Number(metrics['conversionsValue']) || 0) * 100) / 100,
            });
        }
        return rows;
    }
    async customerInfo(customerId, token, auth) {
        const results = await this.search(customerId, token, auth, 'SELECT customer.id, customer.descriptive_name, customer.currency_code FROM customer LIMIT 1');
        const customer = record(results[0]?.['customer']);
        return {
            name: text(customer['descriptiveName']) || customerId,
            currency: text(customer['currencyCode']),
        };
    }
    async search(customerId, token, auth, query) {
        const rows = [];
        let pageToken = '';
        for (let page = 0; page < 20; page += 1) {
            const body = await this.postAds(customerId, token, auth, {
                query,
                pageSize: 10000,
                ...(pageToken ? { pageToken } : {}),
            });
            rows.push(...(body.results ?? []));
            pageToken = text(body.nextPageToken);
            if (!pageToken)
                break;
        }
        return rows;
    }
    async postAds(customerId, token, auth, payload) {
        const developerToken = this.secret(auth.developerTokenEnc, 'Google developer token');
        const headers = {
            Authorization: `Bearer ${token}`,
            'developer-token': developerToken,
            'Content-Type': 'application/json',
        };
        if (auth.loginCustomerId)
            headers['login-customer-id'] = auth.loginCustomerId;
        let last = 'Google Ads did not respond';
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
            try {
                const response = await fetch(`${API}/customers/${customerId}/googleAds:search`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(payload),
                    signal: controller.signal,
                });
                const body = (await response.json());
                if (body.error?.message || !response.ok) {
                    throw new common_1.BadRequestException(body.error?.message || 'Google Ads rejected the request');
                }
                return body;
            }
            catch (error) {
                if (error instanceof common_1.BadRequestException)
                    throw error;
                last = error instanceof Error ? error.message : 'Google Ads did not respond';
                await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
            }
            finally {
                clearTimeout(timer);
            }
        }
        throw new common_1.BadRequestException(last);
    }
    async upsertInsights(organizationId, customerId, level, rows, meta) {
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
            await this.prisma.googleAdsInsight.upsert({
                where: {
                    organizationId_level_objectId_date: {
                        organizationId,
                        level,
                        objectId: row.objectId,
                        date: row.date,
                    },
                },
                create: { organizationId, customerId, level, objectId: row.objectId, date: row.date, ...data },
                update: { customerId, ...data },
            });
            saved += 1;
        }
        return saved;
    }
    toSettings(row) {
        const names = (row?.accountNames ?? {});
        return {
            enabled: row?.enabled ?? false,
            customerIds: (row?.customerIds ?? []).filter((id) => id !== types_1.GOOGLE_SAMPLE_CUSTOMER_ID),
            loginCustomerId: row?.loginCustomerId ?? null,
            clientId: row?.clientId ?? null,
            accountNames: names,
            hasClientSecret: Boolean(row?.clientSecretEnc),
            hasDeveloperToken: Boolean(row?.developerTokenEnc),
            hasRefreshToken: Boolean(row?.refreshTokenEnc),
            currency: this.currencyOf(row?.currency),
            lastTestedAt: row?.lastTestedAt?.toISOString() ?? null,
            lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
            lastError: row?.lastError ?? null,
            syncDays: meta_ads_util_1.META_SYNC_DAYS,
        };
    }
    isConnected(row) {
        return Boolean(row?.enabled &&
            row.clientId &&
            row.clientSecretEnc &&
            row.developerTokenEnc &&
            row.refreshTokenEnc &&
            row.customerIds.length);
    }
    async requireReady(organizationId, mustBeEnabled) {
        const row = await this.prisma.googleAdsSettings.findUnique({ where: { organizationId } });
        const ids = (row?.customerIds ?? []).filter((id) => id !== types_1.GOOGLE_SAMPLE_CUSTOMER_ID);
        if (!row?.clientId || !row.clientSecretEnc || !row.developerTokenEnc || !row.refreshTokenEnc || ids.length === 0) {
            throw new common_1.BadRequestException('Google is not set up. Add a customer id, OAuth client, developer token and refresh token in Settings → Integrations → Google.');
        }
        if (mustBeEnabled && !row.enabled) {
            throw new common_1.BadRequestException('Turn Google on in Settings before syncing.');
        }
        return {
            ...row,
            clientId: row.clientId,
            customerIds: ids,
            currency: this.currencyOf(row.currency),
        };
    }
    async accessToken(row) {
        const body = new URLSearchParams({
            client_id: row.clientId,
            client_secret: this.secret(row.clientSecretEnc, 'Google client secret'),
            refresh_token: this.secret(row.refreshTokenEnc, 'Google refresh token'),
            grant_type: 'refresh_token',
        });
        const response = await fetch(TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body,
        });
        const payload = (await response.json());
        if (!response.ok || !payload.access_token) {
            if (payload.error === 'invalid_grant') {
                throw new common_1.BadRequestException('Google refresh token expired. Generate a new one and save it.');
            }
            throw new common_1.BadRequestException(payload.error_description || 'Google could not refresh the token');
        }
        return payload.access_token;
    }
    secret(encrypted, label) {
        try {
            const value = (0, credentials_crypto_util_1.decryptSecret)(encrypted).trim();
            if (!value)
                throw new Error('empty');
            return value;
        }
        catch {
            throw new common_1.BadRequestException(`Saved ${label} could not be read. Paste it again and save.`);
        }
    }
    loginCustomerId(value) {
        const digits = (value ?? '').replace(/-/g, '').trim();
        if (!digits)
            return null;
        if (!/^\d{6,12}$/.test(digits)) {
            throw new common_1.BadRequestException('Login customer id must be the manager account number, digits only.');
        }
        return digits;
    }
    assertCurrency(accountCurrency, selected, name) {
        if (accountCurrency === 'USD' || accountCurrency === 'BDT') {
            if (accountCurrency !== selected) {
                throw new common_1.BadRequestException(`${name} is ${accountCurrency}. Set Account currency to ${accountCurrency === 'BDT' ? 'Taka' : 'US dollar'}.`);
            }
            return;
        }
        if (accountCurrency) {
            throw new common_1.BadRequestException(`${name} uses ${accountCurrency}. The CRM supports US dollar and taka.`);
        }
    }
    currencyOf(value) {
        return value === 'BDT' ? 'BDT' : 'USD';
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
            throw new common_1.BadRequestException('That customer is not connected to this organization.');
        return requested;
    }
    assertRange(from, to) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
            throw new common_1.BadRequestException('Use a valid date range (YYYY-MM-DD).');
        }
    }
    async markError(organizationId, message) {
        await this.prisma.googleAdsSettings.update({
            where: { organizationId },
            data: { lastError: message.slice(0, 500) },
        });
    }
};
exports.GoogleAdsService = GoogleAdsService;
exports.GoogleAdsService = GoogleAdsService = GoogleAdsService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], GoogleAdsService);
function emptyTotal() {
    return {
        campaignId: '',
        campaignName: '',
        customerId: '',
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
        googleOrders: row.metaOrders,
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
        googleOrders: 0,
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
function googleStatus(value) {
    if (value === 'ENABLED' || value === 'ENABLE' || value === 'ACTIVE')
        return 'ACTIVE';
    if (value === 'PAUSED' || value === 'DISABLE')
        return 'PAUSED';
    return value ? value.slice(0, 40) : 'PAUSED';
}
function emptyMeta() {
    return {
        status: { campaign: new Map(), adgroup: new Map(), ad: new Map() },
        budget: new Map(),
        objective: new Map(),
        names: { campaign: new Map(), adgroup: new Map(), ad: new Map() },
        parents: new Map(),
    };
}
function record(value) {
    return value && typeof value === 'object' ? value : {};
}
function micros(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0)
        return 0;
    return Math.round((amount / 1_000_000) * 100) / 100;
}
