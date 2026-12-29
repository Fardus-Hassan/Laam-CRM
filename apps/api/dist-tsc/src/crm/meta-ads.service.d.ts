import type { MetaAdsDashboard, MetaAdsLevel, MetaAdsRealSales, MetaAdsList, MetaAdsSettings, MetaAdsSummary, MetaAdsSyncRequest, MetaAdsSyncResult, MetaAdsTestResult, UpdateMetaAdsSettings } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { MetaCapiService } from './meta-capi.service';
export declare class MetaAdsService {
    private readonly prisma;
    private readonly capi?;
    private readonly logger;
    private readonly syncing;
    constructor(prisma: PrismaService, capi?: MetaCapiService | undefined);
    getSettings(organizationId: string): Promise<MetaAdsSettings>;
    saveSettings(organizationId: string, payload: UpdateMetaAdsSettings): Promise<MetaAdsSettings>;
    testConnection(organizationId: string): Promise<MetaAdsTestResult>;
    sync(organizationId: string, request?: MetaAdsSyncRequest): Promise<MetaAdsSyncResult>;
    dashboard(organizationId: string, query: {
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        adAccountIds?: string[];
        status?: string;
        locations?: string[];
        genders?: string[];
        ages?: string[];
        objectives?: string[];
        cprOp?: 'gte' | 'eq' | 'lte';
        cpr?: number;
    }): Promise<MetaAdsDashboard>;
    realSales(organizationId: string, query: {
        from: string;
        to: string;
        compareFrom: string;
        compareTo: string;
        adAccountIds?: string[];
        status?: string;
        districts?: string[];
        objectives?: string[];
        cprOp?: 'gte' | 'eq' | 'lte';
        cpr?: number;
    }): Promise<MetaAdsRealSales>;
    summary(organizationId: string, from: string, to: string, objectives?: string[]): Promise<MetaAdsSummary>;
    list(organizationId: string, query: {
        level: MetaAdsLevel;
        from: string;
        to: string;
        compareFrom?: string;
        compareTo?: string;
        q?: string;
        status?: string;
        adAccountId?: string;
        adAccountIds?: string[];
        locations?: string[];
        genders?: string[];
        ages?: string[];
        objectives?: string[];
        cprOp?: 'gte' | 'eq' | 'lte';
        cpr?: number;
        page?: number;
        pageSize?: number;
        sort?: string;
        order?: 'asc' | 'desc';
    }): Promise<MetaAdsList>;
    /** Background tick. Skips orgs that are not turned on. */
    syncEnabledOrganizations(): Promise<void>;
    private requireReady;
    private token;
    private toSettings;
    getFx(organizationId: string): Promise<{
        usdToBdt: number | null;
    }>;
    setFx(organizationId: string, usdToBdt: number | null): Promise<{
        usdToBdt: number | null;
    }>;
    private assertRange;
    private dhakaBounds;
    private loadRealSalesOrders;
    private realSalesMetrics;
    private listObjectives;
    private campaignTotals;
    /** Campaign budget when Meta set one. Otherwise the sum of that campaign's ad set daily budgets. */
    private fillCampaignBudgetsFromAdsets;
    private adsetDailyBudgetSums;
    private syncRange;
    private syncAccountIds;
    private syncAdAccount;
    private markError;
    private fetchAccountName;
    private fetchObjectMeta;
    private fetchInsights;
    private collectPages;
    private upsertInsights;
    /** Replaces age-gender rows for the campaigns Meta returned. Totals and location rows stay. */
    private replaceAudienceInsights;
    private applyObjectives;
    private getJson;
}
//# sourceMappingURL=meta-ads.service.d.ts.map