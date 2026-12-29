import { PrismaService } from '../prisma/prisma.service';
import { type CourierWebhookProvider } from './courier-webhook.util';
export type PathaoAuthCredentials = {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    username: string;
    password: string;
    grantType: string;
    environment: 'sandbox' | 'live';
};
export type PathaoCredentials = PathaoAuthCredentials & {
    storeId: number;
};
export type PathaoIntegrationPublic = {
    provider: 'pathao';
    enabled: boolean;
    environment: 'sandbox' | 'live';
    storeId: string | null;
    hasCredentials: boolean;
    clientIdMasked: string | null;
    usernameMasked: string | null;
    syncIntervalSec: number;
    lastSyncAt: string | null;
    lastError: string | null;
    webhookUrl: string | null;
    hasWebhookSecret: boolean;
    webhookSecretMasked: string | null;
    webhookSecret?: string;
    lastWebhookAt: string | null;
    lastWebhookError: string | null;
    recentWebhookLogs: Array<{
        id: string;
        provider: string;
        event: string | null;
        consignmentId: string | null;
        orderNumber: string | null;
        result: string;
        message: string | null;
        createdAt: string;
    }>;
    updatedAt: string;
};
export type CourierStatusMapDto = {
    id: string;
    provider: string;
    slug: string;
    label: string;
    crmStatus: string | null;
    isTerminal: boolean;
    sortOrder: number;
    isActive: boolean;
    displayMode: string;
    parentSlug: string | null;
    showInSidebar: boolean | null;
    showInNestedTabs: boolean | null;
};
export type UpsertPathaoIntegrationInput = {
    enabled?: boolean;
    environment?: 'sandbox' | 'live';
    storeId?: string | null;
    clientId?: string;
    clientSecret?: string;
    username?: string;
    password?: string;
    baseUrl?: string;
    syncIntervalSec?: number;
};
export type CarrybeeAuthCredentials = {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    clientContext: string;
    environment: 'sandbox' | 'live';
};
export type CarrybeeCredentials = CarrybeeAuthCredentials & {
    storeId: string;
};
export type CarrybeeIntegrationPublic = {
    provider: 'carrybee';
    enabled: boolean;
    environment: 'sandbox' | 'live';
    storeId: string | null;
    hasCredentials: boolean;
    clientIdMasked: string | null;
    clientContextMasked: string | null;
    syncIntervalSec: number;
    lastSyncAt: string | null;
    lastError: string | null;
    webhookUrl: string | null;
    hasWebhookSecret: boolean;
    webhookSecretMasked: string | null;
    webhookSecret?: string;
    webhookHandshakeSet: boolean;
    lastWebhookAt: string | null;
    lastWebhookError: string | null;
    recentWebhookLogs: PathaoIntegrationPublic['recentWebhookLogs'];
    updatedAt: string;
};
export type UpsertCarrybeeIntegrationInput = {
    enabled?: boolean;
    environment?: 'sandbox' | 'live';
    storeId?: string | null;
    clientId?: string;
    clientSecret?: string;
    clientContext?: string;
    baseUrl?: string;
    syncIntervalSec?: number;
    webhookHandshakeValue?: string;
};
export type BdCourierIntegrationPublic = {
    provider: 'bdcourier';
    enabled: boolean;
    hasCredentials: boolean;
    apiKeyMasked: string | null;
    lastSyncAt: string | null;
    lastError: string | null;
    updatedAt: string;
};
export type UpsertBdCourierIntegrationInput = {
    enabled?: boolean;
    apiKey?: string;
};
export declare class CourierIntegrationsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getPathaoPublic(organizationId: string): Promise<PathaoIntegrationPublic>;
    upsertPathao(organizationId: string, input: UpsertPathaoIntegrationInput): Promise<PathaoIntegrationPublic>;
    getBdCourierPublic(organizationId: string): Promise<BdCourierIntegrationPublic>;
    upsertBdCourier(organizationId: string, input: UpsertBdCourierIntegrationInput): Promise<BdCourierIntegrationPublic>;
    disconnectBdCourier(organizationId: string): Promise<BdCourierIntegrationPublic>;
    resolveBdCourierApiKey(organizationId: string): Promise<string | null>;
    setBdCourierLastError(organizationId: string, lastError: string | null): Promise<void>;
    disconnectPathao(organizationId: string): Promise<PathaoIntegrationPublic>;
    /**
     * Auth credentials only (no store required) — for cities/stores/test.
     */
    resolvePathaoAuth(organizationId: string): Promise<PathaoAuthCredentials>;
    /**
     * Full credentials including store — for booking / order APIs.
     */
    resolvePathaoCredentials(organizationId: string): Promise<PathaoCredentials>;
    markSyncResult(organizationId: string, result: {
        ok: boolean;
        error?: string;
    }): Promise<void>;
    listEnabledPathaoOrgs(): Promise<Array<{
        organizationId: string;
        syncIntervalSec: number;
        hasWebhook: boolean;
        lastWebhookAt: Date | null;
        lastWebhookError: string | null;
    }>>;
    getCarrybeePublic(organizationId: string): Promise<CarrybeeIntegrationPublic>;
    upsertCarrybee(organizationId: string, input: UpsertCarrybeeIntegrationInput): Promise<CarrybeeIntegrationPublic>;
    disconnectCarrybee(organizationId: string): Promise<CarrybeeIntegrationPublic>;
    /**
     * Auth credentials only (no store required) — for cities/zones/areas/test.
     */
    resolveCarrybeeAuth(organizationId: string): Promise<CarrybeeAuthCredentials>;
    /**
     * Full credentials including store — for booking / order APIs.
     */
    resolveCarrybeeCredentials(organizationId: string): Promise<CarrybeeCredentials>;
    markCarrybeeSyncResult(organizationId: string, result: {
        ok: boolean;
        error?: string;
    }): Promise<void>;
    listEnabledCarrybeeOrgs(): Promise<Array<{
        organizationId: string;
        syncIntervalSec: number;
        hasWebhook: boolean;
        lastWebhookAt: Date | null;
        lastWebhookError: string | null;
    }>>;
    ensureCarrybeeStatusMaps(organizationId: string): Promise<void>;
    ensurePathaoStatusMaps(organizationId: string): Promise<void>;
    /** Move the seeded hold mapping onto Courier Hold. Leave any other CRM status as the org set it. */
    private remapCourierHold;
    listStatusMaps(organizationId: string, provider?: string): Promise<CourierStatusMapDto[]>;
    upsertStatusMap(organizationId: string, input: {
        id?: string;
        provider?: string;
        slug: string;
        label: string;
        crmStatus?: string | null;
        isTerminal?: boolean;
        sortOrder?: number;
        isActive?: boolean;
        displayMode?: string;
        parentSlug?: string | null;
        showInSidebar?: boolean | null;
        showInNestedTabs?: boolean | null;
    }): Promise<CourierStatusMapDto>;
    private normalizeDisplayMode;
    private toStatusMapDto;
    resolveStatusMapping(organizationId: string, provider: string, rawStatus: string): Promise<{
        slug: string;
        label: string;
        crmStatus: string | null;
        isTerminal: boolean;
    }>;
    rotateWebhook(organizationId: string, provider: CourierWebhookProvider): Promise<PathaoIntegrationPublic | CarrybeeIntegrationPublic>;
    /** Settings.manage can copy the saved secret again without rotating the URL. */
    revealWebhookSecret(organizationId: string, provider: CourierWebhookProvider): Promise<{
        webhookSecret: string;
    }>;
    private listRecentWebhookLogs;
    private webhookPublicFields;
    private withRevealedWebhook;
    /** Create webhook URL + secret the first time credentials are saved. */
    private ensureWebhookCredentials;
    private writeWebhookCredentials;
}
//# sourceMappingURL=courier-integrations.service.d.ts.map