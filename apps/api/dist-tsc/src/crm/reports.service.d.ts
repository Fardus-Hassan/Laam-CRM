import type { ChartPoint, EmployeeMetricRow, LeadSourceRow, LoginHistoryRow, MarketingReport, MarketingSpendRow, RankedProductRow, RepeatCustomerRow, ReportKpi, ReportPeriod, ReportSummary, ReportViewId, TeamTargetRow, UpsellRow, CancelledOrdersReport, OnHoldOrdersReport, UnreachableOrdersReport, CourierReport } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
/** A preset period, or an explicit window (custom range from the date picker). */
export type ReportPeriodInput = ReportPeriod | {
    from: Date;
    to: Date;
};
export declare class ReportsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    resolveRange(period: ReportPeriodInput): {
        from: Date;
        to: Date;
        period: ReportPeriod;
    };
    getSummary(organizationId: string, period: ReportPeriodInput): Promise<ReportSummary>;
    /** Sum stock-movement value for sales COGS and purchase receives in a window. */
    private sumInventoryCostMetrics;
    getSales(organizationId: string, period: ReportPeriodInput): Promise<{
        kpis: ReportKpi[];
        trend: ChartPoint[];
    }>;
    getRevenue(organizationId: string, period: ReportPeriodInput): Promise<{
        kpis: ReportKpi[];
        trend: ChartPoint[];
        breakdown: ChartPoint[];
    }>;
    getRepeatCustomers(organizationId: string, period: ReportPeriodInput): Promise<RepeatCustomerRow[]>;
    getRankedProducts(organizationId: string, type: ReportViewId, period: ReportPeriodInput): Promise<RankedProductRow[]>;
    getProductDaily(organizationId: string, period: ReportPeriodInput): Promise<ChartPoint[]>;
    getEmployees(organizationId: string, type: ReportViewId, period: ReportPeriodInput): Promise<EmployeeMetricRow[]>;
    getTeamTargets(organizationId: string, period: ReportPeriodInput): Promise<TeamTargetRow[]>;
    getMarketing(organizationId: string, period: ReportPeriodInput): Promise<MarketingReport>;
    listMarketingSpend(organizationId: string, monthKey?: string): Promise<MarketingSpendRow[]>;
    upsertMarketingSpend(organizationId: string, input: {
        monthKey: string;
        campaignName: string;
        spendBdt: number;
        notes?: string;
    }): Promise<MarketingSpendRow>;
    deleteMarketingSpend(organizationId: string, id: string): Promise<void>;
    listTargets(organizationId: string, monthKey?: string): Promise<Array<{
        id: string;
        monthKey: string;
        scope: 'agent' | 'team';
        subjectKey: string;
        subjectLabel: string;
        targetOrders: number;
        targetRevenueBdt: number;
    }>>;
    upsertTarget(organizationId: string, input: {
        monthKey: string;
        scope: 'agent' | 'team';
        subjectKey: string;
        subjectLabel: string;
        targetOrders: number;
        targetRevenueBdt: number;
    }): Promise<{
        id: string;
        monthKey: string;
        scope: "agent" | "team";
        subjectKey: string;
        subjectLabel: string;
        targetOrders: number;
        targetRevenueBdt: number;
    }>;
    deleteTarget(organizationId: string, id: string): Promise<void>;
    getLeadSources(organizationId: string, period: ReportPeriodInput): Promise<LeadSourceRow[]>;
    getUpsales(organizationId: string, period: ReportPeriodInput): Promise<UpsellRow[]>;
    getLoginHistory(organizationId: string): Promise<LoginHistoryRow[]>;
    /**
     * Cancelled orders in range, grouped by the saved cancel reason.
     * Range uses the latest cancel activity time, or updatedAt when imported
     * orders have no cancel activity.
     */
    getCancelledOrders(organizationId: string, from: Date, to: Date, range: {
        from: string;
        to: string;
    }): Promise<CancelledOrdersReport>;
    /**
     * On Hold orders in range, grouped by the saved hold reason.
     * Range uses the latest hold activity time, or updatedAt when imported
     * orders have no hold activity.
     */
    getOnHoldOrders(organizationId: string, from: Date, to: Date, range: {
        from: string;
        to: string;
    }): Promise<OnHoldOrdersReport>;
    private getReasonGroupedOrders;
    private readUnreachableStatuses;
    private reportOrganization;
    /**
     * Orders currently in the saved unreachable statuses, grouped by status.
     * Range uses the latest matching status-change time, or updatedAt.
     */
    getUnreachableOrders(organizationId: string, from: Date, to: Date, range: {
        from: string;
        to: string;
    }): Promise<UnreachableOrdersReport>;
    saveUnreachableStatuses(organizationId: string, statuses: string[]): Promise<{
        selectedStatuses: string[];
    }>;
    private readCourierStatuses;
    private courierLabel;
    private courierPercent;
    /**
     * Each saved status is a column. Rows are couriers.
     * Range uses the latest matching status-change time, or updatedAt.
     * Percentage is that status count divided by the row total.
     */
    getCourierReport(organizationId: string, from: Date, to: Date, range: {
        from: string;
        to: string;
    }): Promise<CourierReport>;
    saveCourierReportStatuses(organizationId: string, statuses: string[]): Promise<{
        selectedStatuses: string[];
    }>;
    getPlatform(_organizationId: string): Promise<{
        kpis: ReportKpi[];
        trend: ChartPoint[];
    }>;
    private loadOrders;
    private rankSoldProducts;
    private rankReturnedProducts;
    private rankPurchasedProducts;
    private rankStock;
    private revenueByCategory;
    private aggregateAgents;
    private dailyTrend;
    private money;
    private pctChange;
    private monthKey;
    private monthBounds;
    private monthKeysInRange;
    private targetProgress;
    private computeTeamActuals;
}
//# sourceMappingURL=reports.service.d.ts.map