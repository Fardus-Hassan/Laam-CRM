import { z } from 'zod';
import { userRoleSchema } from './roles.js';

/** Shared primitives — reused across role dashboards and API responses. */

export const trendDirectionSchema = z.enum(['up', 'down', 'neutral']);
export type TrendDirection = z.infer<typeof trendDirectionSchema>;

export const chartPointSchema = z.object({
  label: z.string(),
  value: z.number(),
});
export type ChartPoint = z.infer<typeof chartPointSchema>;

export const kpiMetricSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.number()]),
  changePercent: z.number().optional(),
  trend: trendDirectionSchema.optional(),
  comparisonLabel: z.string().optional(),
  icon: z.string().optional(),
  sparkline: z.array(chartPointSchema).optional(),
  requiredPermission: z.string().optional(),
});
export type KpiMetric = z.infer<typeof kpiMetricSchema>;

export const chartSeriesSchema = z.object({
  id: z.string(),
  label: z.string(),
  color: z.string().optional(),
  data: z.array(chartPointSchema),
});
export type ChartSeries = z.infer<typeof chartSeriesSchema>;

export const donutSegmentSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  percent: z.number(),
  color: z.string().optional(),
});
export type DonutSegment = z.infer<typeof donutSegmentSchema>;

export const metricRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.union([z.string(), z.number()]),
  changePercent: z.number().optional(),
  trend: trendDirectionSchema.optional(),
});
export type MetricRow = z.infer<typeof metricRowSchema>;

export const targetSummarySchema = z.object({
  target: z.number(),
  achieved: z.number(),
  remaining: z.number(),
  achievementPercent: z.number(),
});
export type TargetSummary = z.infer<typeof targetSummarySchema>;

export const teamPerformanceRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string().optional(),
  avatarUrl: z.string().optional(),
  totalOrders: z.number(),
  confirmed: z.number(),
  delivered: z.number(),
  cancelled: z.number(),
  revenue: z.number(),
  achievementPercent: z.number(),
});
export type TeamPerformanceRow = z.infer<typeof teamPerformanceRowSchema>;

export const agentRankRowSchema = z.object({
  id: z.string(),
  rank: z.number().int().positive(),
  name: z.string(),
  avatarUrl: z.string().optional(),
  orders: z.number(),
  revenue: z.number(),
  score: z.number(),
});
export type AgentRankRow = z.infer<typeof agentRankRowSchema>;

export const departmentTargetRowSchema = z.object({
  id: z.string(),
  department: z.string(),
  monthlyTarget: z.number(),
  achieved: z.number(),
  achievementPercent: z.number(),
  status: z.enum(['on_track', 'excellent', 'at_risk', 'behind']),
});
export type DepartmentTargetRow = z.infer<typeof departmentTargetRowSchema>;

export const alertItemSchema = z.object({
  id: z.string(),
  type: z.enum(['warning', 'error', 'info', 'success']),
  message: z.string(),
  timestamp: z.string(),
});
export type AlertItem = z.infer<typeof alertItemSchema>;

/** Built-in demo / seed status slugs (orgs may add more via settings). */
export const BUILTIN_ORDER_STATUS_SLUGS = [
  'pending',
  'pending_2',
  'pending_3',
  'confirmed',
  'confirmed_2',
  'convert',
  'convert_2',
  'processing',
  'processing_2',
  'special',
  'special_2',
  'hold',
  'hold_followup',
  'in_courier',
  'cod_changed',
  'delivered',
  'completed',
  'cancelled',
  'pending_return',
  'returned',
  'hand_delivery',
  'hand_delivery_completed',
  'others',
  'others_2',
  'rts_carrybee',
  'return_collection',
  'courier_payment_validate',
  'follow_up',
  'in_progress',
] as const;

/** Org-configurable order status slug (string — not a closed enum). */
export const orderStatusTypeSchema = z.string().min(1);
export type OrderStatusType = z.infer<typeof orderStatusTypeSchema>;

export const orderStatusChartRowSchema = z.object({
  slug: z.string(),
  label: z.string(),
  color: z.string(),
  count: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
});
export type OrderStatusChartRow = z.infer<typeof orderStatusChartRowSchema>;

export const orderStatusChartSchema = z.object({
  total: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  rows: z.array(orderStatusChartRowSchema),
  sample: z.boolean().optional(),
});
export type OrderStatusChart = z.infer<typeof orderStatusChartSchema>;
export const orderSourceChartSchema = orderStatusChartSchema;
export type OrderSourceChart = OrderStatusChart;

export const orderTrendPointSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string(),
  orders: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  /** Booked with a courier consignment that day. */
  submitted: z.number().int().nonnegative().default(0),
  /** Hourly grain: one entry per day inside this hour. */
  days: z
    .array(
      z.object({
        date: z.string(),
        label: z.string(),
        orders: z.number().int().nonnegative(),
        amount: z.number().nonnegative(),
        submitted: z.number().int().nonnegative(),
      }),
    )
    .optional(),
});
export type OrderTrendPoint = z.infer<typeof orderTrendPointSchema>;

export const orderTrendChartSchema = z.object({
  grain: z.enum(['day', 'week', 'hour']),
  total: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  submitted: z.number().int().nonnegative().default(0),
  points: z.array(orderTrendPointSchema),
  sample: z.boolean().optional(),
});
export type OrderTrendChart = z.infer<typeof orderTrendChartSchema>;

export const orderAgingBucketSchema = z.object({
  slug: z.enum(['fresh', 'd1', 'd2', 'd3']),
  label: z.string(),
  hoursMin: z.number().int().nonnegative(),
  hoursMax: z.number().int().positive().nullable(),
  count: z.number().int().nonnegative(),
});
export type OrderAgingBucket = z.infer<typeof orderAgingBucketSchema>;

export const orderAgingRowSchema = z.object({
  slug: z.string(),
  label: z.string(),
  color: z.string(),
  count: z.number().int().nonnegative(),
  stuckCount: z.number().int().nonnegative(),
  avgIdleHours: z.number().nonnegative(),
});
export type OrderAgingRow = z.infer<typeof orderAgingRowSchema>;

export const orderAgingChartSchema = z.object({
  open: z.number().int().nonnegative(),
  stuck: z.number().int().nonnegative(),
  buckets: z.array(orderAgingBucketSchema),
  rows: z.array(orderAgingRowSchema),
  sample: z.boolean().optional(),
});
export type OrderAgingChart = z.infer<typeof orderAgingChartSchema>;

export const orderHoldChartSchema = z.object({
  total: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  due: z.number().int().nonnegative(),
  rows: z.array(orderStatusChartRowSchema),
  sample: z.boolean().optional(),
});
export type OrderHoldChart = z.infer<typeof orderHoldChartSchema>;

export const followupsDueChartSchema = z.object({
  count: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  dueToday: z.number().int().nonnegative(),
  sample: z.boolean().optional(),
});
export type FollowupsDueChart = z.infer<typeof followupsDueChartSchema>;

export const nextCallRowSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  name: z.string(),
  phone: z.string(),
  scheduleDate: z.string(),
  bucket: z.enum(['overdue', 'today']),
  amount: z.number().nonnegative(),
});
export type NextCallRow = z.infer<typeof nextCallRowSchema>;

export const nextCallsListSchema = z.object({
  overdue: z.number().int().nonnegative(),
  dueToday: z.number().int().nonnegative(),
  rows: z.array(nextCallRowSchema),
  sample: z.boolean().optional(),
});
export type NextCallsList = z.infer<typeof nextCallsListSchema>;

export const pendingAgingRowSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  name: z.string(),
  idleHours: z.number().nonnegative(),
  amount: z.number().nonnegative(),
});
export type PendingAgingRow = z.infer<typeof pendingAgingRowSchema>;

export const pendingAgingChartSchema = z.object({
  waiting: z.number().int().nonnegative(),
  stale: z.number().int().nonnegative(),
  old: z.number().int().nonnegative(),
  rows: z.array(pendingAgingRowSchema),
  sample: z.boolean().optional(),
});
export type PendingAgingChart = z.infer<typeof pendingAgingChartSchema>;

export const holdLeftoverRowSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  name: z.string(),
  phone: z.string(),
  scheduleDate: z.string(),
  daysOverdue: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
});
export type HoldLeftoverRow = z.infer<typeof holdLeftoverRowSchema>;

export const holdLeftoverChartSchema = z.object({
  count: z.number().int().nonnegative(),
  rows: z.array(holdLeftoverRowSchema),
  sample: z.boolean().optional(),
});
export type HoldLeftoverChart = z.infer<typeof holdLeftoverChartSchema>;

export const bookFailRetryRowSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  name: z.string(),
  courier: z.string(),
  error: z.string(),
  amount: z.number().nonnegative(),
});
export type BookFailRetryRow = z.infer<typeof bookFailRetryRowSchema>;

export const bookFailRetryChartSchema = z.object({
  count: z.number().int().nonnegative(),
  rows: z.array(bookFailRetryRowSchema),
  sample: z.boolean().optional(),
});
export type BookFailRetryChart = z.infer<typeof bookFailRetryChartSchema>;

export const todayOutcomeChartSchema = z.object({
  today: z.string(),
  confirmed: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative(),
  hold: z.number().int().nonnegative(),
  sample: z.boolean().optional(),
});
export type TodayOutcomeChart = z.infer<typeof todayOutcomeChartSchema>;

export const orderTopProductRowSchema = z.object({
  slug: z.string(),
  productId: z.string().nullable(),
  name: z.string(),
  quantity: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
});
export type OrderTopProductRow = z.infer<typeof orderTopProductRowSchema>;

export const orderTopProductsSchema = z.object({
  quantity: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  rows: z.array(orderTopProductRowSchema),
  sample: z.boolean().optional(),
});
export type OrderTopProducts = z.infer<typeof orderTopProductsSchema>;

export const orderCodChartSchema = z.object({
  count: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  periodAmount: z.number().nonnegative(),
  sharePercent: z.number().nonnegative(),
  sample: z.boolean().optional(),
});
export type OrderCodChart = z.infer<typeof orderCodChartSchema>;

export const orderRepeatChartSchema = z.object({
  newCount: z.number().int().nonnegative(),
  newAmount: z.number().nonnegative(),
  repeatCount: z.number().int().nonnegative(),
  repeatAmount: z.number().nonnegative(),
  sample: z.boolean().optional(),
});
export type OrderRepeatChart = z.infer<typeof orderRepeatChartSchema>;

export const orderCourierOutcomeRowSchema = z.object({
  slug: z.string(),
  label: z.string(),
  booked: z.number().int().nonnegative(),
  success: z.number().int().nonnegative(),
  returned: z.number().int().nonnegative(),
  cancelled: z.number().int().nonnegative().default(0),
  successPercent: z.number().nonnegative(),
  returnPercent: z.number().nonnegative(),
  cancelPercent: z.number().nonnegative().default(0),
});
export type OrderCourierOutcomeRow = z.infer<typeof orderCourierOutcomeRowSchema>;

export const orderCourierOutcomeSchema = z.object({
  rows: z.array(orderCourierOutcomeRowSchema),
  sample: z.boolean().optional(),
});
export type OrderCourierOutcome = z.infer<typeof orderCourierOutcomeSchema>;

export const orderUnassignedChartSchema = z.object({
  count: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  sharePercent: z.number().nonnegative(),
  sample: z.boolean().optional(),
});
export type OrderUnassignedChart = z.infer<typeof orderUnassignedChartSchema>;

export const orderBookFailRowSchema = z.object({
  slug: z.string(),
  label: z.string(),
  count: z.number().int().nonnegative(),
});
export type OrderBookFailRow = z.infer<typeof orderBookFailRowSchema>;

/** Orders whose last courier book/submit failed and is still unbooked. */
export const orderBookFailChartSchema = z.object({
  count: z.number().int().nonnegative(),
  amount: z.number().nonnegative(),
  latestError: z.string().nullable(),
  rows: z.array(orderBookFailRowSchema),
  sample: z.boolean().optional(),
});
export type OrderBookFailChart = z.infer<typeof orderBookFailChartSchema>;

export const agentMeMetricSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  previous: z.number(),
  changePercent: z.number(),
  trend: trendDirectionSchema,
});
export type AgentMeMetric = z.infer<typeof agentMeMetricSchema>;

export const agentMeSnapshotSchema = z.object({
  today: z.string(),
  yesterday: z.string(),
  metrics: z.array(agentMeMetricSchema),
  sample: z.boolean().optional(),
});
export type AgentMeSnapshot = z.infer<typeof agentMeSnapshotSchema>;

export const agentComparePointSchema = z.object({
  label: z.string(),
  from: z.string(),
  to: z.string(),
  currentOrders: z.number().int().nonnegative(),
  previousOrders: z.number().int().nonnegative(),
  currentAmount: z.number().nonnegative(),
  previousAmount: z.number().nonnegative(),
});
export type AgentComparePoint = z.infer<typeof agentComparePointSchema>;

export const agentCompareChartSchema = z.object({
  grain: z.enum(['day', 'week', 'hour']),
  currentFrom: z.string(),
  currentTo: z.string(),
  previousFrom: z.string(),
  previousTo: z.string(),
  currentTotal: z.number().int().nonnegative(),
  previousTotal: z.number().int().nonnegative(),
  currentAmount: z.number().nonnegative(),
  previousAmount: z.number().nonnegative(),
  changePercent: z.number(),
  trend: trendDirectionSchema,
  points: z.array(agentComparePointSchema),
  sample: z.boolean().optional(),
});
export type AgentCompareChart = z.infer<typeof agentCompareChartSchema>;

export const agentTeamRankRowSchema = z.object({
  id: z.string(),
  rank: z.number().int().positive(),
  name: z.string(),
  /** KPI actions credited (work done now). */
  actionValue: z.number().nonnegative(),
  /** Payable KPI value used for slabs / rank. */
  payableValue: z.number().nonnegative(),
  incentiveBdt: z.number().nonnegative(),
  matchedSlabLabel: z.string().nullable().optional(),
  isMe: z.boolean(),
});
export type AgentTeamRankRow = z.infer<typeof agentTeamRankRowSchema>;

export const agentTeamRankSelectableTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
});
export type AgentTeamRankSelectableTeam = z.infer<
  typeof agentTeamRankSelectableTeamSchema
>;

export const agentTeamRankSchema = z.object({
  teamName: z.string().nullable(),
  teamSize: z.number().int().nonnegative(),
  myRank: z.number().int().positive().nullable(),
  /** Average payable across ranked teammates. */
  teamAveragePayable: z.number().nonnegative(),
  planName: z.string().nullable().optional(),
  metricType: z.string().nullable().optional(),
  yearMonth: z.string().optional(),
  /** Currently ranked CRM team (null when no team). */
  selectedTeamId: z.string().nullable().optional(),
  /** True when viewer may switch teams (management or multi-team lead). */
  canPickTeam: z.boolean().optional(),
  selectableTeams: z.array(agentTeamRankSelectableTeamSchema).optional(),
  rows: z.array(agentTeamRankRowSchema),
  sample: z.boolean().optional(),
});
export type AgentTeamRank = z.infer<typeof agentTeamRankSchema>;

export const agentKpiSlabSchema = z.object({
  id: z.string(),
  label: z.string(),
  monthlyTarget: z.number(),
  incentiveBdt: z.number(),
  /** Payable already meets this slab. */
  reached: z.boolean(),
  /** Currently matched payout slab. */
  isCurrent: z.boolean(),
  /** Next milestone to chase. */
  isNext: z.boolean(),
});
export type AgentKpiSlab = z.infer<typeof agentKpiSlabSchema>;

/** Date-wise team KPI Actions (management team performance chart). */
export const teamKpiPerformancePointSchema = z.object({
  date: z.string(),
  label: z.string(),
  actions: z.number().nonnegative(),
});
export type TeamKpiPerformancePoint = z.infer<
  typeof teamKpiPerformancePointSchema
>;

export const teamKpiPerformanceSchema = z.object({
  teamName: z.string().nullable(),
  selectedTeamId: z.string().nullable(),
  canPickTeam: z.boolean(),
  selectableTeams: z.array(agentTeamRankSelectableTeamSchema),
  yearMonth: z.string(),
  planName: z.string().nullable(),
  metricType: z.string().nullable(),
  agentCount: z.number().int().nonnegative(),
  /** Sum of KPI actions for the selected team's primary plan. */
  totalActions: z.number().nonnegative(),
  totalPayable: z.number().nonnegative(),
  /** Sum of employee incentive / total pay for the month. */
  totalIncentiveBdt: z.number().nonnegative(),
  points: z.array(teamKpiPerformancePointSchema),
  sample: z.boolean().optional(),
});
export type TeamKpiPerformance = z.infer<typeof teamKpiPerformanceSchema>;

export const agentKpiSnapshotSchema = z.object({
  hasPlan: z.boolean(),
  yearMonth: z.string(),
  planName: z.string().nullable(),
  metricType: z.string().nullable(),
  actualValue: z.number(),
  actionValue: z.number().optional(),
  payableValue: z.number().optional(),
  rank: z.number().int().positive().nullable().optional(),
  teamSize: z.number().int().nonnegative().optional(),
  monthlyTarget: z.number().nullable(),
  incentiveBdt: z.number(),
  nextSlabLabel: z.string().nullable(),
  nextSlabTarget: z.number().nullable(),
  remainingToNext: z.number().nullable(),
  nextPayoutDate: z.string(),
  /** Full slab ladder for milestone motivation. */
  slabs: z.array(agentKpiSlabSchema).optional(),
  sample: z.boolean().optional(),
});
export type AgentKpiSnapshot = z.infer<typeof agentKpiSnapshotSchema>;
export type BuiltinOrderStatusSlug = (typeof BUILTIN_ORDER_STATUS_SLUGS)[number];

export const agentOrderRowSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  customerName: z.string(),
  status: orderStatusTypeSchema,
  amount: z.number(),
  date: z.string(),
});
export type AgentOrderRow = z.infer<typeof agentOrderRowSchema>;

export const agentScoreBoardSchema = z.object({
  totalScore: z.number(),
  rating: z.string(),
  rank: z.number().int().positive(),
  monthChange: z.number(),
  progressCurrent: z.number(),
  progressTarget: z.number(),
  rankChange: z.number().optional(),
});
export type AgentScoreBoard = z.infer<typeof agentScoreBoardSchema>;

export const agentPresenceSchema = z.enum(['online', 'away', 'offline']);
export type AgentPresence = z.infer<typeof agentPresenceSchema>;

export const teamAgentPerformanceRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatarUrl: z.string().optional(),
  assigned: z.number(),
  confirmed: z.number(),
  delivered: z.number(),
  cancelled: z.number(),
  held: z.number(),
  followUps: z.number(),
  score: z.number(),
  incentive: z.number(),
  presence: agentPresenceSchema,
});
export type TeamAgentPerformanceRow = z.infer<typeof teamAgentPerformanceRowSchema>;

export const agentActivityItemSchema = z.object({
  id: z.string(),
  agentName: z.string(),
  avatarUrl: z.string().optional(),
  message: z.string(),
  timestamp: z.string(),
  type: z.enum(['success', 'info', 'warning', 'default']).optional(),
});
export type AgentActivityItem = z.infer<typeof agentActivityItemSchema>;

export const teamSubTargetSchema = z.object({
  id: z.string(),
  label: z.string(),
  target: z.number(),
  achieved: z.number(),
  achievementPercent: z.number(),
});
export type TeamSubTarget = z.infer<typeof teamSubTargetSchema>;

export const incentiveLineItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  amount: z.number(),
});
export type IncentiveLineItem = z.infer<typeof incentiveLineItemSchema>;

export const agentIncentiveSummarySchema = z.object({
  totalEarned: z.number(),
  periodLabel: z.string(),
  breakdown: z.array(incentiveLineItemSchema),
  /** ISO date, or empty when org has not set payoutDay. */
  nextPayoutDate: z.string(),
});
export type AgentIncentiveSummary = z.infer<typeof agentIncentiveSummarySchema>;

export const followUpRowSchema = z.object({
  id: z.string(),
  customerName: z.string(),
  phone: z.string(),
  lastFollowUp: z.string(),
  nextFollowUp: z.string(),
  status: z.enum(['pending', 'in_progress', 'completed']),
});
export type FollowUpRow = z.infer<typeof followUpRowSchema>;

export const incentiveHistoryRowSchema = z.object({
  id: z.string(),
  date: z.string(),
  description: z.string(),
  type: z.string(),
  amount: z.number(),
});
export type IncentiveHistoryRow = z.infer<typeof incentiveHistoryRowSchema>;

export const leaderboardRowSchema = agentRankRowSchema.extend({
  isCurrentUser: z.boolean().optional(),
  trophy: z.enum(['gold', 'silver', 'bronze']).optional(),
});
export type LeaderboardRow = z.infer<typeof leaderboardRowSchema>;

/** Sales Head / Sales Manager dashboard — full API payload shape. */
export const salesHeadDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  salesTrend: z.object({
    title: z.string(),
    periodLabel: z.string(),
    series: z.array(chartSeriesSchema),
  }),
  revenueTarget: z.object({
    title: z.string(),
    summary: targetSummarySchema,
    dailyAchievement: z.array(chartPointSchema),
    segments: z.array(donutSegmentSchema).optional(),
  }),
  overallPerformance: z.object({
    title: z.string(),
    metrics: z.array(metricRowSchema),
  }),
  teamPerformance: z.object({
    title: z.string(),
    rows: z.array(teamPerformanceRowSchema),
  }),
  topAgents: z.object({
    title: z.string(),
    rows: z.array(agentRankRowSchema),
  }),
  orderStatus: z.object({
    title: z.string(),
    totalSales: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  departmentTargets: z.object({
    title: z.string(),
    rows: z.array(departmentTargetRowSchema),
  }),
  monthlyRevenue: z.object({
    title: z.string(),
    data: z.array(chartPointSchema),
  }),
  alerts: z.object({
    title: z.string(),
    items: z.array(alertItemSchema),
  }),
});
export type SalesHeadDashboard = z.infer<typeof salesHeadDashboardSchema>;

/** Agent / Sales Rep dashboard — full API payload shape. */
export const agentDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  myOrders: z.object({
    title: z.string(),
    rows: z.array(agentOrderRowSchema),
  }),
  scoreBoard: z.object({
    title: z.string(),
    data: agentScoreBoardSchema,
  }),
  incentive: z.object({
    title: z.string(),
    data: agentIncentiveSummarySchema,
  }),
  orderStatus: z.object({
    title: z.string(),
    totalOrders: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  ordersTrend: z.object({
    title: z.string(),
    periodLabel: z.string(),
    data: z.array(chartPointSchema),
  }),
  leaderboard: z.object({
    title: z.string(),
    rows: z.array(leaderboardRowSchema),
  }),
  followUps: z.object({
    title: z.string(),
    rows: z.array(followUpRowSchema),
  }),
  incentiveHistory: z.object({
    title: z.string(),
    rows: z.array(incentiveHistoryRowSchema),
  }),
  notifications: z.object({
    title: z.string(),
    items: z.array(alertItemSchema),
  }),
});
export type AgentDashboard = z.infer<typeof agentDashboardSchema>;

export const funnelStageSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  percent: z.number(),
});
export type FunnelStage = z.infer<typeof funnelStageSchema>;

export const campaignPerformanceRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  channel: z.string(),
  leads: z.number(),
  qualifiedLeads: z.number(),
  convertedLeads: z.number(),
  conversionRate: z.number(),
  cost: z.number(),
  costPerLead: z.number(),
  roi: z.number(),
});
export type CampaignPerformanceRow = z.infer<typeof campaignPerformanceRowSchema>;

export const channelPerformancePointSchema = z.object({
  label: z.string(),
  leads: z.number(),
  conversionRate: z.number(),
});
export type ChannelPerformancePoint = z.infer<typeof channelPerformancePointSchema>;

export const leadQualityRowSchema = z.object({
  id: z.string(),
  source: z.string(),
  high: z.number(),
  medium: z.number(),
  low: z.number(),
});
export type LeadQualityRow = z.infer<typeof leadQualityRowSchema>;

export const monthlyLeadsPointSchema = z.object({
  label: z.string(),
  leads: z.number(),
  converted: z.number(),
  conversionRate: z.number(),
});
export type MonthlyLeadsPoint = z.infer<typeof monthlyLeadsPointSchema>;

export const insightItemSchema = z.object({
  id: z.string(),
  type: z.enum(['success', 'info', 'warning', 'trend']),
  message: z.string(),
});
export type InsightItem = z.infer<typeof insightItemSchema>;

export const dualAxisPointSchema = z.object({
  label: z.string(),
  bar: z.number(),
  line: z.number(),
});
export type DualAxisPoint = z.infer<typeof dualAxisPointSchema>;

export const performanceHighlightSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  icon: z.string().optional(),
});
export type PerformanceHighlight = z.infer<typeof performanceHighlightSchema>;

export const ceoDepartmentRowSchema = z.object({
  id: z.string(),
  department: z.string(),
  revenue: z.number(),
  target: z.number(),
  achievementPercent: z.number(),
  growthPercent: z.number(),
  trend: trendDirectionSchema,
});
export type CeoDepartmentRow = z.infer<typeof ceoDepartmentRowSchema>;

export const ceoTeamRowSchema = z.object({
  id: z.string(),
  team: z.string(),
  revenue: z.number(),
  orders: z.number(),
  achievementPercent: z.number(),
  rating: z.number().min(0).max(5),
});
export type CeoTeamRow = z.infer<typeof ceoTeamRowSchema>;

export const marketMetricRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  changeLabel: z.string().optional(),
  trend: trendDirectionSchema.optional(),
  icon: z.string().optional(),
});
export type MarketMetricRow = z.infer<typeof marketMetricRowSchema>;

export const goalBreakdownSchema = z.object({
  total: z.number(),
  achieved: z.number(),
  inProgress: z.number(),
  pending: z.number(),
});
export type GoalBreakdown = z.infer<typeof goalBreakdownSchema>;

export const sparklineMetricSchema = metricRowSchema.extend({
  sparkline: z.array(chartPointSchema).optional(),
});
export type SparklineMetric = z.infer<typeof sparklineMetricSchema>;

/** CEO / Executive dashboard — full API payload shape. */
export const ceoDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  welcomeMessage: z.string().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  footerStats: z.array(kpiMetricSchema),
  revenueOverview: z.object({
    title: z.string(),
    barLabel: z.string(),
    lineLabel: z.string(),
    data: z.array(dualAxisPointSchema),
  }),
  businessPerformance: z.object({
    title: z.string(),
    performancePercent: z.number(),
    performanceLabel: z.string(),
    metrics: z.array(metricRowSchema),
    achievementPercent: z.number(),
    highlights: z.array(performanceHighlightSchema),
  }),
  revenueByUnit: z.object({
    title: z.string(),
    totalLabel: z.string(),
    segments: z.array(donutSegmentSchema),
  }),
  departmentPerformance: z.object({
    title: z.string(),
    rows: z.array(ceoDepartmentRowSchema),
  }),
  salesTrend: z.object({
    title: z.string(),
    barLabel: z.string(),
    lineLabel: z.string(),
    data: z.array(dualAxisPointSchema),
  }),
  topTeams: z.object({
    title: z.string(),
    rows: z.array(ceoTeamRowSchema),
  }),
  marketOverview: z.object({
    title: z.string(),
    items: z.array(marketMetricRowSchema),
  }),
  executiveKpis: z.object({
    title: z.string(),
    items: z.array(sparklineMetricSchema),
  }),
  goalAchievement: z.object({
    title: z.string(),
    overallPercent: z.number(),
    breakdown: goalBreakdownSchema,
  }),
  financialOverview: z.object({
    title: z.string(),
    items: z.array(metricRowSchema),
  }),
  alerts: z.object({
    title: z.string(),
    items: z.array(alertItemSchema),
  }),
});
export type CeoDashboard = z.infer<typeof ceoDashboardSchema>;

/** Team Leader dashboard — full API payload shape. */
export const teamLeaderDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  teamName: z.string().optional(),
  teamSize: z.number().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  teamPerformance: z.object({
    title: z.string(),
    periodLabel: z.string(),
    series: z.array(chartSeriesSchema),
  }),
  scoreBoard: z.object({
    title: z.string(),
    data: agentScoreBoardSchema,
  }),
  incentive: z.object({
    title: z.string(),
    data: agentIncentiveSummarySchema,
  }),
  agentPerformance: z.object({
    title: z.string(),
    rows: z.array(teamAgentPerformanceRowSchema),
  }),
  activities: z.object({
    title: z.string(),
    items: z.array(agentActivityItemSchema),
  }),
  orderStatus: z.object({
    title: z.string(),
    totalOrders: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  followUpOverview: z.object({
    title: z.string(),
    totalFollowUps: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  teamTargets: z.object({
    title: z.string(),
    overall: targetSummarySchema,
    subTargets: z.array(teamSubTargetSchema),
  }),
  notifications: z.object({
    title: z.string(),
    items: z.array(alertItemSchema),
  }),
});
export type TeamLeaderDashboard = z.infer<typeof teamLeaderDashboardSchema>;

export const userAccountStatusSchema = z.enum(['active', 'inactive']);
export type UserAccountStatus = z.infer<typeof userAccountStatusSchema>;

export const systemHealthStatusSchema = z.enum([
  'operational',
  'degraded',
  'down',
]);
export type SystemHealthStatus = z.infer<typeof systemHealthStatusSchema>;

export const superAdminUserRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  organization: z.string(),
  status: userAccountStatusSchema,
  joinedAt: z.string().optional(),
});
export type SuperAdminUserRow = z.infer<typeof superAdminUserRowSchema>;

export const systemHealthItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: systemHealthStatusSchema,
  statusLabel: z.string().optional(),
});
export type SystemHealthItem = z.infer<typeof systemHealthItemSchema>;

export const storageUsageSchema = z.object({
  usedPercent: z.number(),
  usedGb: z.number(),
  totalGb: z.number(),
  availableGb: z.number(),
});
export type StorageUsage = z.infer<typeof storageUsageSchema>;

/** Super Admin dashboard — full API payload shape. */
export const superAdminDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  welcomeMessage: z.string().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  salesOverview: z.object({
    title: z.string(),
    revenueLabel: z.string(),
    ordersLabel: z.string(),
    data: z.array(dualAxisPointSchema),
  }),
  ordersStatus: z.object({
    title: z.string(),
    totalOrders: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  roleDistribution: z.object({
    title: z.string(),
    totalLabel: z.string(),
    segments: z.array(donutSegmentSchema),
  }),
  monthlyRevenue: z.object({
    title: z.string(),
    data: z.array(chartPointSchema),
  }),
  recentUsers: z.object({
    title: z.string(),
    rows: z.array(superAdminUserRowSchema),
  }),
  systemHealth: z.object({
    title: z.string(),
    items: z.array(systemHealthItemSchema),
  }),
  topAgents: z.object({
    title: z.string(),
    rows: z.array(agentRankRowSchema),
  }),
  recentActivities: z.object({
    title: z.string(),
    items: z.array(agentActivityItemSchema),
  }),
  leadSources: z.object({
    title: z.string(),
    totalLeads: z.number(),
    segments: z.array(donutSegmentSchema),
  }),
  storageUsage: z.object({
    title: z.string(),
    usage: storageUsageSchema,
  }),
});
export type SuperAdminDashboard = z.infer<typeof superAdminDashboardSchema>;

/** Marketing Head dashboard — full API payload shape. */
export const marketingHeadDashboardSchema = z.object({
  role: userRoleSchema,
  title: z.string(),
  subtitle: z.string().optional(),
  welcomeMessage: z.string().optional(),
  dateRange: z.object({
    from: z.string(),
    to: z.string(),
    label: z.string(),
  }),
  kpis: z.array(kpiMetricSchema),
  leadsTrend: z.object({
    title: z.string(),
    periodLabel: z.string(),
    series: z.array(chartSeriesSchema),
  }),
  leadsFunnel: z.object({
    title: z.string(),
    stages: z.array(funnelStageSchema),
  }),
  leadSources: z.object({
    title: z.string(),
    segments: z.array(donutSegmentSchema),
  }),
  campaigns: z.object({
    title: z.string(),
    rows: z.array(campaignPerformanceRowSchema),
  }),
  channelPerformance: z.object({
    title: z.string(),
    data: z.array(channelPerformancePointSchema),
  }),
  budget: z.object({
    title: z.string(),
    periodLabel: z.string(),
    summary: targetSummarySchema,
  }),
  leadQuality: z.object({
    title: z.string(),
    rows: z.array(leadQualityRowSchema),
  }),
  monthlyOverview: z.object({
    title: z.string(),
    data: z.array(monthlyLeadsPointSchema),
  }),
  activities: z.object({
    title: z.string(),
    items: z.array(alertItemSchema),
  }),
  insights: z.object({
    title: z.string(),
    items: z.array(insightItemSchema),
  }),
});
export type MarketingHeadDashboard = z.infer<typeof marketingHeadDashboardSchema>;

/** Generic dashboard envelope — extend with more role payloads later. */
export const dashboardResponseSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('sales_head'),
    data: salesHeadDashboardSchema,
  }),
  z.object({
    kind: z.literal('agent'),
    data: agentDashboardSchema,
  }),
  z.object({
    kind: z.literal('marketing_head'),
    data: marketingHeadDashboardSchema,
  }),
  z.object({
    kind: z.literal('ceo'),
    data: ceoDashboardSchema,
  }),
  z.object({
    kind: z.literal('team_leader'),
    data: teamLeaderDashboardSchema,
  }),
  z.object({
    kind: z.literal('super_admin'),
    data: superAdminDashboardSchema,
  }),
  z.object({
    kind: z.literal('default'),
    data: z.object({
      role: userRoleSchema,
      title: z.string(),
      subtitle: z.string().optional(),
      kpis: z.array(kpiMetricSchema),
    }),
  }),
]);
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;
