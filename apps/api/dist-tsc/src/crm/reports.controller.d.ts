import type { ReportPeriod, ReportViewId } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { ReportsService } from './reports.service';
declare class PeriodQuery {
    period?: ReportPeriod;
    /** With period=custom: calendar days (YYYY-MM-DD) in `tz`. */
    from?: string;
    to?: string;
    tz?: string;
}
declare class SaveUnreachableStatusesDto {
    statuses: string[];
}
declare class CancelledOrdersQuery {
    from?: string;
    to?: string;
    tz?: string;
}
declare class MonthQuery {
    monthKey?: string;
}
declare class UpsertSpendDto {
    monthKey: string;
    campaignName: string;
    spendBdt: number;
    notes?: string;
}
declare class UpsertTargetDto {
    monthKey: string;
    scope: 'agent' | 'team';
    subjectKey: string;
    subjectLabel: string;
    targetOrders: number;
    targetRevenueBdt: number;
}
export declare class ReportsController {
    private readonly reports;
    constructor(reports: ReportsService);
    private period;
    private reasonReportRange;
    getCancelledOrders(user: AuthUserPayload, query: CancelledOrdersQuery): Promise<{
        from: string;
        to: string;
        total: number;
        rows: {
            serial: number;
            reason: string;
            count: number;
            percentage: number;
        }[];
        organization: {
            name: string;
            address: string;
            district: string;
            phone: string;
            logoUrl: string | null;
        };
    }>;
    getOnHoldOrders(user: AuthUserPayload, query: CancelledOrdersQuery): Promise<{
        from: string;
        to: string;
        total: number;
        rows: {
            serial: number;
            reason: string;
            count: number;
            percentage: number;
        }[];
        organization: {
            name: string;
            address: string;
            district: string;
            phone: string;
            logoUrl: string | null;
        };
    }>;
    getUnreachableOrders(user: AuthUserPayload, query: CancelledOrdersQuery): Promise<{
        from: string;
        to: string;
        total: number;
        rows: {
            serial: number;
            reason: string;
            count: number;
            percentage: number;
        }[];
        organization: {
            name: string;
            address: string;
            district: string;
            phone: string;
            logoUrl: string | null;
        };
        selectedStatuses: string[];
        availableStatuses: {
            slug: string;
            label: string;
        }[];
    }>;
    saveUnreachableStatuses(user: AuthUserPayload, body: SaveUnreachableStatusesDto): Promise<{
        selectedStatuses: string[];
    }>;
    getCourierReport(user: AuthUserPayload, query: CancelledOrdersQuery): Promise<{
        from: string;
        to: string;
        columns: {
            slug: string;
            label: string;
        }[];
        rows: {
            courier: string;
            courierLabel: string;
            counts: Record<string, {
                count: number;
                percentage: number;
            }>;
            total: number;
        }[];
        totals: {
            counts: Record<string, {
                count: number;
                percentage: number;
            }>;
            total: number;
        };
        selectedStatuses: string[];
        availableStatuses: {
            slug: string;
            label: string;
        }[];
        organization: {
            name: string;
            address: string;
            district: string;
            phone: string;
            logoUrl: string | null;
        };
    }>;
    saveCourierReportStatuses(user: AuthUserPayload, body: SaveUnreachableStatusesDto): Promise<{
        selectedStatuses: string[];
    }>;
    getSummary(user: AuthUserPayload, query: PeriodQuery): Promise<{
        period: "7d" | "custom" | "30d" | "90d" | "ytd";
        kpis: {
            id: string;
            label: string;
            value: string;
            change?: number | undefined;
            hint?: string | undefined;
        }[];
        revenueTrend: {
            label: string;
            value: number;
        }[];
        ordersTrend: {
            label: string;
            value: number;
        }[];
        topProducts: {
            id: string;
            name: string;
            units: number;
            revenueBdt: number;
        }[];
        recentHighlights: {
            id: string;
            label: string;
            value: string;
        }[];
    }>;
    getSales(user: AuthUserPayload, query: PeriodQuery): Promise<{
        kpis: import("@laam/types", { with: { "resolution-mode": "import" } }).ReportKpi[];
        trend: import("@laam/types", { with: { "resolution-mode": "import" } }).ChartPoint[];
    }>;
    getRevenue(user: AuthUserPayload, query: PeriodQuery): Promise<{
        kpis: import("@laam/types", { with: { "resolution-mode": "import" } }).ReportKpi[];
        trend: import("@laam/types", { with: { "resolution-mode": "import" } }).ChartPoint[];
        breakdown: import("@laam/types", { with: { "resolution-mode": "import" } }).ChartPoint[];
    }>;
    getRepeatCustomers(user: AuthUserPayload, query: PeriodQuery): Promise<{
        id: string;
        name: string;
        mobile: string;
        orderCount: number;
        totalSpentBdt: number;
        lastOrderDate: string;
        avgDaysBetween?: number | undefined;
    }[]>;
    getRankedProducts(user: AuthUserPayload, type: ReportViewId, query: PeriodQuery): Promise<{
        rank: number;
        id: string;
        name: string;
        value: number;
        sku?: string | undefined;
        secondaryValue?: number | undefined;
        unit?: string | undefined;
    }[]>;
    getProductDaily(user: AuthUserPayload, query: PeriodQuery): Promise<{
        label: string;
        value: number;
    }[]>;
    getEmployees(user: AuthUserPayload, type: ReportViewId, query: PeriodQuery): Promise<{
        id: string;
        name: string;
        role: string;
        orders: number;
        revenueBdt: number;
        conversionRate?: number | undefined;
        avgOrderValue?: number | undefined;
        activities?: number | undefined;
    }[]>;
    getTeamTargets(user: AuthUserPayload, query: PeriodQuery): Promise<{
        id: string;
        name: string;
        targetOrders: number;
        actualOrders: number;
        targetRevenueBdt: number;
        actualRevenueBdt: number;
        progressPercent: number;
    }[]>;
    listTargets(user: AuthUserPayload, query: MonthQuery): Promise<{
        id: string;
        monthKey: string;
        scope: "agent" | "team";
        subjectKey: string;
        subjectLabel: string;
        targetOrders: number;
        targetRevenueBdt: number;
    }[]>;
    upsertTarget(user: AuthUserPayload, body: UpsertTargetDto): Promise<{
        id: string;
        monthKey: string;
        scope: "agent" | "team";
        subjectKey: string;
        subjectLabel: string;
        targetOrders: number;
        targetRevenueBdt: number;
    }>;
    deleteTarget(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    getMarketing(user: AuthUserPayload, query: PeriodQuery): Promise<{
        spendBdt: number;
        revenueBdt: number;
        roas: number;
        leads: number;
        orders: number;
        trend: {
            label: string;
            bar: number;
            line: number;
        }[];
        campaigns: {
            id: string;
            name: string;
            spendBdt: number;
            revenueBdt: number;
            roas: number;
            orders: number;
        }[];
    }>;
    listSpend(user: AuthUserPayload, query: MonthQuery): Promise<{
        id: string;
        monthKey: string;
        campaignName: string;
        spendBdt: number;
        notes?: string | undefined;
    }[]>;
    upsertSpend(user: AuthUserPayload, body: UpsertSpendDto): Promise<{
        id: string;
        monthKey: string;
        campaignName: string;
        spendBdt: number;
        notes?: string | undefined;
    }>;
    deleteSpend(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    getLeadSources(user: AuthUserPayload, query: PeriodQuery): Promise<{
        source: string;
        leads: number;
        orders: number;
        conversionRate: number;
        revenueBdt: number;
    }[]>;
    getUpsales(user: AuthUserPayload, query: PeriodQuery): Promise<{
        id: string;
        baseProduct: string;
        upsellProduct: string;
        count: number;
        revenueBdt: number;
        rate: number;
    }[]>;
    getLoginHistory(user: AuthUserPayload): Promise<{
        id: string;
        userName: string;
        email: string;
        ip: string;
        device: string;
        loggedInAt: string;
        status: "failed" | "success";
    }[]>;
    getPlatform(user: AuthUserPayload): Promise<{
        kpis: import("@laam/types", { with: { "resolution-mode": "import" } }).ReportKpi[];
        trend: import("@laam/types", { with: { "resolution-mode": "import" } }).ChartPoint[];
    }>;
}
export {};
//# sourceMappingURL=reports.controller.d.ts.map