import { type AuthUserPayload } from '../common/decorators';
import { MetaAdsService } from './meta-ads.service';
export declare class MetaAdsController {
    private readonly meta;
    constructor(meta: MetaAdsService);
    settings(user: AuthUserPayload): Promise<{
        enabled: boolean;
        adAccountIds: string[];
        accountNames: Record<string, string>;
        hasAccessToken: boolean;
        pixelId: string | null;
        hasCapiToken: boolean;
        saleBasis: "delivered" | "confirm";
        lastTestedAt: string | null;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
        usdToBdt: number | null;
    }>;
    saveSettings(user: AuthUserPayload, body: unknown): Promise<{
        enabled: boolean;
        adAccountIds: string[];
        accountNames: Record<string, string>;
        hasAccessToken: boolean;
        pixelId: string | null;
        hasCapiToken: boolean;
        saleBasis: "delivered" | "confirm";
        lastTestedAt: string | null;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
        usdToBdt: number | null;
    }>;
    test(user: AuthUserPayload): Promise<{
        ok: boolean;
        accounts: {
            id: string;
            name: string;
            currency: string | null;
            error?: string | undefined;
        }[];
        pixel?: {
            ok: boolean;
            name: string | null;
            error?: string | undefined;
        } | undefined;
    }>;
    fx(user: AuthUserPayload): Promise<{
        usdToBdt: number | null;
    }>;
    saveFx(user: AuthUserPayload, body: unknown): Promise<{
        usdToBdt: number | null;
    }>;
    sync(user: AuthUserPayload, body: unknown): Promise<{
        syncedAt: string;
        accounts: number;
        rows: number;
        failed?: string[] | undefined;
    }>;
    dashboard(user: AuthUserPayload, from: string, to: string, compareFrom: string, compareTo: string, adAccountIds?: string, status?: string, locations?: string, genders?: string, ages?: string, objectives?: string, cprOp?: string, cpr?: string): Promise<{
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        connected: boolean;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
        accounts: {
            id: string;
            name: string;
        }[];
        locations: string[];
        objectives: string[];
        audienceReady: boolean;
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
            adAccountId: string;
            accountName: string | null;
            campaignId: string;
            campaignName: string;
            status: string | null;
            dailyBudget: number | null;
        }[];
    }>;
    realSales(user: AuthUserPayload, from: string, to: string, compareFrom: string, compareTo: string, adAccountIds?: string, status?: string, districts?: string, objectives?: string, cprOp?: string, cpr?: string): Promise<{
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        connected: boolean;
        lastSyncAt: string | null;
        lastError: string | null;
        accounts: {
            id: string;
            name: string;
        }[];
        districts: string[];
        objectives: string[];
        items: {
            compare: {
                orders: number;
                metaOrders: number;
                courierSubmitted: number;
                courierSubmittedAmount: number;
                spend: number;
                costPerPurchase: number;
                roas: number;
                conversion: number;
            };
            change: {
                orders: number | null;
                metaOrders: number | null;
                courierSubmitted: number | null;
                courierSubmittedAmount: number | null;
                spend: number | null;
                costPerPurchase: number | null;
                roas: number | null;
                conversion: number | null;
            };
            orders: number;
            metaOrders: number;
            courierSubmitted: number;
            courierSubmittedAmount: number;
            spend: number;
            costPerPurchase: number;
            roas: number;
            conversion: number;
            adAccountId: string;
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
    summary(user: AuthUserPayload, from: string, to: string, objectives?: string): Promise<{
        from: string;
        to: string;
        spend: number;
        impressions: number;
        clicks: number;
        reach: number;
        purchases: number;
        purchaseValue: number;
        ctr: number;
        cpc: number;
        cpm: number;
        connected: boolean;
        lastSyncAt: string | null;
        lastError: string | null;
        syncDays: number;
        accounts: {
            id: string;
            name: string;
        }[];
        objectives: string[];
        locations: string[];
        audienceReady: boolean;
    }>;
    rows(user: AuthUserPayload, level: string, from: string, to: string, compareFrom?: string, compareTo?: string, q?: string, status?: string, adAccountId?: string, adAccountIds?: string, locations?: string, genders?: string, ages?: string, objectives?: string, cprOp?: string, cpr?: string, page?: string, pageSize?: string, sort?: string, order?: string): Promise<{
        from: string;
        to: string;
        level: "campaign" | "ad" | "adset";
        items: {
            objectId: string;
            objectName: string;
            adAccountId: string;
            accountName: string | null;
            campaignId: string | null;
            campaignName: string | null;
            adsetId: string | null;
            adsetName: string | null;
            status: string | null;
            dailyBudget: number | null;
            spend: number;
            impressions: number;
            clicks: number;
            reach: number;
            purchases: number;
            purchaseValue: number;
            ctr: number;
            cpc: number;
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
    }>;
}
//# sourceMappingURL=meta-ads.controller.d.ts.map