"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CampaignsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let CampaignsService = class CampaignsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    async overview(organizationId) {
        const rows = await this.prisma.campaign.findMany({
            where: { organizationId },
            orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
        });
        const names = rows.map((r) => r.name);
        const nameKeys = names.map((n) => n.trim().toLowerCase());
        const [spends, orders, leads] = await Promise.all([
            this.prisma.marketingSpend.findMany({
                where: { organizationId },
                select: { campaignName: true, spendBdt: true },
            }),
            this.prisma.order.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { notIn: ['cancelled', 'incomplete'] },
                    ...(names.length
                        ? {
                            OR: names.map((n) => ({
                                utmCampaign: { equals: n, mode: 'insensitive' },
                            })),
                        }
                        : { id: '__none__' }),
                },
                select: {
                    utmCampaign: true,
                    amount: true,
                    status: true,
                },
            }),
            this.prisma.lead.findMany({
                where: {
                    organizationId,
                    ...(names.length
                        ? {
                            OR: names.map((n) => ({
                                campaignName: { equals: n, mode: 'insensitive' },
                            })),
                        }
                        : { id: '__none__' }),
                },
                select: { campaignName: true },
            }),
        ]);
        const spendByName = new Map();
        for (const s of spends) {
            const key = s.campaignName.trim().toLowerCase();
            spendByName.set(key, (spendByName.get(key) ?? 0) + s.spendBdt);
        }
        const metricsByName = new Map();
        for (const key of nameKeys) {
            metricsByName.set(key, { revenue: 0, orders: 0, leads: 0 });
        }
        for (const o of orders) {
            const key = o.utmCampaign?.trim().toLowerCase();
            if (!key || !metricsByName.has(key))
                continue;
            const m = metricsByName.get(key);
            m.orders += 1;
            m.revenue += o.amount || 0;
        }
        for (const l of leads) {
            const key = l.campaignName?.trim().toLowerCase();
            if (!key || !metricsByName.has(key))
                continue;
            metricsByName.get(key).leads += 1;
        }
        const campaigns = rows.map((row) => this.toCampaign(row, spendByName.get(row.name.trim().toLowerCase()) ?? 0, metricsByName.get(row.name.trim().toLowerCase()) ?? {
            revenue: 0,
            orders: 0,
            leads: 0,
        }));
        const totalSpendBdt = campaigns.reduce((s, c) => s + c.spendBdt, 0);
        const totalRevenueBdt = campaigns.reduce((s, c) => s + c.revenueBdt, 0);
        const totalLeads = campaigns.reduce((s, c) => s + c.leads, 0);
        const landingPages = rows
            .filter((r) => r.landingPageUrl?.trim())
            .map((r) => {
            const m = metricsByName.get(r.name.trim().toLowerCase());
            const conversions = m?.orders ?? 0;
            return {
                id: r.id,
                name: r.landingPageName?.trim() || r.name,
                url: r.landingPageUrl.trim(),
                visits: 0,
                conversions,
                conversionRate: 0,
            };
        });
        return {
            campaigns,
            totalSpendBdt,
            totalRevenueBdt,
            avgRoas: totalSpendBdt > 0
                ? Math.round((totalRevenueBdt / totalSpendBdt) * 100) / 100
                : 0,
            totalLeads,
            landingPages,
        };
    }
    async list(organizationId) {
        const overview = await this.overview(organizationId);
        return overview.campaigns;
    }
    async getById(organizationId, id) {
        const row = await this.prisma.campaign.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Campaign not found');
        const overview = await this.overview(organizationId);
        const found = overview.campaigns.find((c) => c.id === id);
        if (!found)
            throw new common_1.NotFoundException('Campaign not found');
        return found;
    }
    async create(organizationId, input) {
        const name = input.name?.trim();
        if (!name)
            throw new common_1.BadRequestException('Name is required');
        const existing = await this.prisma.campaign.findFirst({
            where: { organizationId, name: { equals: name, mode: 'insensitive' } },
        });
        if (existing) {
            throw new common_1.ConflictException('A campaign with this name already exists');
        }
        const startDate = this.parseDateOnly(input.startDate) ?? this.todayDateOnly();
        const row = await this.prisma.campaign.create({
            data: {
                organizationId,
                name,
                status: input.status ?? 'active',
                platform: input.platform ?? 'facebook',
                budgetBdt: input.budgetBdt ?? 0,
                startDate,
                endDate: this.parseDateOnly(input.endDate ?? undefined),
                notes: input.notes?.trim() || null,
                landingPageName: input.landingPageName?.trim() || null,
                landingPageUrl: input.landingPageUrl?.trim() || null,
            },
        });
        return this.toCampaign(row, 0, { revenue: 0, orders: 0, leads: 0 });
    }
    async update(organizationId, id, patch) {
        const existing = await this.prisma.campaign.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Campaign not found');
        const data = {};
        if (patch.name !== undefined) {
            const name = patch.name.trim();
            if (!name)
                throw new common_1.BadRequestException('Name cannot be empty');
            const clash = await this.prisma.campaign.findFirst({
                where: {
                    organizationId,
                    id: { not: id },
                    name: { equals: name, mode: 'insensitive' },
                },
            });
            if (clash) {
                throw new common_1.ConflictException('A campaign with this name already exists');
            }
            data.name = name;
        }
        if (patch.status !== undefined)
            data.status = patch.status;
        if (patch.platform !== undefined)
            data.platform = patch.platform;
        if (patch.budgetBdt !== undefined) {
            if (patch.budgetBdt < 0)
                throw new common_1.BadRequestException('Budget cannot be negative');
            data.budgetBdt = patch.budgetBdt;
        }
        if (patch.startDate !== undefined) {
            data.startDate = this.parseDateOnly(patch.startDate) ?? existing.startDate;
        }
        if (patch.endDate !== undefined) {
            data.endDate = this.parseDateOnly(patch.endDate);
        }
        if (patch.notes !== undefined)
            data.notes = patch.notes?.trim() || null;
        if (patch.landingPageName !== undefined) {
            data.landingPageName = patch.landingPageName?.trim() || null;
        }
        if (patch.landingPageUrl !== undefined) {
            data.landingPageUrl = patch.landingPageUrl?.trim() || null;
        }
        const updated = await this.prisma.campaign.update({
            where: { id },
            data,
        });
        return this.getById(organizationId, updated.id);
    }
    async remove(organizationId, id) {
        const existing = await this.prisma.campaign.findFirst({
            where: { id, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Campaign not found');
        await this.prisma.campaign.delete({ where: { id } });
    }
    toCampaign(row, spendBdt, metrics) {
        const roas = spendBdt > 0 ? Math.round((metrics.revenue / spendBdt) * 100) / 100 : 0;
        return {
            id: row.id,
            name: row.name,
            status: row.status,
            platform: row.platform,
            spendBdt,
            budgetBdt: row.budgetBdt,
            leads: metrics.leads,
            orders: metrics.orders,
            revenueBdt: metrics.revenue,
            roas,
            startDate: this.toDateString(row.startDate),
            endDate: row.endDate ? this.toDateString(row.endDate) : undefined,
            notes: row.notes ?? undefined,
            landingPageName: row.landingPageName ?? undefined,
            landingPageUrl: row.landingPageUrl ?? undefined,
        };
    }
    parseDateOnly(value) {
        if (value === null)
            return null;
        if (!value?.trim())
            return null;
        const d = new Date(`${value.trim().slice(0, 10)}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) {
            throw new common_1.BadRequestException('Invalid date');
        }
        return d;
    }
    toDateString(d) {
        return d.toISOString().slice(0, 10);
    }
    todayDateOnly() {
        const n = new Date();
        return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
    }
};
exports.CampaignsService = CampaignsService;
exports.CampaignsService = CampaignsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CampaignsService);
