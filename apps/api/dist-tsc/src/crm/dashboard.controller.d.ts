import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { DistrictSalesService } from './district-sales.service';
import { IncentiveService } from './incentive.service';
import { OrderStatusChartService } from './order-status-chart.service';
export declare class DashboardController {
    private readonly incentive;
    private readonly districtSales;
    private readonly orderStatusChart;
    private readonly permissions;
    constructor(incentive: IncentiveService, districtSales: DistrictSalesService, orderStatusChart: OrderStatusChartService, permissions: PermissionResolverService);
    getDistrictSales(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        from: string;
        to: string;
        totals: {
            orders: number;
            amount: number;
        };
        unassigned: {
            orders: number;
            amount: number;
        };
        districts: import("./district-sales.service").DistrictSalesRow[];
    }>;
    getOrderStatus(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderSource(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderTrend(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        grain: "week" | "day" | "hour";
        total: number;
        amount: number;
        submitted: number;
        points: {
            from: string;
            to: string;
            label: string;
            orders: number;
            amount: number;
            submitted: number;
            days?: {
                date: string;
                label: string;
                orders: number;
                amount: number;
                submitted: number;
            }[] | undefined;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderCourier(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderPayment(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderAgent(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderOutcome(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderAging(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        open: number;
        stuck: number;
        buckets: {
            slug: "fresh" | "d1" | "d2" | "d3";
            label: string;
            hoursMin: number;
            hoursMax: number | null;
            count: number;
        }[];
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            stuckCount: number;
            avgIdleHours: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderProducts(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        quantity: number;
        amount: number;
        rows: {
            slug: string;
            productId: string | null;
            name: string;
            quantity: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderUnbooked(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        open: number;
        stuck: number;
        buckets: {
            slug: "fresh" | "d1" | "d2" | "d3";
            label: string;
            hoursMin: number;
            hoursMax: number | null;
            count: number;
        }[];
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            stuckCount: number;
            avgIdleHours: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderCod(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        count: number;
        amount: number;
        periodAmount: number;
        sharePercent: number;
        sample?: boolean | undefined;
    }>;
    getOrderRepeat(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        newCount: number;
        newAmount: number;
        repeatCount: number;
        repeatAmount: number;
        sample?: boolean | undefined;
    }>;
    getOrderCourierOutcome(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        rows: {
            slug: string;
            label: string;
            booked: number;
            success: number;
            returned: number;
            cancelled: number;
            successPercent: number;
            returnPercent: number;
            cancelPercent: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderBookFail(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        count: number;
        amount: number;
        latestError: string | null;
        rows: {
            slug: string;
            label: string;
            count: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getOrderUnassigned(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        count: number;
        amount: number;
        sharePercent: number;
        sample?: boolean | undefined;
    }>;
    getOrderHold(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        total: number;
        amount: number;
        due: number;
        rows: {
            slug: string;
            label: string;
            color: string;
            count: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getAgentMe(user: AuthUserPayload, websiteStoreIds?: string): Promise<{
        today: string;
        yesterday: string;
        metrics: {
            id: string;
            label: string;
            value: number;
            previous: number;
            changePercent: number;
            trend: "up" | "down" | "neutral";
        }[];
        sample?: boolean | undefined;
    }>;
    getAgentCompare(user: AuthUserPayload, from?: string, to?: string, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        grain: "week" | "day" | "hour";
        currentFrom: string;
        currentTo: string;
        previousFrom: string;
        previousTo: string;
        currentTotal: number;
        previousTotal: number;
        currentAmount: number;
        previousAmount: number;
        changePercent: number;
        trend: "up" | "down" | "neutral";
        points: {
            label: string;
            from: string;
            to: string;
            currentOrders: number;
            previousOrders: number;
            currentAmount: number;
            previousAmount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getAgentTeamRank(user: AuthUserPayload, yearMonth?: string, teamId?: string): Promise<{
        teamName: string | null;
        teamSize: number;
        myRank: number | null;
        teamAveragePayable: number;
        planName: string | null;
        metricType: string | null;
        yearMonth: string;
        selectedTeamId: string | null;
        canPickTeam: boolean;
        selectableTeams: Array<{
            id: string;
            name: string;
        }>;
        rows: Array<{
            id: string;
            rank: number;
            name: string;
            actionValue: number;
            payableValue: number;
            incentiveBdt: number;
            matchedSlabLabel: string | null;
            isMe: boolean;
        }>;
    }>;
    getAgentKpi(user: AuthUserPayload): Promise<{
        hasPlan: boolean;
        yearMonth: string;
        planName: string | null;
        metricType: string | null;
        actualValue: number;
        actionValue?: number;
        payableValue?: number;
        rank?: number | null;
        teamSize?: number;
        monthlyTarget: number | null;
        incentiveBdt: number;
        nextSlabLabel: string | null;
        nextSlabTarget: number | null;
        remainingToNext: number | null;
        nextPayoutDate: string;
        slabs: Array<{
            id: string;
            label: string;
            monthlyTarget: number;
            incentiveBdt: number;
            reached: boolean;
            isCurrent: boolean;
            isNext: boolean;
        }>;
    }>;
    getTeamKpiPerformance(user: AuthUserPayload, yearMonth?: string, teamId?: string): Promise<{
        teamName: string | null;
        selectedTeamId: string | null;
        canPickTeam: boolean;
        selectableTeams: Array<{
            id: string;
            name: string;
        }>;
        yearMonth: string;
        planName: string | null;
        metricType: string | null;
        agentCount: number;
        totalActions: number;
        totalPayable: number;
        totalIncentiveBdt: number;
        points: Array<{
            date: string;
            label: string;
            actions: number;
        }>;
    }>;
    getPendingAging(user: AuthUserPayload, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        waiting: number;
        stale: number;
        old: number;
        rows: {
            orderId: string;
            orderNumber: string;
            name: string;
            idleHours: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getHoldLeftover(user: AuthUserPayload, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        count: number;
        rows: {
            orderId: string;
            orderNumber: string;
            name: string;
            phone: string;
            scheduleDate: string;
            daysOverdue: number;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getBookFailRetry(user: AuthUserPayload, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        count: number;
        rows: {
            orderId: string;
            orderNumber: string;
            name: string;
            courier: string;
            error: string;
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getTodayOutcome(user: AuthUserPayload, websiteStoreIds?: string, timeFrom?: string, timeTo?: string): Promise<{
        today: string;
        confirmed: number;
        cancelled: number;
        hold: number;
        sample?: boolean | undefined;
    }>;
    getNextCalls(user: AuthUserPayload, websiteStoreIds?: string): Promise<{
        overdue: number;
        dueToday: number;
        rows: {
            orderId: string;
            orderNumber: string;
            name: string;
            phone: string;
            scheduleDate: string;
            bucket: "today" | "overdue";
            amount: number;
        }[];
        sample?: boolean | undefined;
    }>;
    getFollowupsDue(user: AuthUserPayload, websiteStoreIds?: string): Promise<{
        count: number;
        overdue: number;
        dueToday: number;
        sample?: boolean | undefined;
    }>;
    get(user: AuthUserPayload, role?: string): Promise<Record<string, unknown>>;
}
//# sourceMappingURL=dashboard.controller.d.ts.map