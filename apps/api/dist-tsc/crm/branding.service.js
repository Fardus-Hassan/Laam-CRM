"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BrandingService = exports.DEFAULT_BRAND_COLORS = void 0;
const tslib_1 = require("tslib");
const node_path_1 = require("node:path");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("./notifications.service");
const object_storage_service_1 = require("./object-storage.service");
exports.DEFAULT_BRAND_COLORS = {
    primary: '#127A3B',
    primaryDark: '#0B4D2A',
    accent: '#FFD700',
    sidebarBgLight: '#FFFFFF',
    sidebarBgDark: '#0B4D2A',
    sidebarActiveBg: '#8CC63F',
    sidebarActiveFg: '#FFFFFF',
    sidebarFg: '#F6F9F6',
    surfaceLight: '#F6F9F6',
    surfaceDark: '#1E1E1E',
};
const DEFAULT_LOGOS = {
    light: '/images/brand/white-mode-logo.png',
    dark: '/images/brand/logo.png',
    favicon: '/images/brand/favicon.png',
};
function asBranding(value) {
    if (!value || typeof value !== 'object') {
        return {};
    }
    const raw = value;
    const logos = raw.logos
        ? {
            ...(raw.logos.light?.trim() ? { light: raw.logos.light.trim() } : {}),
            ...(raw.logos.dark?.trim() ? { dark: raw.logos.dark.trim() } : {}),
            ...(raw.logos.favicon?.trim() ? { favicon: raw.logos.favicon.trim() } : {}),
        }
        : undefined;
    let sidebarNavOrder = raw.sidebarNavOrder ?? undefined;
    if (sidebarNavOrder &&
        (!Array.isArray(sidebarNavOrder.groupIds) ||
            typeof sidebarNavOrder.itemIdsByGroup !== 'object' ||
            sidebarNavOrder.itemIdsByGroup === null)) {
        sidebarNavOrder = undefined;
    }
    let sidebarNavLayout = raw.sidebarNavLayout ?? undefined;
    if (sidebarNavLayout &&
        (sidebarNavLayout.version !== 1 ||
            !Array.isArray(sidebarNavLayout.sections) ||
            !Array.isArray(sidebarNavLayout.folders) ||
            typeof sidebarNavLayout.childrenByFolderId !== 'object' ||
            sidebarNavLayout.childrenByFolderId === null)) {
        sidebarNavLayout = undefined;
    }
    return {
        colors: (0, types_1.normalizeBrandColorInput)(raw.colors) ?? raw.colors,
        logos: logos && Object.keys(logos).length > 0 ? logos : undefined,
        ...(sidebarNavOrder ? { sidebarNavOrder } : {}),
        ...(sidebarNavLayout ? { sidebarNavLayout } : {}),
    };
}
function mergeColors(partial) {
    return {
        ...exports.DEFAULT_BRAND_COLORS,
        ...((0, types_1.normalizeBrandColorInput)(partial) ?? partial ?? {}),
    };
}
let BrandingService = class BrandingService {
    constructor(prisma, notifications, storage) {
        this.prisma = prisma;
        this.notifications = notifications;
        this.storage = storage;
    }
    resolvePublicBrand(input) {
        const branding = asBranding(input.branding);
        return {
            name: input.name,
            slug: input.slug,
            colors: mergeColors(branding.colors),
            logos: {
                light: branding.logos?.light || (input.slug === 'platform' ? DEFAULT_LOGOS.light : undefined),
                dark: branding.logos?.dark || (input.slug === 'platform' ? DEFAULT_LOGOS.dark : undefined),
                favicon: branding.logos?.favicon || (input.slug === 'platform' ? DEFAULT_LOGOS.favicon : undefined),
            },
        };
    }
    async getPublicBySlug(slug) {
        const row = await this.prisma.organization.findUnique({
            where: { slug: slug.trim().toLowerCase() },
        });
        if (!row || row.slug === 'platform') {
            throw new common_1.NotFoundException('Tenant not found');
        }
        if (row.status === 'suspended') {
            throw new common_1.ForbiddenException({
                code: 'ORG_SUSPENDED',
                message: 'This company account is suspended',
            });
        }
        return this.resolvePublicBrand({
            name: row.name,
            slug: row.slug,
            branding: row.branding,
        });
    }
    async getForOrganization(organizationId) {
        const row = await this.prisma.organization.findFirst({
            where: { id: organizationId },
        });
        if (!row) {
            throw new common_1.NotFoundException('Organization not found');
        }
        const branding = asBranding(row.branding);
        return {
            ...this.resolvePublicBrand({
                name: row.name,
                slug: row.slug,
                branding: row.branding,
            }),
            ...(branding.sidebarNavOrder
                ? { sidebarNavOrder: branding.sidebarNavOrder }
                : {}),
            ...(branding.sidebarNavLayout
                ? { sidebarNavLayout: branding.sidebarNavLayout }
                : {}),
        };
    }
    async getPlatformBrand() {
        const row = await this.prisma.organization.findUnique({
            where: { slug: 'platform' },
        });
        if (!row) {
            throw new common_1.NotFoundException('Platform organization not found');
        }
        const branding = asBranding(row.branding);
        return {
            ...this.resolvePublicBrand({
                name: row.name || 'Laam',
                slug: 'platform',
                branding: row.branding,
            }),
            ...(branding.sidebarNavOrder
                ? { sidebarNavOrder: branding.sidebarNavOrder }
                : {}),
            ...(branding.sidebarNavLayout
                ? { sidebarNavLayout: branding.sidebarNavLayout }
                : {}),
        };
    }
    async getPlatformOrganizationId() {
        const row = await this.prisma.organization.findUnique({
            where: { slug: 'platform' },
            select: { id: true },
        });
        if (!row) {
            throw new common_1.NotFoundException('Platform organization not found');
        }
        return row.id;
    }
    async updateBranding(organizationId, patch) {
        const row = await this.prisma.organization.findFirst({
            where: { id: organizationId },
        });
        if (!row) {
            throw new common_1.NotFoundException('Organization not found');
        }
        const current = asBranding(row.branding);
        const nextLogos = {
            ...current.logos,
            ...patch.logos,
        };
        if (patch.logos?.light === '') {
            delete nextLogos.light;
        }
        if (patch.logos?.dark === '') {
            delete nextLogos.dark;
        }
        if (patch.logos?.favicon === '') {
            delete nextLogos.favicon;
        }
        const next = {
            colors: {
                ...current.colors,
                ...patch.colors,
            },
            logos: nextLogos,
        };
        if (patch.sidebarNavOrder === null) {
            // cleared — leave undefined
        }
        else if (patch.sidebarNavOrder !== undefined) {
            next.sidebarNavOrder = patch.sidebarNavOrder;
        }
        else if (current.sidebarNavOrder) {
            next.sidebarNavOrder = current.sidebarNavOrder;
        }
        if (patch.sidebarNavLayout === null) {
            // cleared — leave undefined (client falls back to PDF default)
        }
        else if (patch.sidebarNavLayout !== undefined) {
            next.sidebarNavLayout = patch.sidebarNavLayout;
        }
        else if (current.sidebarNavLayout) {
            next.sidebarNavLayout = current.sidebarNavLayout;
        }
        const updated = await this.prisma.organization.update({
            where: { id: organizationId },
            data: { branding: next },
        });
        if (updated.slug !== 'platform') {
            void this.notifications
                .notifyUsersWithPermission({
                organizationId,
                type: 'system',
                title: 'Brand settings updated',
                body: `${updated.name} brand colors or logos were changed.`,
                href: '/dashboard/settings/brand',
            })
                .catch(() => undefined);
        }
        const branding = asBranding(updated.branding);
        return {
            ...this.resolvePublicBrand({
                name: updated.name,
                slug: updated.slug,
                branding: updated.branding,
            }),
            ...(branding.sidebarNavOrder
                ? { sidebarNavOrder: branding.sidebarNavOrder }
                : {}),
            ...(branding.sidebarNavLayout
                ? { sidebarNavLayout: branding.sidebarNavLayout }
                : {}),
        };
    }
    async uploadLogo(organizationId, variant, file) {
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('Logo file is required');
        }
        if (!file.mimetype.startsWith('image/')) {
            throw new common_1.BadRequestException('Only image uploads are allowed');
        }
        if (file.size > 2 * 1024 * 1024) {
            throw new common_1.BadRequestException('Logo must be 2MB or smaller');
        }
        const row = await this.prisma.organization.findFirst({
            where: { id: organizationId },
        });
        if (!row) {
            throw new common_1.NotFoundException('Organization not found');
        }
        const ext = (0, node_path_1.extname)(file.originalname).toLowerCase() || '.png';
        const allowed = variant === 'favicon'
            ? ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico']
            : ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'];
        if (!allowed.includes(ext)) {
            throw new common_1.BadRequestException('Only png, jpg, webp, gif, svg or ico images are allowed');
        }
        const stored = await this.storage.uploadBrandingLogo(organizationId, variant, {
            ...file,
            originalname: `${variant}${ext}`,
        });
        return this.updateBranding(organizationId, {
            logos: { [variant]: stored.url },
        });
    }
    brandingForSession(branding) {
        const parsed = asBranding(branding);
        if (!parsed.colors &&
            !parsed.logos?.light &&
            !parsed.logos?.dark &&
            !parsed.logos?.favicon) {
            return undefined;
        }
        return {
            colors: parsed.colors,
            logos: parsed.logos,
        };
    }
};
exports.BrandingService = BrandingService;
exports.BrandingService = BrandingService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        object_storage_service_1.ObjectStorageService])
], BrandingService);
