import { type AuthUserPayload } from '../common/decorators';
import { CourierHubService } from './courier-hub.service';
declare class CourierSubmitDto {
    orderIds: string[];
    provider?: string;
}
declare class CourierSettleDto {
    orderId: string;
}
export declare class CourierHubController {
    private readonly hub;
    constructor(hub: CourierHubService);
    private actor;
    floor(user: AuthUserPayload): Promise<{
        readyCount: number;
        submittedToday: number;
        inTransit: number;
        deliveredToday: number;
        failedToday: number;
    }>;
    overview(user: AuthUserPayload): Promise<{
        accounts: {
            id: string;
            provider: "pathao" | "steadfast" | "redx" | "carrybee" | "paperfly" | "ecourier";
            label: string;
            status: "error" | "active" | "inactive";
            isDefault: boolean;
            consignmentsToday: number;
            successRate: number;
            apiKeyMasked?: string | undefined;
            lastSyncAt?: string | undefined;
        }[];
        rules: {
            defaultProvider: "pathao" | "steadfast" | "redx" | "carrybee" | "paperfly" | "ecourier";
            codEnabled: boolean;
            codChargePercent: number;
            autoSubmitOnConfirm: boolean;
        };
        inbox: {
            id: string;
            type: "failed" | "returned" | "delivered" | "picked" | "in_transit" | "submitted" | "cod_collected";
            orderId: string;
            orderNumber: string;
            consignmentId: string;
            provider: "pathao" | "steadfast" | "redx" | "carrybee" | "paperfly" | "ecourier";
            customerName: string;
            message: string;
            createdAt: string;
            isRead: boolean;
        }[];
        readyToSubmit: {
            orderId: string;
            orderNumber: string;
            customerName: string;
            district: string;
            amountBdt: number;
            status: "failed" | "ready" | "submitted";
        }[];
        stats: {
            submittedToday: number;
            inTransit: number;
            deliveredToday: number;
            failedToday: number;
            readyCount?: number | undefined;
        };
    }>;
    ready(user: AuthUserPayload, page?: string, pageSize?: string, search?: string): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).CourierSubmitItem[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    readyCount(user: AuthUserPayload): Promise<{
        count: number;
    }>;
    submit(user: AuthUserPayload, body: CourierSubmitDto): Promise<{
        submitted: number;
        failed: number;
        message: string;
    }>;
    markRead(user: AuthUserPayload, eventId: string): Promise<{
        ok: true;
    }>;
    settle(user: AuthUserPayload, body: CourierSettleDto): Promise<{
        ok: true;
    }>;
}
export {};
//# sourceMappingURL=courier-hub.controller.d.ts.map