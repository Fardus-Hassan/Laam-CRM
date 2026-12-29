"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrgSettingsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const courier_integrations_service_1 = require("./courier-integrations.service");
const sms_service_1 = require("./sms.service");
const website_integrations_service_1 = require("./website-integrations.service");
const COURIER_LABELS = {
    pathao: 'Pathao Courier',
    carrybee: 'Carrybee Courier',
    steadfast: 'Steadfast Courier',
    redx: 'REDX Courier',
};
function asSettings(value) {
    if (!value || typeof value !== 'object')
        return {};
    return value;
}
function asBranding(value) {
    if (!value || typeof value !== 'object')
        return {};
    return value;
}
let OrgSettingsService = class OrgSettingsService {
    constructor(prisma, couriers, sms, websites) {
        this.prisma = prisma;
        this.couriers = couriers;
        this.sms = sms;
        this.websites = websites;
    }
    async getSetupGaps(organizationId) {
        const [pathao, carrybee, sms, stores, invitedUsers] = await Promise.all([
            this.couriers.getPathaoPublic(organizationId),
            this.couriers.getCarrybeePublic(organizationId),
            this.sms.getPublic(organizationId),
            this.websites.list(organizationId),
            this.prisma.user.count({
                where: { organizationId, status: 'invited' },
            }),
        ]);
        const items = [];
        const pathaoReady = pathao.enabled && pathao.hasCredentials;
        const carrybeeReady = carrybee.enabled && carrybee.hasCredentials;
        if (!pathaoReady && !carrybeeReady) {
            items.push({
                id: 'courier',
                title: 'No courier connected',
                detail: 'Connect Pathao or Carrybee to book parcels.',
                href: '/dashboard/settings/integrations',
            });
        }
        else {
            if (pathao.hasCredentials && !String(pathao.storeId ?? '').trim()) {
                items.push({
                    id: 'pathao_store',
                    title: 'Pathao store missing',
                    detail: 'Credentials are saved; pick a Pathao store.',
                    href: '/dashboard/settings/integrations/pathao',
                });
            }
            if (pathao.enabled && !pathao.hasCredentials) {
                items.push({
                    id: 'pathao_creds',
                    title: 'Pathao credentials missing',
                    detail: 'Pathao is on but login details are incomplete.',
                    href: '/dashboard/settings/integrations/pathao',
                });
            }
            if (carrybee.hasCredentials && !String(carrybee.storeId ?? '').trim()) {
                items.push({
                    id: 'carrybee_store',
                    title: 'Carrybee store missing',
                    detail: 'Credentials are saved; pick a Carrybee store.',
                    href: '/dashboard/settings/integrations/carrybee',
                });
            }
            if (carrybee.enabled && !carrybee.hasCredentials) {
                items.push({
                    id: 'carrybee_creds',
                    title: 'Carrybee credentials missing',
                    detail: 'Carrybee is on but login details are incomplete.',
                    href: '/dashboard/settings/integrations/carrybee',
                });
            }
        }
        if (!sms.hasCredentials) {
            items.push({
                id: 'sms',
                title: 'SMS gateway not set',
                detail: 'Status SMS will not send until a gateway is connected.',
                href: '/dashboard/settings/integrations/sms',
            });
        }
        const liveSite = stores.some((store) => store.enabled && store.hasIngestToken);
        if (!liveSite) {
            items.push({
                id: 'website',
                title: 'No website store',
                detail: 'Add a Woo/store ingest token to pull website orders.',
                href: '/dashboard/settings/integrations/websites',
            });
        }
        if (invitedUsers > 0) {
            items.push({
                id: 'invited_users',
                title: 'Pending invites',
                detail: `${invitedUsers} teammate${invitedUsers === 1 ? '' : 's'} invited, not signed in yet.`,
                href: '/dashboard/users',
            });
        }
        return {
            checked: 6,
            gapCount: items.length,
            items,
        };
    }
    async getSettings(organizationId) {
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: {
                name: true,
                slug: true,
                phone: true,
                branding: true,
                settings: true,
            },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const couriers = await this.prisma.courierIntegration.findMany({
            where: { organizationId },
            select: {
                id: true,
                provider: true,
                enabled: true,
                lastSyncAt: true,
                lastError: true,
                credentialsEnc: true,
            },
        });
        const integrations = couriers.map((row) => this.toIntegration({
            id: row.id,
            provider: row.provider,
            label: COURIER_LABELS[row.provider] ?? row.provider,
            enabled: row.enabled,
            hasCredentials: Boolean(row.credentialsEnc),
            lastAt: row.lastSyncAt,
            lastError: row.lastError,
        }));
        return {
            profile: this.toProfile(org),
            integrations,
        };
    }
    async updateProfile(organizationId, input) {
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const name = input.name?.trim();
        const slug = input.slug?.trim().toLowerCase();
        if (slug) {
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
                throw new common_1.BadRequestException('Slug must be lowercase letters, numbers, and hyphens');
            }
            if (slug === 'platform') {
                throw new common_1.BadRequestException('This slug is reserved');
            }
            const taken = await this.prisma.organization.findFirst({
                where: { slug, NOT: { id: organizationId } },
                select: { id: true },
            });
            if (taken)
                throw new common_1.ConflictException('This slug is already in use');
        }
        if (input.email && input.email.trim()) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
                throw new common_1.BadRequestException('Enter a valid email');
            }
        }
        if (input.defaultCourier?.trim()) {
            const courier = await this.prisma.courierIntegration.findFirst({
                where: {
                    organizationId,
                    provider: input.defaultCourier.trim(),
                    enabled: true,
                    credentialsEnc: { not: null },
                },
                select: { id: true },
            });
            if (!courier) {
                throw new common_1.BadRequestException('Select a connected courier, or leave default courier empty');
            }
        }
        const current = asSettings(org.settings);
        const next = {
            ...current,
            ...(input.email !== undefined ? { email: input.email.trim() } : {}),
            ...(input.address !== undefined ? { address: input.address.trim() } : {}),
            ...(input.district !== undefined ? { district: input.district.trim() } : {}),
            ...(input.website !== undefined ? { website: input.website.trim() } : {}),
            ...(input.timezone !== undefined ? { timezone: input.timezone.trim() } : {}),
            ...(input.currency !== undefined ? { currency: input.currency.trim().toUpperCase() } : {}),
            ...(input.orderPrefix !== undefined
                ? { orderPrefix: this.normalizeOrderPrefix(input.orderPrefix) }
                : {}),
            ...(input.defaultCourier !== undefined
                ? { defaultCourier: input.defaultCourier.trim() }
                : {}),
        };
        const updated = await this.prisma.organization.update({
            where: { id: organizationId },
            data: {
                ...(name ? { name } : {}),
                ...(slug ? { slug } : {}),
                ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
                settings: next,
            },
            select: {
                name: true,
                slug: true,
                phone: true,
                branding: true,
                settings: true,
            },
        });
        return this.toProfile(updated);
    }
    normalizeOrderPrefix(raw) {
        const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        return cleaned;
    }
    toProfile(org) {
        const settings = asSettings(org.settings);
        const branding = asBranding(org.branding);
        return {
            name: org.name,
            slug: org.slug,
            email: settings.email ?? '',
            phone: org.phone ?? '',
            address: settings.address ?? '',
            district: settings.district ?? '',
            logoUrl: branding.logos?.light || undefined,
            website: settings.website || undefined,
            timezone: settings.timezone ?? '',
            currency: settings.currency ?? '',
            orderPrefix: settings.orderPrefix ?? '',
            defaultCourier: settings.defaultCourier ?? '',
        };
    }
    toIntegration(input) {
        const status = !input.enabled || !input.hasCredentials
            ? 'disconnected'
            : input.lastError
                ? 'error'
                : 'connected';
        const provider = ['pathao', 'carrybee', 'steadfast', 'redx', 'facebook', 'bkash', 'nagad', 'smtp', 'woocommerce'].includes(input.provider)
            ? input.provider
            : 'smtp';
        return {
            id: input.id,
            provider,
            label: input.label,
            status,
            lastSyncAt: input.lastAt?.toISOString(),
            errorMessage: input.lastError ?? undefined,
        };
    }
};
exports.OrgSettingsService = OrgSettingsService;
exports.OrgSettingsService = OrgSettingsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        courier_integrations_service_1.CourierIntegrationsService,
        sms_service_1.SmsService,
        website_integrations_service_1.WebsiteIntegrationsService])
], OrgSettingsService);
