import type { CampaignPlatform, CampaignStatus } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { CampaignsService } from './campaigns.service';
declare class CreateCampaignDto {
    name: string;
    status?: CampaignStatus;
    platform?: CampaignPlatform;
    budgetBdt?: number;
    startDate?: string;
    endDate?: string | null;
    notes?: string | null;
    landingPageName?: string | null;
    landingPageUrl?: string | null;
}
declare class UpdateCampaignDto {
    name?: string;
    status?: CampaignStatus;
    platform?: CampaignPlatform;
    budgetBdt?: number;
    startDate?: string;
    endDate?: string | null;
    notes?: string | null;
    landingPageName?: string | null;
    landingPageUrl?: string | null;
}
export declare class CampaignsController {
    private readonly campaigns;
    constructor(campaigns: CampaignsService);
    overview(user: AuthUserPayload): Promise<{
        campaigns: {
            id: string;
            name: string;
            status: "active" | "paused" | "ended";
            platform: "facebook" | "google" | "instagram";
            spendBdt: number;
            budgetBdt: number;
            leads: number;
            orders: number;
            revenueBdt: number;
            roas: number;
            startDate: string;
            endDate?: string | undefined;
            notes?: string | undefined;
            landingPageName?: string | undefined;
            landingPageUrl?: string | undefined;
        }[];
        totalSpendBdt: number;
        totalRevenueBdt: number;
        avgRoas: number;
        totalLeads: number;
        landingPages: {
            id: string;
            name: string;
            url: string;
            visits: number;
            conversions: number;
            conversionRate: number;
        }[];
    }>;
    list(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        status: "active" | "paused" | "ended";
        platform: "facebook" | "google" | "instagram";
        spendBdt: number;
        budgetBdt: number;
        leads: number;
        orders: number;
        revenueBdt: number;
        roas: number;
        startDate: string;
        endDate?: string | undefined;
        notes?: string | undefined;
        landingPageName?: string | undefined;
        landingPageUrl?: string | undefined;
    }[]>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        name: string;
        status: "active" | "paused" | "ended";
        platform: "facebook" | "google" | "instagram";
        spendBdt: number;
        budgetBdt: number;
        leads: number;
        orders: number;
        revenueBdt: number;
        roas: number;
        startDate: string;
        endDate?: string | undefined;
        notes?: string | undefined;
        landingPageName?: string | undefined;
        landingPageUrl?: string | undefined;
    }>;
    create(user: AuthUserPayload, body: CreateCampaignDto): Promise<{
        id: string;
        name: string;
        status: "active" | "paused" | "ended";
        platform: "facebook" | "google" | "instagram";
        spendBdt: number;
        budgetBdt: number;
        leads: number;
        orders: number;
        revenueBdt: number;
        roas: number;
        startDate: string;
        endDate?: string | undefined;
        notes?: string | undefined;
        landingPageName?: string | undefined;
        landingPageUrl?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateCampaignDto): Promise<{
        id: string;
        name: string;
        status: "active" | "paused" | "ended";
        platform: "facebook" | "google" | "instagram";
        spendBdt: number;
        budgetBdt: number;
        leads: number;
        orders: number;
        revenueBdt: number;
        roas: number;
        startDate: string;
        endDate?: string | undefined;
        notes?: string | undefined;
        landingPageName?: string | undefined;
        landingPageUrl?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<void>;
}
export {};
//# sourceMappingURL=campaigns.controller.d.ts.map