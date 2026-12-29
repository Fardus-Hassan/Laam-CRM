"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebsiteIntegrationsService = void 0;
const tslib_1 = require("tslib");
const crypto_1 = require("crypto");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
function asOrgSettings(value) {
    if (!value || typeof value !== 'object')
        return {};
    return value;
}
function hashToken(token) {
    return (0, crypto_1.createHash)('sha256').update(token).digest('hex');
}
function generateIngestToken() {
    return `laam_wh_${(0, crypto_1.randomBytes)(24).toString('base64url')}`;
}
function generateWebhookSecret() {
    return (0, crypto_1.randomBytes)(32).toString('hex');
}
let WebsiteIntegrationsService = class WebsiteIntegrationsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId)
            throw new common_1.BadRequestException('Organization required');
    }
    async list(organizationId) {
        const rows = await this.prisma.websiteStore.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'asc' },
        });
        return rows.map((row) => this.toPublic(row));
    }
    async get(organizationId, id) {
        const row = await this.prisma.websiteStore.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Website store not found');
        return this.toPublic(row);
    }
    async create(organizationId, payload) {
        const slug = payload.slug.trim().toLowerCase();
        const existing = await this.prisma.websiteStore.findUnique({
            where: { organizationId_slug: { organizationId, slug } },
        });
        if (existing)
            throw new common_1.BadRequestException(`Slug "${slug}" already exists`);
        const ingestToken = generateIngestToken();
        const secrets = {};
        if (payload.wooConsumerKey?.trim())
            secrets.wooConsumerKey = payload.wooConsumerKey.trim();
        if (payload.wooConsumerSecret?.trim()) {
            secrets.wooConsumerSecret = payload.wooConsumerSecret.trim();
        }
        let revealedWebhookSecret;
        if (payload.platform === 'woocommerce') {
            revealedWebhookSecret =
                payload.wooWebhookSecret?.trim() || generateWebhookSecret();
            secrets.wooWebhookSecret = revealedWebhookSecret;
        }
        else if (payload.wooWebhookSecret?.trim()) {
            secrets.wooWebhookSecret = payload.wooWebhookSecret.trim();
            revealedWebhookSecret = secrets.wooWebhookSecret;
        }
        const row = await this.prisma.websiteStore.create({
            data: {
                organizationId,
                name: payload.name.trim(),
                slug,
                platform: payload.platform,
                enabled: payload.enabled ?? true,
                storeUrl: payload.storeUrl?.trim() || null,
                ingestTokenHash: hashToken(ingestToken),
                credentialsEnc: Object.keys(secrets).length > 0 ? (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(secrets)) : null,
            },
        });
        return this.toPublic(row, {
            ingestToken,
            wooWebhookSecret: revealedWebhookSecret,
        });
    }
    async update(organizationId, id, payload) {
        const row = await this.prisma.websiteStore.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Website store not found');
        const secrets = this.readSecrets(row.credentialsEnc);
        if (payload.wooConsumerKey !== undefined) {
            const next = payload.wooConsumerKey.trim();
            if (next)
                secrets.wooConsumerKey = next;
        }
        if (payload.wooConsumerSecret !== undefined) {
            const next = payload.wooConsumerSecret.trim();
            if (next)
                secrets.wooConsumerSecret = next;
        }
        let revealedWebhookSecret;
        if (payload.wooWebhookSecret !== undefined) {
            const next = payload.wooWebhookSecret.trim();
            if (next) {
                secrets.wooWebhookSecret = next;
                revealedWebhookSecret = next;
            }
        }
        const hasAnySecret = Boolean(secrets.wooConsumerKey) ||
            Boolean(secrets.wooConsumerSecret) ||
            Boolean(secrets.wooWebhookSecret);
        const updated = await this.prisma.websiteStore.update({
            where: { id },
            data: {
                name: payload.name?.trim() || undefined,
                enabled: payload.enabled,
                storeUrl: payload.storeUrl === undefined
                    ? undefined
                    : payload.storeUrl?.trim() || null,
                credentialsEnc: hasAnySecret
                    ? (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(secrets))
                    : row.credentialsEnc,
                lastError: null,
            },
        });
        return this.toPublic(updated, { wooWebhookSecret: revealedWebhookSecret });
    }
    async rotateToken(organizationId, id) {
        const row = await this.prisma.websiteStore.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Website store not found');
        const ingestToken = generateIngestToken();
        const updated = await this.prisma.websiteStore.update({
            where: { id },
            data: { ingestTokenHash: hashToken(ingestToken), lastError: null },
        });
        return this.toPublic(updated, { ingestToken });
    }
    /** Rotate Woo webhook HMAC secret (show once). */
    async rotateWebhookSecret(organizationId, id) {
        const row = await this.prisma.websiteStore.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Website store not found');
        if (row.platform !== 'woocommerce') {
            throw new common_1.BadRequestException('Webhook secret applies to WooCommerce stores only');
        }
        const secrets = this.readSecrets(row.credentialsEnc);
        const wooWebhookSecret = generateWebhookSecret();
        secrets.wooWebhookSecret = wooWebhookSecret;
        const updated = await this.prisma.websiteStore.update({
            where: { id },
            data: {
                credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(secrets)),
                lastError: null,
            },
        });
        return this.toPublic(updated, { wooWebhookSecret });
    }
    async disconnect(organizationId, id) {
        const row = await this.prisma.websiteStore.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Website store not found');
        await this.prisma.websiteStore.delete({ where: { id } });
        return { ok: true };
    }
    async resolveByIngestToken(token) {
        const raw = token.trim();
        if (!raw)
            throw new common_1.UnauthorizedException('Missing ingest token');
        const row = await this.prisma.websiteStore.findUnique({
            where: { ingestTokenHash: hashToken(raw) },
        });
        if (!row || !row.enabled) {
            throw new common_1.UnauthorizedException('Invalid or disabled ingest token');
        }
        return row;
    }
    /**
     * Enabled Woo stores for REST pull ("Sync from Woo"). Server-side only —
     * the consumer key/secret must never be returned to a client.
     */
    async listWooSyncTargets(organizationId) {
        const rows = await this.prisma.websiteStore.findMany({
            where: { organizationId, enabled: true, platform: 'woocommerce' },
            orderBy: { createdAt: 'asc' },
        });
        return this.toWooSyncTargets(rows);
    }
    /** Every org's enabled Woo stores with REST keys — background auto-sync only. */
    async listAllWooSyncTargets() {
        const rows = await this.prisma.websiteStore.findMany({
            where: { enabled: true, platform: 'woocommerce', organization: { status: { not: 'suspended' } } },
            orderBy: { createdAt: 'asc' },
        });
        return this.toWooSyncTargets(rows).ready;
    }
    toWooSyncTargets(rows) {
        const ready = [];
        let missingKeys = 0;
        for (const row of rows) {
            const secrets = this.readSecrets(row.credentialsEnc);
            const consumerKey = secrets.wooConsumerKey?.trim();
            const consumerSecret = secrets.wooConsumerSecret?.trim();
            const storeUrl = row.storeUrl?.trim();
            if (!consumerKey || !consumerSecret || !storeUrl) {
                missingKeys += 1;
                continue;
            }
            ready.push({
                store: {
                    id: row.id,
                    organizationId: row.organizationId,
                    name: row.name,
                    slug: row.slug,
                    platform: row.platform,
                    storeUrl: row.storeUrl,
                },
                storeUrl,
                consumerKey,
                consumerSecret,
                lastAutoSyncAt: row.lastAutoSyncAt,
                lastAutoSyncError: row.lastAutoSyncError,
            });
        }
        return { ready, missingKeys };
    }
    getWebhookSecret(credentialsEnc) {
        return this.readSecrets(credentialsEnc ?? null).wooWebhookSecret?.trim() || undefined;
    }
    async markIngestSuccess(storeId) {
        await this.prisma.websiteStore.update({
            where: { id: storeId },
            data: { lastIngestAt: new Date(), lastError: null },
        });
    }
    async markIngestError(storeId, message) {
        await this.prisma.websiteStore.update({
            where: { id: storeId },
            data: { lastError: message.slice(0, 500) },
        });
    }
    async getIngestConfig(organizationId) {
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { settings: true },
        });
        const stored = asOrgSettings(org?.settings).websiteIngest;
        return types_1.websiteIngestConfigSchema.parse(stored ?? {});
    }
    async updateIngestConfig(organizationId, payload) {
        const patch = types_1.updateWebsiteIngestConfigPayloadSchema.parse(payload);
        const org = await this.prisma.organization.findUnique({
            where: { id: organizationId },
            select: { settings: true },
        });
        if (!org)
            throw new common_1.NotFoundException('Organization not found');
        const current = asOrgSettings(org.settings);
        const nextIngest = types_1.websiteIngestConfigSchema.parse({
            ...current.websiteIngest,
            ...patch,
        });
        const minutes = nextIngest.duplicateMatchWindowUnit === 'hours'
            ? nextIngest.duplicateMatchWindowValue * 60
            : nextIngest.duplicateMatchWindowValue;
        if (minutes < 1 || minutes > 10_080) {
            throw new common_1.BadRequestException('Duplicate match window must be between 1 minute and 7 days (10080 minutes)');
        }
        await this.prisma.organization.update({
            where: { id: organizationId },
            data: {
                settings: {
                    ...current,
                    websiteIngest: nextIngest,
                },
            },
        });
        return nextIngest;
    }
    readSecrets(credentialsEnc) {
        if (!credentialsEnc)
            return {};
        try {
            return JSON.parse((0, credentials_crypto_util_1.decryptSecret)(credentialsEnc));
        }
        catch {
            return {};
        }
    }
    toPublic(row, reveal) {
        const secrets = this.readSecrets(row.credentialsEnc);
        return {
            id: row.id,
            name: row.name,
            slug: row.slug,
            platform: row.platform,
            enabled: row.enabled,
            storeUrl: row.storeUrl,
            hasIngestToken: true,
            ...(reveal?.ingestToken ? { ingestToken: reveal.ingestToken } : {}),
            hasWooCredentials: Boolean(secrets.wooConsumerKey && secrets.wooConsumerSecret),
            hasWooWebhookSecret: Boolean(secrets.wooWebhookSecret),
            ...(reveal?.wooWebhookSecret
                ? { wooWebhookSecret: reveal.wooWebhookSecret }
                : {}),
            lastIngestAt: row.lastIngestAt?.toISOString() ?? null,
            lastError: row.lastError,
            lastAutoSyncAt: row.lastAutoSyncAt?.toISOString() ?? null,
            lastAutoSyncError: row.lastAutoSyncError,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
};
exports.WebsiteIntegrationsService = WebsiteIntegrationsService;
exports.WebsiteIntegrationsService = WebsiteIntegrationsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], WebsiteIntegrationsService);
