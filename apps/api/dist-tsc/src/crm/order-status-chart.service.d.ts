import { type AgentCompareChart, type AgentMeSnapshot, type AgentTeamRank, type OrderAgingChart, type OrderCodChart, type OrderCourierOutcome, type OrderHoldChart, type OrderRepeatChart, type OrderStatusChart, type OrderTopProducts, type OrderTrendChart, type OrderUnassignedChart, type OrderBookFailChart, type FollowupsDueChart, type NextCallsList, type PendingAgingChart, type HoldLeftoverChart, type BookFailRetryChart, type TodayOutcomeChart } from '@laam/types';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
type ChartWindow = {
    visibleToUserId?: string;
    allowedStatuses?: string[];
    timeFrom?: string;
    timeTo?: string;
};
export declare class OrderStatusChartService {
    private readonly prisma;
    private readonly orgStatuses;
    constructor(prisma: PrismaService, orgStatuses: OrgOrderStatusesService);
    /**
     * Saved daily totals. Org-wide charts read these. An assignee-only view still
     * reads orders, because that filter is not a single stored column.
     */
    private statGroups;
    private liveOrderWhere;
    private scopedWhere;
    private liveStatGroups;
    get(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getBySource(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getTrend(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderTrendChart>;
    private getHourlyTrend;
    getByCourier(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getByPayment(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getByAgent(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getOutcome(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderStatusChart>;
    getAging(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderAgingChart>;
    getHold(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderHoldChart>;
    getTopProducts(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderTopProducts>;
    getUnbookedAging(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderAgingChart>;
    getCodOutstanding(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderCodChart>;
    getRepeatMix(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderRepeatChart>;
    getCourierOutcome(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderCourierOutcome>;
    getUnassigned(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderUnassignedChart>;
    getBookFail(organizationId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<OrderBookFailChart>;
    private listDueCallOrders;
    /**
     * Open follow-ups due on `asOf` (Dhaka) or earlier.
     * Matches the Follow-ups queue: live orders, website + assignee — not order createdAt.
     */
    getFollowupsDue(organizationId: string, websiteStoreIds: string[], opts?: {
        visibleToUserId?: string;
        allowedStatuses?: string[];
        asOf?: string;
    }): Promise<FollowupsDueChart>;
    getNextCalls(organizationId: string, websiteStoreIds: string[], opts?: {
        visibleToUserId?: string;
        allowedStatuses?: string[];
        asOf?: string;
    }): Promise<NextCallsList>;
    getPendingAging(organizationId: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<PendingAgingChart>;
    getHoldLeftover(organizationId: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<HoldLeftoverChart>;
    getBookFailRetry(organizationId: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<BookFailRetryChart>;
    getTodayOutcome(organizationId: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<TodayOutcomeChart>;
    getAgentMe(organizationId: string, userId: string, websiteStoreIds: string[], opts?: {
        allowedStatuses?: string[];
    }): Promise<AgentMeSnapshot>;
    getAgentCompare(organizationId: string, userId: string, from: string, to: string, websiteStoreIds: string[], opts?: ChartWindow): Promise<AgentCompareChart>;
    getAgentTeamRank(organizationId: string, userId: string, from: string, to: string, websiteStoreIds: string[]): Promise<AgentTeamRank>;
    private agentDayStats;
}
export declare function courierSubmitFailedWhere(): Prisma.OrderWhereInput;
export declare function isSuccessStatus(status: string, isTerminal: boolean): boolean;
export declare function outcomeBucket(status: string): 'cancelled' | 'returned' | 'other';
export {};
//# sourceMappingURL=order-status-chart.service.d.ts.map