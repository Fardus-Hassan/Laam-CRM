import type {
  AgentCompareChart,
  AgentKpiSnapshot,
  AgentMeSnapshot,
  AgentTeamRank,
  AttendanceCorrectionQueue,
  AttendanceTodayAlerts,
  CourierFloor,
  EmployeeCareerDueQueue,
  EmployeeProfileChangeQueue,
  IncompleteReport,
  LeaveInboxQueue,
  LeaveOffToday,
  OrgSetupGaps,
  PayrollPeriodSnapshot,
  RosterTodayCoverage,
  StaffPurchaseQueue,
  NextCallsList,
  PendingAgingChart,
  HoldLeftoverChart,
  BookFailRetryChart,
  TodayOutcomeChart,
  TeamKpiPerformance,
  OrderAgingChart,
  OrderBookFailChart,
  OrderCodChart,
  OrderCourierOutcome,
  OrderHoldChart,
  OrderRepeatChart,
  OrderStatusChart,
  OrderTopProducts,
  OrderTrendChart,
  OrderUnassignedChart,
} from '@laam/types';

export const EMPTY_STATUS_CHART: OrderStatusChart = {
  total: 0,
  amount: 0,
  rows: [],
};

export const EMPTY_TREND_CHART: OrderTrendChart = {
  grain: 'day',
  total: 0,
  amount: 0,
  submitted: 0,
  points: [],
};

export const EMPTY_AGING_CHART: OrderAgingChart = {
  open: 0,
  stuck: 0,
  buckets: [
    { slug: 'fresh', label: 'Under 24h', hoursMin: 0, hoursMax: 24, count: 0 },
    { slug: 'd1', label: '1–2 days', hoursMin: 24, hoursMax: 48, count: 0 },
    { slug: 'd2', label: '2–3 days', hoursMin: 48, hoursMax: 72, count: 0 },
    { slug: 'd3', label: '3+ days', hoursMin: 72, hoursMax: null, count: 0 },
  ],
  rows: [],
};

export const EMPTY_HOLD_CHART: OrderHoldChart = {
  total: 0,
  amount: 0,
  due: 0,
  rows: [],
};

export const EMPTY_TOP_PRODUCTS: OrderTopProducts = {
  quantity: 0,
  amount: 0,
  rows: [],
};

export const EMPTY_COD_CHART: OrderCodChart = {
  count: 0,
  amount: 0,
  periodAmount: 0,
  sharePercent: 0,
};

export const EMPTY_REPEAT_CHART: OrderRepeatChart = {
  newCount: 0,
  newAmount: 0,
  repeatCount: 0,
  repeatAmount: 0,
};

export const EMPTY_COURIER_OUTCOME: OrderCourierOutcome = { rows: [] };

export const EMPTY_UNASSIGNED_CHART: OrderUnassignedChart = {
  count: 0,
  amount: 0,
  sharePercent: 0,
};

export const EMPTY_BOOK_FAIL_CHART: OrderBookFailChart = {
  count: 0,
  amount: 0,
  latestError: null,
  rows: [],
};

export const EMPTY_AGENT_ME: AgentMeSnapshot = {
  today: '',
  yesterday: '',
  metrics: [],
};

export const EMPTY_AGENT_COMPARE: AgentCompareChart = {
  grain: 'day',
  currentFrom: '',
  currentTo: '',
  previousFrom: '',
  previousTo: '',
  currentTotal: 0,
  previousTotal: 0,
  currentAmount: 0,
  previousAmount: 0,
  changePercent: 0,
  trend: 'neutral',
  points: [],
};

export const EMPTY_AGENT_TEAM: AgentTeamRank = {
  teamName: null,
  teamSize: 0,
  myRank: null,
  teamAveragePayable: 0,
  planName: null,
  metricType: null,
  selectedTeamId: null,
  canPickTeam: false,
  selectableTeams: [],
  rows: [],
};

export const EMPTY_TEAM_KPI_PERFORMANCE: TeamKpiPerformance = {
  teamName: null,
  selectedTeamId: null,
  canPickTeam: false,
  selectableTeams: [],
  yearMonth: '',
  planName: null,
  metricType: null,
  agentCount: 0,
  totalActions: 0,
  totalPayable: 0,
  totalIncentiveBdt: 0,
  points: [],
};

export const EMPTY_NEXT_CALLS: NextCallsList = {
  overdue: 0,
  dueToday: 0,
  rows: [],
};

export const EMPTY_PENDING_AGING: PendingAgingChart = {
  waiting: 0,
  stale: 0,
  old: 0,
  rows: [],
};

export const EMPTY_HOLD_LEFTOVER: HoldLeftoverChart = {
  count: 0,
  rows: [],
};

export const EMPTY_BOOK_FAIL_RETRY: BookFailRetryChart = {
  count: 0,
  rows: [],
};

export const EMPTY_TODAY_OUTCOME: TodayOutcomeChart = {
  today: '',
  confirmed: 0,
  cancelled: 0,
  hold: 0,
};

export const EMPTY_AGENT_KPI: AgentKpiSnapshot = {
  hasPlan: false,
  yearMonth: '',
  planName: null,
  metricType: null,
  actualValue: 0,
  actionValue: 0,
  payableValue: 0,
  monthlyTarget: null,
  incentiveBdt: 0,
  nextSlabLabel: null,
  nextSlabTarget: null,
  remainingToNext: null,
  nextPayoutDate: '',
  slabs: [],
};

export const EMPTY_TODAY_FLOOR: AttendanceTodayAlerts = {
  date: '',
  lateCount: 0,
  absentCount: 0,
  earlyLeaveCount: 0,
  total: 0,
  badgeCount: 0,
  alertWindowOpen: true,
  items: [],
  expectedCount: 0,
  inCount: 0,
  presentCount: 0,
  onLeaveCount: 0,
};

export const EMPTY_LEAVE_QUEUE: LeaveInboxQueue = {
  pendingManagerCount: 0,
  pendingHrCount: 0,
  total: 0,
  items: [],
};

export const EMPTY_CORRECTION_QUEUE: AttendanceCorrectionQueue = {
  pendingCount: 0,
  items: [],
};

export const EMPTY_ROSTER_TODAY: RosterTodayCoverage = {
  date: '',
  onDutyCount: 0,
  mismatchCount: 0,
  mismatches: [],
};

export const EMPTY_OFF_TODAY: LeaveOffToday = {
  date: '',
  holidayName: null,
  count: 0,
  items: [],
};

export const EMPTY_PROFILE_QUEUE: EmployeeProfileChangeQueue = {
  pendingCount: 0,
  items: [],
};

export const EMPTY_CAREER_DUE: EmployeeCareerDueQueue = {
  count: 0,
  items: [],
};

export const EMPTY_PAYROLL_PERIOD: PayrollPeriodSnapshot = {
  yearMonth: '',
  generated: false,
  status: null,
  lineCount: 0,
  totalNetBdt: 0,
};

export const EMPTY_STAFF_PURCHASES: StaffPurchaseQueue = {
  pendingCount: 0,
  items: [],
};

export const EMPTY_SETUP_GAPS: OrgSetupGaps = {
  checked: 0,
  gapCount: 0,
  items: [],
};

export const EMPTY_COURIER_FLOOR: CourierFloor = {
  readyCount: 0,
  submittedToday: 0,
  inTransit: 0,
  deliveredToday: 0,
  failedToday: 0,
};

export const EMPTY_INCOMPLETE_REPORT: IncompleteReport = {
  from: '1970-01-01',
  to: '1970-01-01',
  total: 0,
  recovered: 0,
  selfCompleted: 0,
  stillIncomplete: 0,
  cancelled: 0,
  deleted: 0,
  recoveryRate: 0,
  byReason: [],
};
