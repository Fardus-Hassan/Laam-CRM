import { type AuthUserPayload } from '../common/decorators';
import { CarrybeeCourierService } from './carrybee-courier.service';
import { BdCourierService } from './bdcourier.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import { PathaoCourierService } from './pathao-courier.service';
declare class UpsertPathaoDto {
    enabled?: boolean;
    environment?: 'sandbox' | 'live';
    storeId?: string | null;
    clientId?: string;
    clientSecret?: string;
    username?: string;
    password?: string;
    baseUrl?: string;
    syncIntervalSec?: number;
}
declare class UpsertCarrybeeDto {
    enabled?: boolean;
    environment?: 'sandbox' | 'live';
    storeId?: string | null;
    clientId?: string;
    clientSecret?: string;
    clientContext?: string;
    baseUrl?: string;
    syncIntervalSec?: number;
    webhookHandshakeValue?: string;
}
declare class UpsertBdCourierDto {
    enabled?: boolean;
    apiKey?: string;
}
declare class UpsertStatusMapDto {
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
}
export declare class CourierIntegrationsController {
    private readonly integrations;
    private readonly pathao;
    private readonly carrybee;
    private readonly bdcourier;
    constructor(integrations: CourierIntegrationsService, pathao: PathaoCourierService, carrybee: CarrybeeCourierService, bdcourier: BdCourierService);
    getPathao(user: AuthUserPayload): Promise<import("./courier-integrations.service").PathaoIntegrationPublic>;
    upsertPathao(user: AuthUserPayload, body: UpsertPathaoDto): Promise<import("./courier-integrations.service").PathaoIntegrationPublic>;
    disconnectPathao(user: AuthUserPayload): Promise<import("./courier-integrations.service").PathaoIntegrationPublic>;
    testPathao(user: AuthUserPayload): Promise<{
        ok: true;
        storeCount: number;
    }>;
    rotatePathaoWebhook(user: AuthUserPayload): Promise<import("./courier-integrations.service").PathaoIntegrationPublic | import("./courier-integrations.service").CarrybeeIntegrationPublic>;
    revealPathaoWebhookSecret(user: AuthUserPayload): Promise<{
        webhookSecret: string;
    }>;
    listStores(user: AuthUserPayload): Promise<{
        id: number;
        name: string;
    }[]>;
    listStatusMaps(user: AuthUserPayload): Promise<import("./courier-integrations.service").CourierStatusMapDto[]>;
    upsertStatusMap(user: AuthUserPayload, body: UpsertStatusMapDto): Promise<import("./courier-integrations.service").CourierStatusMapDto>;
    patchStatusMap(user: AuthUserPayload, id: string, body: UpsertStatusMapDto): Promise<import("./courier-integrations.service").CourierStatusMapDto>;
    getCarrybee(user: AuthUserPayload): Promise<import("./courier-integrations.service").CarrybeeIntegrationPublic>;
    upsertCarrybee(user: AuthUserPayload, body: UpsertCarrybeeDto): Promise<import("./courier-integrations.service").CarrybeeIntegrationPublic>;
    disconnectCarrybee(user: AuthUserPayload): Promise<import("./courier-integrations.service").CarrybeeIntegrationPublic>;
    testCarrybee(user: AuthUserPayload): Promise<{
        ok: true;
        storeCount: number;
    }>;
    rotateCarrybeeWebhook(user: AuthUserPayload): Promise<import("./courier-integrations.service").PathaoIntegrationPublic | import("./courier-integrations.service").CarrybeeIntegrationPublic>;
    revealCarrybeeWebhookSecret(user: AuthUserPayload): Promise<{
        webhookSecret: string;
    }>;
    listCarrybeeStores(user: AuthUserPayload): Promise<import("./carrybee-courier.service").CarrybeeStoreDto[]>;
    listCarrybeeStatusMaps(user: AuthUserPayload): Promise<import("./courier-integrations.service").CourierStatusMapDto[]>;
    upsertCarrybeeStatusMap(user: AuthUserPayload, body: UpsertStatusMapDto): Promise<import("./courier-integrations.service").CourierStatusMapDto>;
    patchCarrybeeStatusMap(user: AuthUserPayload, id: string, body: UpsertStatusMapDto): Promise<import("./courier-integrations.service").CourierStatusMapDto>;
    getBdCourier(user: AuthUserPayload): Promise<import("./courier-integrations.service").BdCourierIntegrationPublic>;
    upsertBdCourier(user: AuthUserPayload, body: UpsertBdCourierDto): Promise<import("./courier-integrations.service").BdCourierIntegrationPublic>;
    disconnectBdCourier(user: AuthUserPayload): Promise<import("./courier-integrations.service").BdCourierIntegrationPublic>;
    testBdCourier(user: AuthUserPayload): Promise<{
        ok: true;
        message: string;
    }>;
    getBdCourierPlan(user: AuthUserPayload): Promise<{
        hasSubscription: boolean;
        planId: number | null;
        planName: string | null;
        planType: string | null;
        isFree: boolean | null;
        status: string;
        nextDueDate: string | null;
        expiresAt: string | null;
        daysRemaining: number | null;
        frequency: string | null;
        price: number | null;
        apiCalls: number;
        paidCalls: number;
        callLimit: number | null;
        paidLimit: number | null;
        remainingFreeCalls: number | null;
        remainingPaidCalls: number | null;
        fetchedAt: string;
    }>;
}
export {};
//# sourceMappingURL=courier-integrations.controller.d.ts.map