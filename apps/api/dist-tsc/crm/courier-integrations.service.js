"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierIntegrationsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const carrybee_status_defaults_1 = require("./carrybee-status.defaults");
const credentials_crypto_util_1 = require("./credentials-crypto.util");
const courier_webhook_util_1 = require("./courier-webhook.util");
const pathao_status_defaults_1 = require("./pathao-status.defaults");
let CourierIntegrationsService = class CourierIntegrationsService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getPathaoPublic(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
        });
        if (!row) {
            return {
                provider: 'pathao',
                enabled: false,
                environment: 'sandbox',
                storeId: null,
                hasCredentials: false,
                clientIdMasked: null,
                usernameMasked: null,
                syncIntervalSec: 180,
                lastSyncAt: null,
                lastError: null,
                webhookUrl: null,
                hasWebhookSecret: false,
                webhookSecretMasked: null,
                lastWebhookAt: null,
                lastWebhookError: null,
                recentWebhookLogs: [],
                updatedAt: new Date(0).toISOString(),
            };
        }
        let secrets = null;
        if (row.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        return {
            provider: 'pathao',
            enabled: row.enabled,
            environment: row.environment === 'live' ? 'live' : 'sandbox',
            storeId: row.storeId,
            hasCredentials: Boolean(secrets?.clientId && secrets?.clientSecret && secrets?.username && secrets?.password),
            clientIdMasked: secrets?.clientId ? maskSecret(secrets.clientId) : null,
            usernameMasked: secrets?.username ? maskSecret(secrets.username) : null,
            syncIntervalSec: row.syncIntervalSec || 180,
            lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
            lastError: row.lastError,
            ...this.webhookPublicFields('pathao', row),
            recentWebhookLogs: await this.listRecentWebhookLogs(organizationId, 'pathao'),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async upsertPathao(organizationId, input) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
        });
        let secrets = null;
        if (existing?.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(existing.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        const nextSecrets = {
            clientId: input.clientId?.trim() || secrets?.clientId || '',
            clientSecret: input.clientSecret?.trim() || secrets?.clientSecret || '',
            username: input.username?.trim() || secrets?.username || '',
            password: input.password?.trim() || secrets?.password || '',
            baseUrl: input.baseUrl?.trim() || secrets?.baseUrl,
        };
        if (input.enabled !== false &&
            (input.clientId || input.clientSecret || input.username || input.password || !existing)) {
            if (!nextSecrets.clientId || !nextSecrets.clientSecret || !nextSecrets.username || !nextSecrets.password) {
                throw new common_1.BadRequestException('Pathao requires clientId, clientSecret, username, and password');
            }
        }
        const environment = input.environment ??
            (existing?.environment === 'live' ? 'live' : 'sandbox');
        const syncIntervalSec = Math.max(60, Math.min(3600, input.syncIntervalSec ?? existing?.syncIntervalSec ?? 180));
        await this.prisma.courierIntegration.upsert({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
            create: {
                organizationId,
                provider: 'pathao',
                enabled: input.enabled ?? false,
                environment,
                storeId: input.storeId === undefined ? null : input.storeId,
                credentialsEnc: nextSecrets.clientId && nextSecrets.password
                    ? (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(nextSecrets))
                    : null,
                syncIntervalSec,
                lastError: null,
            },
            update: {
                ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
                environment,
                ...(input.storeId !== undefined ? { storeId: input.storeId } : {}),
                ...(nextSecrets.clientId
                    ? { credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(nextSecrets)) }
                    : {}),
                syncIntervalSec,
                lastError: null,
            },
        });
        await this.ensurePathaoStatusMaps(organizationId);
        const revealed = await this.ensureWebhookCredentials(organizationId, 'pathao');
        return this.withRevealedWebhook(await this.getPathaoPublic(organizationId), revealed);
    }
    async getBdCourierPublic(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
        });
        if (!row) {
            return {
                provider: 'bdcourier',
                enabled: false,
                hasCredentials: false,
                apiKeyMasked: null,
                lastSyncAt: null,
                lastError: null,
                updatedAt: new Date(0).toISOString(),
            };
        }
        let secrets = null;
        if (row.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        return {
            provider: 'bdcourier',
            enabled: row.enabled,
            hasCredentials: Boolean(secrets?.apiKey),
            apiKeyMasked: secrets?.apiKey ? maskSecret(secrets.apiKey) : null,
            lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
            lastError: row.lastError,
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async upsertBdCourier(organizationId, input) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
        });
        let secrets = null;
        if (existing?.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(existing.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        const nextKey = input.apiKey?.trim() || secrets?.apiKey || '';
        if (input.enabled !== false && (input.apiKey || !existing) && !nextKey) {
            throw new common_1.BadRequestException('BD Courier API key is required');
        }
        await this.prisma.courierIntegration.upsert({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
            create: {
                organizationId,
                provider: 'bdcourier',
                enabled: input.enabled ?? Boolean(nextKey),
                environment: 'live',
                credentialsEnc: nextKey ? (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify({ apiKey: nextKey })) : null,
                lastError: null,
            },
            update: {
                ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
                ...(nextKey
                    ? { credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify({ apiKey: nextKey })) }
                    : {}),
                lastError: null,
            },
        });
        return this.getBdCourierPublic(organizationId);
    }
    async disconnectBdCourier(organizationId) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
        });
        if (!existing) {
            return this.getBdCourierPublic(organizationId);
        }
        await this.prisma.courierIntegration.update({
            where: { id: existing.id },
            data: {
                enabled: false,
                credentialsEnc: null,
                lastError: null,
            },
        });
        return this.getBdCourierPublic(organizationId);
    }
    async resolveBdCourierApiKey(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
        });
        if (!row?.enabled || !row.credentialsEnc)
            return null;
        try {
            const secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            return secrets.apiKey?.trim() || null;
        }
        catch {
            return null;
        }
    }
    async setBdCourierLastError(organizationId, lastError) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'bdcourier' },
            },
        });
        if (!existing)
            return;
        await this.prisma.courierIntegration.update({
            where: { id: existing.id },
            data: {
                lastError,
                ...(lastError === null ? { lastSyncAt: new Date() } : {}),
            },
        });
    }
    async disconnectPathao(organizationId) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
        });
        if (!existing) {
            return this.getPathaoPublic(organizationId);
        }
        await this.prisma.courierIntegration.update({
            where: { id: existing.id },
            data: {
                enabled: false,
                credentialsEnc: null,
                storeId: null,
                lastError: null,
                webhookTokenHash: null,
                webhookTokenEnc: null,
                webhookSecretEnc: null,
                webhookHandshakeEnc: null,
                lastWebhookAt: null,
                lastWebhookError: null,
            },
        });
        return this.getPathaoPublic(organizationId);
    }
    /**
     * Auth credentials only (no store required) — for cities/stores/test.
     */
    async resolvePathaoAuth(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
        });
        if (row?.credentialsEnc) {
            if (!row.enabled) {
                throw new common_1.ServiceUnavailableException('Pathao is saved but not enabled. Open Settings → Integrations → Pathao, turn on Enable Pathao, then Save.');
            }
            let secrets;
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                throw new common_1.ServiceUnavailableException('Pathao credentials are corrupt. Re-save them in Settings → Integrations → Pathao.');
            }
            if (!secrets.clientId || !secrets.clientSecret || !secrets.username || !secrets.password) {
                throw new common_1.ServiceUnavailableException('Pathao credentials incomplete. Configure in Settings → Integrations → Pathao.');
            }
            const environment = row.environment === 'live' ? 'live' : 'sandbox';
            return {
                baseUrl: (secrets.baseUrl ||
                    (environment === 'live'
                        ? 'https://api-hermes.pathao.com'
                        : 'https://courier-api-sandbox.pathao.com')).replace(/\/$/, ''),
                clientId: secrets.clientId,
                clientSecret: secrets.clientSecret,
                username: secrets.username,
                password: secrets.password,
                grantType: 'password',
                environment,
            };
        }
        if (!row) {
            const boot = tryEnvPathaoBootstrap();
            if (boot) {
                const { storeId: _storeId, ...auth } = boot;
                return auth;
            }
        }
        throw new common_1.ServiceUnavailableException('Pathao is not configured for this organization. Go to Settings → Integrations → Pathao.');
    }
    /**
     * Full credentials including store — for booking / order APIs.
     */
    async resolvePathaoCredentials(organizationId) {
        const auth = await this.resolvePathaoAuth(organizationId);
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'pathao' },
            },
        });
        const storeId = Number(row?.storeId);
        if (Number.isFinite(storeId) && storeId > 0) {
            return { ...auth, storeId: Math.floor(storeId) };
        }
        const boot = !row ? tryEnvPathaoBootstrap() : null;
        if (boot?.storeId) {
            return { ...auth, storeId: boot.storeId };
        }
        throw new common_1.ServiceUnavailableException('Pathao store is not selected. Click Test connection, choose a Store, then Save.');
    }
    async markSyncResult(organizationId, result) {
        await this.prisma.courierIntegration.updateMany({
            where: { organizationId, provider: 'pathao' },
            data: {
                lastSyncAt: new Date(),
                lastError: result.ok ? null : (result.error ?? 'Sync failed').slice(0, 500),
            },
        });
    }
    async listEnabledPathaoOrgs() {
        const rows = await this.prisma.courierIntegration.findMany({
            where: { provider: 'pathao', enabled: true, credentialsEnc: { not: null } },
            select: {
                organizationId: true,
                syncIntervalSec: true,
                webhookTokenHash: true,
                webhookSecretEnc: true,
                lastWebhookAt: true,
                lastWebhookError: true,
            },
        });
        return rows.map((r) => ({
            organizationId: r.organizationId,
            syncIntervalSec: r.syncIntervalSec || 180,
            hasWebhook: Boolean(r.webhookTokenHash && r.webhookSecretEnc),
            lastWebhookAt: r.lastWebhookAt,
            lastWebhookError: r.lastWebhookError,
        }));
    }
    async getCarrybeePublic(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
        });
        if (!row) {
            return {
                provider: 'carrybee',
                enabled: false,
                environment: 'sandbox',
                storeId: null,
                hasCredentials: false,
                clientIdMasked: null,
                clientContextMasked: null,
                syncIntervalSec: 180,
                lastSyncAt: null,
                lastError: null,
                webhookUrl: null,
                hasWebhookSecret: false,
                webhookSecretMasked: null,
                webhookHandshakeSet: false,
                lastWebhookAt: null,
                lastWebhookError: null,
                recentWebhookLogs: [],
                updatedAt: new Date(0).toISOString(),
            };
        }
        let secrets = null;
        if (row.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        return {
            provider: 'carrybee',
            enabled: row.enabled,
            environment: row.environment === 'live' ? 'live' : 'sandbox',
            storeId: row.storeId,
            hasCredentials: Boolean(secrets?.clientId && secrets?.clientSecret && secrets?.clientContext),
            clientIdMasked: secrets?.clientId ? maskSecret(secrets.clientId) : null,
            clientContextMasked: secrets?.clientContext
                ? maskSecret(secrets.clientContext)
                : null,
            syncIntervalSec: row.syncIntervalSec || 180,
            lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
            lastError: row.lastError,
            webhookHandshakeSet: Boolean(row.webhookHandshakeEnc),
            ...this.webhookPublicFields('carrybee', row),
            recentWebhookLogs: await this.listRecentWebhookLogs(organizationId, 'carrybee'),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    async upsertCarrybee(organizationId, input) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
        });
        let secrets = null;
        if (existing?.credentialsEnc) {
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(existing.credentialsEnc));
            }
            catch {
                secrets = null;
            }
        }
        const nextSecrets = {
            clientId: input.clientId?.trim() || secrets?.clientId || '',
            clientSecret: input.clientSecret?.trim() || secrets?.clientSecret || '',
            clientContext: input.clientContext?.trim() || secrets?.clientContext || '',
            baseUrl: input.baseUrl?.trim() || secrets?.baseUrl,
        };
        if (input.enabled !== false &&
            (input.clientId || input.clientSecret || input.clientContext || !existing)) {
            if (!nextSecrets.clientId || !nextSecrets.clientSecret || !nextSecrets.clientContext) {
                throw new common_1.BadRequestException('Carrybee requires clientId, clientSecret, and clientContext');
            }
        }
        const environment = input.environment ??
            (existing?.environment === 'live' ? 'live' : 'sandbox');
        const syncIntervalSec = Math.max(60, Math.min(3600, input.syncIntervalSec ?? existing?.syncIntervalSec ?? 180));
        await this.prisma.courierIntegration.upsert({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
            create: {
                organizationId,
                provider: 'carrybee',
                enabled: input.enabled ?? false,
                environment,
                storeId: input.storeId === undefined ? null : input.storeId,
                credentialsEnc: nextSecrets.clientId && nextSecrets.clientSecret
                    ? (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(nextSecrets))
                    : null,
                syncIntervalSec,
                lastError: null,
            },
            update: {
                ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
                environment,
                ...(input.storeId !== undefined ? { storeId: input.storeId } : {}),
                ...(nextSecrets.clientId
                    ? { credentialsEnc: (0, credentials_crypto_util_1.encryptSecret)(JSON.stringify(nextSecrets)) }
                    : {}),
                syncIntervalSec,
                lastError: null,
            },
        });
        if (input.webhookHandshakeValue !== undefined) {
            const value = input.webhookHandshakeValue.trim();
            await this.prisma.courierIntegration.updateMany({
                where: { organizationId, provider: 'carrybee' },
                data: {
                    webhookHandshakeEnc: value ? (0, credentials_crypto_util_1.encryptSecret)(value) : null,
                },
            });
        }
        await this.ensureCarrybeeStatusMaps(organizationId);
        const revealed = await this.ensureWebhookCredentials(organizationId, 'carrybee');
        return this.withRevealedWebhook(await this.getCarrybeePublic(organizationId), revealed);
    }
    async disconnectCarrybee(organizationId) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
        });
        if (!existing) {
            return this.getCarrybeePublic(organizationId);
        }
        await this.prisma.courierIntegration.update({
            where: { id: existing.id },
            data: {
                enabled: false,
                credentialsEnc: null,
                storeId: null,
                lastError: null,
                webhookTokenHash: null,
                webhookTokenEnc: null,
                webhookSecretEnc: null,
                webhookHandshakeEnc: null,
                lastWebhookAt: null,
                lastWebhookError: null,
            },
        });
        return this.getCarrybeePublic(organizationId);
    }
    /**
     * Auth credentials only (no store required) — for cities/zones/areas/test.
     */
    async resolveCarrybeeAuth(organizationId) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
        });
        if (row?.credentialsEnc) {
            if (!row.enabled) {
                throw new common_1.ServiceUnavailableException('Carrybee is saved but not enabled. Open Settings → Integrations → Carrybee, turn on Enable Carrybee, then Save.');
            }
            let secrets;
            try {
                secrets = JSON.parse((0, credentials_crypto_util_1.decryptSecret)(row.credentialsEnc));
            }
            catch {
                throw new common_1.ServiceUnavailableException('Carrybee credentials are corrupt. Re-save them in Settings → Integrations → Carrybee.');
            }
            if (!secrets.clientId || !secrets.clientSecret || !secrets.clientContext) {
                throw new common_1.ServiceUnavailableException('Carrybee credentials incomplete. Configure in Settings → Integrations → Carrybee.');
            }
            const environment = row.environment === 'live' ? 'live' : 'sandbox';
            return {
                baseUrl: (secrets.baseUrl ||
                    (environment === 'live'
                        ? 'https://developers.carrybee.com'
                        : 'https://sandbox.carrybee.com')).replace(/\/$/, ''),
                clientId: secrets.clientId,
                clientSecret: secrets.clientSecret,
                clientContext: secrets.clientContext,
                environment,
            };
        }
        if (!row) {
            const boot = tryEnvCarrybeeBootstrap();
            if (boot) {
                const { storeId: _storeId, ...auth } = boot;
                return auth;
            }
        }
        throw new common_1.ServiceUnavailableException('Carrybee is not configured for this organization. Go to Settings → Integrations → Carrybee.');
    }
    /**
     * Full credentials including store — for booking / order APIs.
     */
    async resolveCarrybeeCredentials(organizationId) {
        const auth = await this.resolveCarrybeeAuth(organizationId);
        const row = await this.prisma.courierIntegration.findUnique({
            where: {
                organizationId_provider: { organizationId, provider: 'carrybee' },
            },
        });
        const storeId = row?.storeId?.trim();
        if (storeId) {
            return { ...auth, storeId };
        }
        const boot = !row ? tryEnvCarrybeeBootstrap() : null;
        if (boot?.storeId) {
            return { ...auth, storeId: boot.storeId };
        }
        throw new common_1.ServiceUnavailableException('Carrybee store is not selected. Click Test connection, choose a Store, then Save.');
    }
    async markCarrybeeSyncResult(organizationId, result) {
        await this.prisma.courierIntegration.updateMany({
            where: { organizationId, provider: 'carrybee' },
            data: {
                lastSyncAt: new Date(),
                lastError: result.ok ? null : (result.error ?? 'Sync failed').slice(0, 500),
            },
        });
    }
    async listEnabledCarrybeeOrgs() {
        const rows = await this.prisma.courierIntegration.findMany({
            where: { provider: 'carrybee', enabled: true, credentialsEnc: { not: null } },
            select: {
                organizationId: true,
                syncIntervalSec: true,
                webhookTokenHash: true,
                webhookSecretEnc: true,
                lastWebhookAt: true,
                lastWebhookError: true,
            },
        });
        return rows.map((r) => ({
            organizationId: r.organizationId,
            syncIntervalSec: r.syncIntervalSec || 180,
            hasWebhook: Boolean(r.webhookTokenHash && r.webhookSecretEnc),
            lastWebhookAt: r.lastWebhookAt,
            lastWebhookError: r.lastWebhookError,
        }));
    }
    async ensureCarrybeeStatusMaps(organizationId) {
        const existing = await this.prisma.courierStatusMap.findMany({
            where: { organizationId, provider: 'carrybee' },
            select: { slug: true },
        });
        const have = new Set(existing.map((r) => r.slug));
        const missing = carrybee_status_defaults_1.CARRYBEE_STATUS_SEEDS.filter((s) => !have.has(s.slug));
        if (missing.length > 0) {
            await this.prisma.courierStatusMap.createMany({
                data: missing.map((s) => ({
                    organizationId,
                    provider: 'carrybee',
                    slug: s.slug,
                    label: s.label,
                    crmStatus: s.crmStatus,
                    isTerminal: s.isTerminal,
                    sortOrder: s.sortOrder,
                    isActive: true,
                })),
                skipDuplicates: true,
            });
        }
        await this.remapCourierHold(organizationId, 'carrybee', 'delivery_on_hold');
    }
    async ensurePathaoStatusMaps(organizationId) {
        const existing = await this.prisma.courierStatusMap.findMany({
            where: { organizationId, provider: 'pathao' },
            select: { slug: true },
        });
        const have = new Set(existing.map((r) => r.slug));
        const missing = pathao_status_defaults_1.PATHAO_STATUS_SEEDS.filter((s) => !have.has(s.slug));
        if (missing.length > 0) {
            await this.prisma.courierStatusMap.createMany({
                data: missing.map((s) => ({
                    organizationId,
                    provider: 'pathao',
                    slug: s.slug,
                    label: s.label,
                    crmStatus: s.crmStatus,
                    isTerminal: s.isTerminal,
                    sortOrder: s.sortOrder,
                    isActive: true,
                })),
                skipDuplicates: true,
            });
        }
        await this.remapCourierHold(organizationId, 'pathao', 'on_hold');
    }
    /** Move the seeded hold mapping onto Courier Hold. Leave any other CRM status as the org set it. */
    async remapCourierHold(organizationId, provider, slug) {
        await this.prisma.courierStatusMap.updateMany({
            where: { organizationId, provider, slug, crmStatus: 'hold' },
            data: { crmStatus: 'courier_hold' },
        });
    }
    async listStatusMaps(organizationId, provider = 'pathao') {
        if (provider === 'carrybee') {
            await this.ensureCarrybeeStatusMaps(organizationId);
        }
        else {
            await this.ensurePathaoStatusMaps(organizationId);
        }
        const rows = await this.prisma.courierStatusMap.findMany({
            where: { organizationId, provider },
            orderBy: { sortOrder: 'asc' },
        });
        return rows.map((r) => this.toStatusMapDto(r));
    }
    async upsertStatusMap(organizationId, input) {
        const provider = input.provider ?? 'pathao';
        const slug = provider === 'carrybee'
            ? (0, carrybee_status_defaults_1.normalizeCarrybeeStatusSlug)(input.slug)
            : (0, pathao_status_defaults_1.normalizePathaoStatusSlug)(input.slug);
        if (!input.label.trim())
            throw new common_1.BadRequestException('label is required');
        const displayMode = this.normalizeDisplayMode(input.displayMode);
        const placement = displayMode === undefined
            ? {}
            : {
                displayMode,
                showInSidebar: null,
                showInNestedTabs: null,
            };
        const row = input.id
            ? await this.prisma.courierStatusMap.update({
                where: { id: input.id },
                data: {
                    slug,
                    label: input.label.trim(),
                    crmStatus: input.crmStatus === undefined ? undefined : input.crmStatus,
                    isTerminal: input.isTerminal,
                    sortOrder: input.sortOrder,
                    isActive: input.isActive,
                    ...placement,
                    ...(input.parentSlug !== undefined
                        ? { parentSlug: input.parentSlug || null }
                        : {}),
                },
            })
            : await this.prisma.courierStatusMap.upsert({
                where: {
                    organizationId_provider_slug: { organizationId, provider, slug },
                },
                create: {
                    organizationId,
                    provider,
                    slug,
                    label: input.label.trim(),
                    crmStatus: input.crmStatus ?? null,
                    isTerminal: Boolean(input.isTerminal),
                    sortOrder: input.sortOrder ?? 999,
                    isActive: input.isActive ?? true,
                    displayMode: displayMode ?? 'filter_only',
                    parentSlug: input.parentSlug || null,
                },
                update: {
                    label: input.label.trim(),
                    crmStatus: input.crmStatus === undefined ? undefined : input.crmStatus,
                    isTerminal: input.isTerminal,
                    sortOrder: input.sortOrder,
                    isActive: input.isActive,
                    ...placement,
                    ...(input.parentSlug !== undefined
                        ? { parentSlug: input.parentSlug || null }
                        : {}),
                },
            });
        if (row.organizationId !== organizationId) {
            throw new common_1.NotFoundException('Status map not found');
        }
        return this.toStatusMapDto(row);
    }
    normalizeDisplayMode(value) {
        if (value === undefined)
            return undefined;
        const allowed = ['sidebar', 'nested_tab', 'filter_only', 'sidebar_and_tab'];
        if (!allowed.includes(value)) {
            throw new common_1.BadRequestException('displayMode is invalid');
        }
        return value;
    }
    toStatusMapDto(row) {
        return {
            id: row.id,
            provider: row.provider,
            slug: row.slug,
            label: row.label,
            crmStatus: row.crmStatus,
            isTerminal: row.isTerminal,
            sortOrder: row.sortOrder,
            isActive: row.isActive,
            displayMode: row.displayMode,
            parentSlug: row.parentSlug,
            showInSidebar: row.showInSidebar,
            showInNestedTabs: row.showInNestedTabs,
        };
    }
    async resolveStatusMapping(organizationId, provider, rawStatus) {
        const isCarrybee = provider === 'carrybee';
        if (isCarrybee) {
            await this.ensureCarrybeeStatusMaps(organizationId);
        }
        else {
            await this.ensurePathaoStatusMaps(organizationId);
        }
        const slug = isCarrybee
            ? (0, carrybee_status_defaults_1.normalizeCarrybeeStatusSlug)(rawStatus)
            : (0, pathao_status_defaults_1.normalizePathaoStatusSlug)(rawStatus);
        const row = await this.prisma.courierStatusMap.findUnique({
            where: {
                organizationId_provider_slug: { organizationId, provider, slug },
            },
        });
        if (row) {
            return {
                slug: row.slug,
                label: row.label,
                crmStatus: row.crmStatus,
                isTerminal: row.isTerminal,
            };
        }
        const seed = isCarrybee
            ? carrybee_status_defaults_1.CARRYBEE_STATUS_SEEDS.find((s) => s.slug === slug)
            : pathao_status_defaults_1.PATHAO_STATUS_SEEDS.find((s) => s.slug === slug);
        return {
            slug,
            label: seed?.label ?? `${isCarrybee ? 'Carrybee' : 'Pathao'} - ${(0, pathao_status_defaults_1.humanizeCourierStatus)(rawStatus)}`,
            crmStatus: seed?.crmStatus ?? 'in_courier',
            isTerminal: seed?.isTerminal ?? false,
        };
    }
    async rotateWebhook(organizationId, provider) {
        const existing = await this.prisma.courierIntegration.findUnique({
            where: { organizationId_provider: { organizationId, provider } },
        });
        if (!existing?.credentialsEnc) {
            throw new common_1.BadRequestException(`Save ${provider === 'pathao' ? 'Pathao' : 'Carrybee'} credentials before creating a webhook`);
        }
        const revealed = await this.writeWebhookCredentials(existing.id);
        if (provider === 'pathao') {
            return this.withRevealedWebhook(await this.getPathaoPublic(organizationId), revealed);
        }
        return this.withRevealedWebhook(await this.getCarrybeePublic(organizationId), revealed);
    }
    /** Settings.manage can copy the saved secret again without rotating the URL. */
    async revealWebhookSecret(organizationId, provider) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: { organizationId_provider: { organizationId, provider } },
        });
        if (!row?.webhookSecretEnc) {
            throw new common_1.BadRequestException('No webhook secret is saved yet');
        }
        try {
            return { webhookSecret: (0, credentials_crypto_util_1.decryptSecret)(row.webhookSecretEnc) };
        }
        catch {
            throw new common_1.BadRequestException('Webhook secret could not be read — rotate to create a new one');
        }
    }
    async listRecentWebhookLogs(organizationId, provider) {
        try {
            const rows = await this.prisma.courierWebhookLog.findMany({
                where: { organizationId, provider },
                orderBy: { createdAt: 'desc' },
                take: 8,
            });
            return rows.map((row) => ({
                id: row.id,
                provider: row.provider,
                event: row.event,
                consignmentId: row.consignmentId,
                orderNumber: row.orderNumber,
                result: row.result,
                message: row.message,
                createdAt: row.createdAt.toISOString(),
            }));
        }
        catch {
            return [];
        }
    }
    webhookPublicFields(provider, row) {
        let token = null;
        let secret = null;
        if (row.webhookTokenEnc) {
            try {
                token = (0, credentials_crypto_util_1.decryptSecret)(row.webhookTokenEnc);
            }
            catch {
                token = null;
            }
        }
        if (row.webhookSecretEnc) {
            try {
                secret = (0, credentials_crypto_util_1.decryptSecret)(row.webhookSecretEnc);
            }
            catch {
                secret = null;
            }
        }
        return {
            webhookUrl: token ? (0, courier_webhook_util_1.courierWebhookUrl)(provider, token) : null,
            hasWebhookSecret: Boolean(secret),
            webhookSecretMasked: secret ? maskSecret(secret) : null,
            lastWebhookAt: row.lastWebhookAt?.toISOString() ?? null,
            lastWebhookError: row.lastWebhookError,
        };
    }
    withRevealedWebhook(settings, revealed) {
        return revealed ? { ...settings, webhookSecret: revealed } : settings;
    }
    /** Create webhook URL + secret the first time credentials are saved. */
    async ensureWebhookCredentials(organizationId, provider) {
        const row = await this.prisma.courierIntegration.findUnique({
            where: { organizationId_provider: { organizationId, provider } },
        });
        if (!row?.credentialsEnc || row.webhookTokenHash)
            return null;
        return this.writeWebhookCredentials(row.id);
    }
    async writeWebhookCredentials(id) {
        const token = (0, courier_webhook_util_1.generateWebhookToken)();
        const secret = (0, courier_webhook_util_1.generateWebhookSecret)();
        await this.prisma.courierIntegration.update({
            where: { id },
            data: {
                webhookTokenHash: (0, courier_webhook_util_1.hashWebhookToken)(token),
                webhookTokenEnc: (0, credentials_crypto_util_1.encryptSecret)(token),
                webhookSecretEnc: (0, credentials_crypto_util_1.encryptSecret)(secret),
                lastWebhookError: null,
            },
        });
        return secret;
    }
};
exports.CourierIntegrationsService = CourierIntegrationsService;
exports.CourierIntegrationsService = CourierIntegrationsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CourierIntegrationsService);
function maskSecret(value) {
    if (value.length <= 4)
        return '••••';
    return `${value.slice(0, 2)}••••${value.slice(-2)}`;
}
function tryEnvPathaoBootstrap() {
    const env = (process.env['PATHAO_ENV'] ?? 'sandbox').toLowerCase();
    const isLive = env === 'live' || env === 'production';
    const baseUrl = (isLive
        ? process.env['PATHAO_LIVE_BASE_URL']
        : process.env['PATHAO_SANDBOX_BASE_URL'])?.replace(/\/$/, '');
    const clientId = isLive
        ? process.env['PATHAO_LIVE_CLIENT_ID']
        : process.env['PATHAO_SANDBOX_CLIENT_ID'];
    const clientSecret = isLive
        ? process.env['PATHAO_LIVE_CLIENT_SECRET']
        : process.env['PATHAO_SANDBOX_CLIENT_SECRET'];
    const username = isLive
        ? process.env['PATHAO_LIVE_USERNAME'] || process.env['PATHAO_SANDBOX_USERNAME']
        : process.env['PATHAO_SANDBOX_USERNAME'];
    const password = isLive
        ? process.env['PATHAO_LIVE_PASSWORD'] || process.env['PATHAO_SANDBOX_PASSWORD']
        : process.env['PATHAO_SANDBOX_PASSWORD'];
    const storeId = Number(isLive
        ? process.env['PATHAO_LIVE_STORE_ID'] || process.env['PATHAO_STORE_ID']
        : process.env['PATHAO_SANDBOX_STORE_ID'] || process.env['PATHAO_STORE_ID']);
    if (!baseUrl || !clientId || !clientSecret || !username || !password)
        return null;
    if (!Number.isFinite(storeId) || storeId <= 0)
        return null;
    return {
        baseUrl,
        clientId,
        clientSecret,
        username,
        password,
        grantType: process.env['PATHAO_SANDBOX_GRANT_TYPE'] ?? 'password',
        storeId: Math.floor(storeId),
        environment: isLive ? 'live' : 'sandbox',
    };
}
function tryEnvCarrybeeBootstrap() {
    const env = (process.env['CARRYBEE_ENV'] ?? 'sandbox').toLowerCase();
    const isLive = env === 'live' || env === 'production';
    const baseUrl = (isLive
        ? process.env['CARRYBEE_LIVE_BASE_URL']
        : process.env['CARRYBEE_SANDBOX_BASE_URL'])?.replace(/\/$/, '');
    const clientId = isLive
        ? process.env['CARRYBEE_LIVE_CLIENT_ID']
        : process.env['CARRYBEE_SANDBOX_CLIENT_ID'];
    const clientSecret = isLive
        ? process.env['CARRYBEE_LIVE_CLIENT_SECRET']
        : process.env['CARRYBEE_SANDBOX_CLIENT_SECRET'];
    const clientContext = isLive
        ? process.env['CARRYBEE_LIVE_CLIENT_CONTEXT']
        : process.env['CARRYBEE_SANDBOX_CLIENT_CONTEXT'];
    const storeId = (isLive
        ? process.env['CARRYBEE_LIVE_STORE_ID'] || process.env['CARRYBEE_STORE_ID']
        : process.env['CARRYBEE_SANDBOX_STORE_ID'])?.trim();
    if (!baseUrl || !clientId || !clientSecret || !clientContext)
        return null;
    if (!storeId)
        return null;
    return {
        baseUrl,
        clientId,
        clientSecret,
        clientContext,
        storeId,
        environment: isLive ? 'live' : 'sandbox',
    };
}
