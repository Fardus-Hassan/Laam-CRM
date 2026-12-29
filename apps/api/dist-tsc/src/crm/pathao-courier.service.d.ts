import { CourierIntegrationsService } from './courier-integrations.service';
export type PathaoCityDto = {
    id: string;
    name: string;
};
export type PathaoZoneDto = {
    id: string;
    name: string;
};
export type PathaoAreaDto = {
    id: string;
    name: string;
};
export declare class PathaoCourierService {
    private readonly integrations;
    /** Token cache keyed by organizationId + clientId */
    private readonly tokenCache;
    constructor(integrations: CourierIntegrationsService);
    private credentials;
    private auth;
    private cacheKey;
    private getAccessToken;
    private pathaoGet;
    private pathaoPost;
    resolveStoreId(organizationId: string): Promise<number>;
    testConnection(organizationId: string): Promise<{
        ok: true;
        storeCount: number;
    }>;
    listStores(organizationId: string): Promise<Array<{
        id: number;
        name: string;
    }>>;
    createOrder(organizationId: string, input: {
        storeId: number;
        merchantOrderId: string;
        recipientName: string;
        recipientPhone: string;
        recipientSecondaryPhone?: string;
        recipientAddress: string;
        recipientCity?: number;
        recipientZone?: number;
        recipientArea?: number;
        deliveryType?: number;
        itemType?: number;
        specialInstruction?: string;
        itemQuantity: number;
        itemWeight?: number;
        itemDescription?: string;
        amountToCollect: number;
    }): Promise<{
        consignmentId: string;
        merchantOrderId?: string;
        orderStatus?: string;
        deliveryFee?: number;
    }>;
    cancelOrder(organizationId: string, consignmentId: string, _reason?: string): Promise<{
        ok: true;
    }>;
    getOrderInfo(organizationId: string, consignmentId: string): Promise<{
        consignmentId: string;
        merchantOrderId?: string;
        orderStatus: string;
        orderStatusSlug?: string;
        updatedAt?: string;
        /** Present once Pathao has put this parcel on a payment invoice. */
        invoiceId?: string;
    }>;
    private unwrapList;
    listCities(organizationId: string): Promise<PathaoCityDto[]>;
    listZones(organizationId: string, cityId: string): Promise<PathaoZoneDto[]>;
    listAreas(organizationId: string, zoneId: string): Promise<PathaoAreaDto[]>;
    /**
     * Phone → network delivery success (merchant Pathao history, not shop CRM orders).
     * Uses Aladdin bearer token against merchant.pathao.com/api/v1/user/success.
     */
    getUserSuccessRate(organizationId: string, phone: string): Promise<PathaoUserSuccessRate>;
}
export type PathaoUserSuccessRate = {
    total: number;
    success: number;
    failed: number;
    countsAvailable: boolean;
    rating?: string;
    raw?: unknown;
};
//# sourceMappingURL=pathao-courier.service.d.ts.map