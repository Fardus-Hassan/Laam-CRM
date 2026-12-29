import { CourierIntegrationsService } from './courier-integrations.service';
export type CarrybeeCityDto = {
    id: string;
    name: string;
};
export type CarrybeeZoneDto = {
    id: string;
    name: string;
    cityId: string;
};
export type CarrybeeAreaDto = {
    id: string;
    name: string;
    zoneId: string;
};
export type CarrybeeStoreDto = {
    id: string;
    name: string;
    isActive: boolean;
    isApproved: boolean;
};
export declare class CarrybeeCourierService {
    private readonly integrations;
    private readonly logger;
    constructor(integrations: CourierIntegrationsService);
    private auth;
    private credentials;
    private request;
    resolveStoreId(organizationId: string): Promise<string>;
    testConnection(organizationId: string): Promise<{
        ok: true;
        storeCount: number;
    }>;
    listStores(organizationId: string): Promise<CarrybeeStoreDto[]>;
    listCities(organizationId: string): Promise<CarrybeeCityDto[]>;
    listZones(organizationId: string, cityId: string): Promise<CarrybeeZoneDto[]>;
    listAreas(organizationId: string, cityId: string, zoneId: string): Promise<CarrybeeAreaDto[]>;
    assertStoreReady(organizationId: string): Promise<string>;
    createOrder(organizationId: string, input: {
        storeId: string;
        merchantOrderId?: string;
        recipientName: string;
        recipientPhone: string;
        recipientSecondaryPhone?: string;
        recipientAddress: string;
        /** Optional — Carrybee can auto-resolve from recipient_address. */
        cityId?: number;
        zoneId?: number;
        areaId?: number;
        deliveryType?: number;
        productType?: number;
        specialInstruction?: string;
        productDescription?: string;
        itemWeight?: number;
        itemQuantity?: number;
        collectableAmount: number;
        isClosedBox?: boolean;
    }): Promise<{
        consignmentId: string;
        merchantOrderId?: string;
        collectableAmount?: string;
        codFee?: number;
        deliveryFee?: string;
    }>;
    getOrderDetails(organizationId: string, consignmentId: string): Promise<{
        consignmentId: string;
        merchantOrderId?: string;
        transferStatus: string;
        collectableAmount?: string;
        collectedAmount?: string;
        attempt?: number;
        updatedAt?: string;
    }>;
    cancelOrder(organizationId: string, consignmentId: string, cancellationReason: string): Promise<{
        ok: true;
    }>;
}
//# sourceMappingURL=carrybee-courier.service.d.ts.map