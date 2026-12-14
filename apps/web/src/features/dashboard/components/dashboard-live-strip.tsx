'use client';

import type { ReactNode } from 'react';

import { AgentCompareChartWidget } from '@/features/dashboard/components/agent-compare-chart';
import { AgentKpiCard } from '@/features/dashboard/components/agent-kpi-card';
import { AgentMeCard } from '@/features/dashboard/components/agent-me-card';
import { AgentTeamRankCard } from '@/features/dashboard/components/agent-team-rank-card';
import { TeamKpiPerformanceCard } from '@/features/dashboard/components/team-kpi-performance-card';
import { DashboardLayoutBody } from '@/features/dashboard/components/dashboard-layout-body';
import { DistrictSalesMap } from '@/features/dashboard/components/district-sales-map';
import { DistrictTopTable } from '@/features/dashboard/components/district-top-table';
import { FollowupDueCard } from '@/features/dashboard/components/followup-due-card';
import { HrAttendanceStatusCard } from '@/features/dashboard/components/hr-attendance-status-card';
import { HrAttendanceTrendChart } from '@/features/dashboard/components/hr-attendance-trend-chart';
import { HrCareerDueCard } from '@/features/dashboard/components/hr-career-due-card';
import { HrCorrectionQueueCard } from '@/features/dashboard/components/hr-correction-queue-card';
import { HrLeaveQueueCard } from '@/features/dashboard/components/hr-leave-queue-card';
import { HrOffTodayCard } from '@/features/dashboard/components/hr-off-today-card';
import { HrPayrollPeriodCard } from '@/features/dashboard/components/hr-payroll-period-card';
import { HrProfileQueueCard } from '@/features/dashboard/components/hr-profile-queue-card';
import { HrRequestsOverviewCard } from '@/features/dashboard/components/hr-requests-overview-card';
import { HrRosterTodayCard } from '@/features/dashboard/components/hr-roster-today-card';
import { HrStaffPurchasesCard } from '@/features/dashboard/components/hr-staff-purchases-card';
import { HrTodayFloorCard } from '@/features/dashboard/components/hr-today-floor-card';
import {
  MeAttendanceTodayCard,
  MeAttendanceTrendChart,
  MeLeaveBalanceCard,
  MeMonthPulseCard,
  MePayslipCard,
  MeProfileCard,
  MeRequestsCard,
  MeRosterWeekCard,
} from '@/features/dashboard/components/me-hr-dashboard';
import { NextCallsCard } from '@/features/dashboard/components/next-calls-card';
import { OrgSetupGapsCard } from '@/features/dashboard/components/org-setup-gaps-card';
import { TodayOutcomeCard } from '@/features/dashboard/components/today-outcome-card';
import { PendingAgingCard } from '@/features/dashboard/components/pending-aging-card';
import { HoldLeftoverCard } from '@/features/dashboard/components/hold-leftover-card';
import { BookFailRetryCard } from '@/features/dashboard/components/book-fail-retry-card';
import { CourierFloorCard } from '@/features/dashboard/components/courier-floor-card';
import { IncompleteOrdersCard } from '@/features/dashboard/components/incomplete-orders-card';
import { InventoryApprovalsCard } from '@/features/dashboard/components/inventory-approvals-card';
import {
  InventoryExpiringLotsCard,
  InventoryFgOnhandCard,
  InventoryFlowTrendCard,
  InventoryOverdueApprovalsCard,
  InventoryProductionTodayCard,
  InventoryPurchasePipelineCard,
  InventoryReconciliationCard,
  InventoryRmCriticalCard,
} from '@/features/dashboard/components/inventory-extra-cards';
import { InventoryFgTodayCard } from '@/features/dashboard/components/inventory-fg-today-card';
import { InventoryPendingReturnedCard } from '@/features/dashboard/components/inventory-pending-returned-card';
import { LowStockCard } from '@/features/dashboard/components/low-stock-card';
import { OrderAgentChart } from '@/features/dashboard/components/order-agent-chart';
import { OrderAgingChart } from '@/features/dashboard/components/order-aging-chart';
import { OrderBookFailCard } from '@/features/dashboard/components/order-book-fail-card';
import { OrderCodChartWidget } from '@/features/dashboard/components/order-cod-chart';
import { OrderCourierChart } from '@/features/dashboard/components/order-courier-chart';
import { OrderCourierOutcomeCard } from '@/features/dashboard/components/order-courier-outcome';
import { OrderHoldChartWidget } from '@/features/dashboard/components/order-hold-chart';
import { OrderOutcomeChart } from '@/features/dashboard/components/order-outcome-chart';
import { OrderPaymentChart } from '@/features/dashboard/components/order-payment-chart';
import { OrderRepeatChartWidget } from '@/features/dashboard/components/order-repeat-chart';
import { OrderUnassignedCard } from '@/features/dashboard/components/order-unassigned-card';
import { OrderSourceChart } from '@/features/dashboard/components/order-source-chart';
import { OrderStatusChart } from '@/features/dashboard/components/order-status-chart';
import { OrderTopProductsCard } from '@/features/dashboard/components/order-top-products';
import { OrderTrendChart } from '@/features/dashboard/components/order-trend-chart';
import { OrderUnbookedAging } from '@/features/dashboard/components/order-unbooked-aging';
import { dashboardGridClass } from '@/features/dashboard/lib/dashboard-grid';
import { useDashboardLayoutContext } from '@/features/dashboard/providers/dashboard-layout-provider';

export function DashboardLiveStrip() {
  const { template } = useDashboardLayoutContext();

  const slots: Record<string, ReactNode> = {
    'agent-me': <AgentMeCard />,
    'agent-compare': <AgentCompareChartWidget />,
    'agent-team': <AgentTeamRankCard />,
    'agent-kpi': <AgentKpiCard />,
    'team-kpi-performance': <TeamKpiPerformanceCard />,
    'order-trend': <OrderTrendChart />,
    'order-status': <OrderStatusChart />,
    'order-source': <OrderSourceChart />,
    'order-courier': <OrderCourierChart />,
    'order-courier-outcome': <OrderCourierOutcomeCard />,
    'order-unbooked': <OrderUnbookedAging />,
    'order-book-fail': <OrderBookFailCard />,
    'order-products': <OrderTopProductsCard />,
    'inventory-fg-today': <InventoryFgTodayCard />,
    'inventory-pending-returned': <InventoryPendingReturnedCard />,
    'inventory-approvals': <InventoryApprovalsCard />,
    'inventory-low-stock': <LowStockCard />,
    'inventory-fg-onhand': <InventoryFgOnhandCard />,
    'inventory-rm-critical': <InventoryRmCriticalCard />,
    'inventory-expiring-lots': <InventoryExpiringLotsCard />,
    'inventory-flow-trend': <InventoryFlowTrendCard />,
    'inventory-production-today': <InventoryProductionTodayCard />,
    'inventory-purchase-pipeline': <InventoryPurchasePipelineCard />,
    'inventory-reconciliation': <InventoryReconciliationCard />,
    'inventory-overdue-approvals': <InventoryOverdueApprovalsCard />,
    'order-payment': <OrderPaymentChart />,
    'order-cod': <OrderCodChartWidget />,
    'order-outcome': <OrderOutcomeChart />,
    'order-aging': <OrderAgingChart />,
    'incomplete-orders': <IncompleteOrdersCard />,
    'followup-queue': <FollowupDueCard />,
    'next-calls': <NextCallsCard />,
    'today-outcome': <TodayOutcomeCard />,
    'pending-aging': <PendingAgingCard />,
    'hold-leftover': <HoldLeftoverCard />,
    'book-fail-retry': <BookFailRetryCard />,
    'order-hold': <OrderHoldChartWidget />,
    'order-repeat': <OrderRepeatChartWidget />,
    'order-unassigned': <OrderUnassignedCard />,
    'order-agents': <OrderAgentChart />,
    'district-top': <DistrictTopTable />,
    'district-map': <DistrictSalesMap />,
    'courier-floor': <CourierFloorCard />,
    'org-setup-gaps': <OrgSetupGapsCard />,
    'hr-today-floor': <HrTodayFloorCard />,
    'hr-attendance-status': <HrAttendanceStatusCard />,
    'hr-attendance-trend': <HrAttendanceTrendChart />,
    'hr-requests-overview': <HrRequestsOverviewCard />,
    'hr-leave-queue': <HrLeaveQueueCard />,
    'hr-correction-queue': <HrCorrectionQueueCard />,
    'hr-roster-today': <HrRosterTodayCard />,
    'hr-off-today': <HrOffTodayCard />,
    'hr-profile-queue': <HrProfileQueueCard />,
    'hr-career-due': <HrCareerDueCard />,
    'hr-payroll-period': <HrPayrollPeriodCard />,
    'hr-staff-purchases': <HrStaffPurchasesCard />,
    'me-attendance-today': <MeAttendanceTodayCard />,
    'me-month-pulse': <MeMonthPulseCard />,
    'me-attendance-trend': <MeAttendanceTrendChart />,
    'me-leave-balance': <MeLeaveBalanceCard />,
    'me-requests': <MeRequestsCard />,
    'me-roster-week': <MeRosterWeekCard />,
    'me-payslip': <MePayslipCard />,
    'me-profile': <MeProfileCard />,
  };

  return (
    <DashboardLayoutBody
      template={template}
      slots={slots}
      gridClassName={dashboardGridClass('lg:grid-cols-12')}
    />
  );
}
