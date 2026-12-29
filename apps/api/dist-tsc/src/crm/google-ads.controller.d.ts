import { type AuthUserPayload } from '../common/decorators';
import { GoogleAdsService } from './google-ads.service';
export declare class GoogleAdsController {
    private readonly google;
    constructor(google: GoogleAdsService);
    settings(user: AuthUserPayload): Promise<{
        enabled: boolean;
        customerIds: string[];
        loginCustomerId: string | null;
        clientId: string | null;
        accountNames: Record<string, string>;
        hasClientSecret: boolean;
        hasDeveloperToken: boolean;
        hasRefreshToken: boolean;
        currency: "USD" | "BDT";
        lastTestedAt: string | null;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
    }>;
    saveSettings(user: AuthUserPayload, body: unknown): Promise<{
        enabled: boolean;
        customerIds: string[];
        loginCustomerId: string | null;
        clientId: string | null;
        accountNames: Record<string, string>;
        hasClientSecret: boolean;
        hasDeveloperToken: boolean;
        hasRefreshToken: boolean;
        currency: "USD" | "BDT";
        lastTestedAt: string | null;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
    }>;
    test(user: AuthUserPayload): Promise<{
        ok: boolean;
        accounts: {
            id: string;
            name: string;
        }[];
    }>;
    sync(user: AuthUserPayload, body: unknown): Promise<{
        syncedAt: string;
        accounts: number;
        rows: number;
        failed?: string[] | undefined;
    }>;
    dashboard(user: AuthUserPayload, from: string, to: string, compareFrom: string, compareTo: string, customerIds?: string, status?: string, objectives?: string, cprOp?: string, cpr?: string): Promise<{
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        connected: boolean;
        currency: "USD" | "BDT";
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
        sample: boolean;
        accounts: {
            id: string;
            name: string;
        }[];
        objectives: string[];
        items: {
            compare: {
                purchases: number;
                costPerPurchase: number;
                spend: number;
                purchaseValue: number;
                roas: number;
                ctr: number;
                cpm: number;
                impressions: number;
                clicks: number;
            };
            change: {
                purchases: number | null;
                costPerPurchase: number | null;
                spend: number | null;
                purchaseValue: number | null;
                roas: number | null;
                ctr: number | null;
                cpm: number | null;
            };
            purchases: number;
            costPerPurchase: number;
            spend: number;
            purchaseValue: number;
            roas: number;
            ctr: number;
            cpm: number;
            impressions: number;
            clicks: number;
            customerId: string;
            accountName: string | null;
            campaignId: string;
            campaignName: string;
            status: string | null;
            objective: string | null;
            dailyBudget: number | null;
        }[];
    }>;
    rows(user: AuthUserPayload, level: string, from: string, to: string, compareFrom?: string, compareTo?: string, q?: string, status?: string, customerIds?: string, objectives?: string, cprOp?: string, cpr?: string, page?: string, pageSize?: string, sort?: string, order?: string): Promise<{
        from: string;
        to: string;
        level: "campaign" | "adgroup" | "ad";
        items: {
            objectId: string;
            objectName: string;
            customerId: string;
            accountName: string | null;
            campaignId: string | null;
            campaignName: string | null;
            adgroupId: string | null;
            adgroupName: string | null;
            status: string | null;
            objective: string | null;
            dailyBudget: number | null;
            spend: number;
            impressions: number;
            clicks: number;
            purchases: number;
            purchaseValue: number;
            ctr: number;
            cpm: number;
            costPerPurchase: number;
            roas: number;
            compare: {
                purchases: number;
                costPerPurchase: number;
                spend: number;
                purchaseValue: number;
                roas: number;
                ctr: number;
                cpm: number;
            };
            change: {
                purchases: number | null;
                costPerPurchase: number | null;
                spend: number | null;
                purchaseValue: number | null;
                roas: number | null;
                ctr: number | null;
                cpm: number | null;
            };
        }[];
        total: number;
        page: number;
        pageSize: number;
        totals: {
            count: number;
            spend: number;
            impressions: number;
            clicks: number;
            purchases: number;
            purchaseValue: number;
        };
        currency: "USD" | "BDT";
        sample: boolean;
        connected: boolean;
        lastSyncAt: string | null;
        accounts: {
            id: string;
            name: string;
        }[];
        objectives: string[];
    }>;
    realSales(user: AuthUserPayload, from: string, to: string, compareFrom: string, compareTo: string, customerIds?: string, status?: string, districts?: string, objectives?: string, cprOp?: string, cpr?: string): Promise<{
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        connected: boolean;
        currency: "USD" | "BDT";
        lastSyncAt: string | null;
        lastError: string | null;
        sample: boolean;
        accounts: {
            id: string;
            name: string;
        }[];
        districts: string[];
        objectives: string[];
        items: {
            compare: {
                orders: number;
                googleOrders: number;
                courierSubmitted: number;
                courierSubmittedAmount: number;
                spend: number;
                costPerPurchase: number;
                roas: number;
                conversion: number;
            };
            change: {
                orders: number | null;
                googleOrders: number | null;
                courierSubmitted: number | null;
                courierSubmittedAmount: number | null;
                spend: number | null;
                costPerPurchase: number | null;
                roas: number | null;
                conversion: number | null;
            };
            orders: number;
            googleOrders: number;
            courierSubmitted: number;
            courierSubmittedAmount: number;
            spend: number;
            costPerPurchase: number;
            roas: number;
            conversion: number;
            customerId: string;
            accountName: string | null;
            campaignId: string;
            campaignName: string;
            status: string | null;
            dailyBudget: number | null;
            matched: boolean;
            statuses: {
                incomplete: number;
                pending: number;
                confirmed: number;
                processing: number;
                in_courier: number;
                delivered: number;
                returned: number;
                cancelled: number;
                other: number;
            };
        }[];
    }>;
}
//# sourceMappingURL=google-ads.controller.d.ts.map