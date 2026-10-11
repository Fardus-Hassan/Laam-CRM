'use client';

import * as React from 'react';
import type { AgentRankRow, SalesHeadDashboard } from '@laam/types';

import { formatCurrency } from '@/lib/format';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { KpiStatGrid } from '@/components/dashboard/kpi-stat-card';
import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { AgentRankList } from '@/components/dashboard/agent-rank-list';
import { AlertFeed } from '@/components/dashboard/alert-feed';
import { PeriodFilter } from '@/components/dashboard/period-filter';
import { MultiLineChart } from '@/components/charts/multi-line-chart';
import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { DonutChart } from '@/components/charts/donut-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { useChartTheme } from '@/components/charts/use-chart-theme';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getDashboardChromeForUser } from '@/features/dashboard/config/dashboard-templates';
import { useViewMore } from '@/features/dashboard/hooks/use-view-more';
import {
  transformAgentRows,
  transformChartPoints,
  transformChartSeries,
  transformDonutSegments,
  transformMonthlyRevenue,
  transformTeamRows,
  scaleMetricValue,
} from '@/features/dashboard/lib/period-data';
import type { DashboardPeriod } from '@/features/dashboard/types/period';
import {
  DepartmentTargetsTable,
  TeamPerformanceTable,
} from '@/features/dashboard/components/tables/dashboard-tables';
import { LowStockBanner } from '@/features/dashboard/components/low-stock-banner';
import { DashboardLayoutBody } from '@/features/dashboard/components/dashboard-layout-body';
import { DistrictSalesMap } from '@/features/dashboard/components/district-sales-map';
import { DASHBOARD_GRID_LG_12 } from '@/features/dashboard/lib/dashboard-grid';
import { DashboardWidget } from '@/features/dashboard/hooks/use-dashboard-widget';

type SalesHeadDashboardViewProps = {
  data: SalesHeadDashboard;
};

type MonthYearPeriod = 'month' | 'year';

const TABLE_SCROLL_CLASS =
  'custom-scrollbar -mx-3 overflow-x-auto px-3 sm:-mx-5 sm:px-5';

export function SalesHeadDashboardView({ data }: SalesHeadDashboardViewProps) {
  const { user } = useAuth();
  const { range, setRange } = useDashboardDate();
  const chrome = user ? getDashboardChromeForUser(user) : null;
  const chartTheme = useChartTheme();
  const summary = data.revenueTarget.summary;

  const [salesTrendPeriod, setSalesTrendPeriod] =
    React.useState<DashboardPeriod>('week');
  const [achievementPeriod, setAchievementPeriod] =
    React.useState<DashboardPeriod>('week');
  const [agentsPeriod, setAgentsPeriod] = React.useState<DashboardPeriod>('week');
  const [orderStatusPeriod, setOrderStatusPeriod] =
    React.useState<DashboardPeriod>('week');
  const [teamPeriod, setTeamPeriod] = React.useState<MonthYearPeriod>('month');
  const [deptPeriod, setDeptPeriod] = React.useState<MonthYearPeriod>('month');
  const [revenuePeriod, setRevenuePeriod] =
    React.useState<MonthYearPeriod>('month');

  const teamViewMore = useViewMore(data.teamPerformance.rows, 3);
  const agentsViewMore = useViewMore(data.topAgents.rows, 3);
  const deptViewMore = useViewMore(data.departmentTargets.rows, 3);
  const alertsViewMore = useViewMore(data.alerts.items, 3);

  const salesTrendSeries = React.useMemo(
    () => transformChartSeries(data.salesTrend.series, salesTrendPeriod),
    [data.salesTrend.series, salesTrendPeriod],
  );

  const achievementData = React.useMemo(
    () =>
      transformChartPoints(data.revenueTarget.dailyAchievement, achievementPeriod),
    [data.revenueTarget.dailyAchievement, achievementPeriod],
  );

  const monthlyRevenueData = React.useMemo(() => {
    const period: DashboardPeriod =
      revenuePeriod === 'month' ? 'month' : 'year';
    return transformMonthlyRevenue(data.monthlyRevenue.data, period);
  }, [data.monthlyRevenue.data, revenuePeriod]);

  const orderStatusSegments = React.useMemo(
    () => transformDonutSegments(data.orderStatus.segments, orderStatusPeriod),
    [data.orderStatus.segments, orderStatusPeriod],
  );

  const totalSales = React.useMemo(
    () => scaleMetricValue(data.orderStatus.totalSales, orderStatusPeriod),
    [data.orderStatus.totalSales, orderStatusPeriod],
  );

  const teamRows = React.useMemo(() => {
    const period: DashboardPeriod = teamPeriod === 'month' ? 'month' : 'year';
    return transformTeamRows(teamViewMore.visibleItems, period);
  }, [teamViewMore.visibleItems, teamPeriod]);

  const agentRows = React.useMemo(
    () =>
      transformAgentRows(
        agentsViewMore.visibleItems as AgentRankRow[],
        agentsPeriod,
      ),
    [agentsViewMore.visibleItems, agentsPeriod],
  );

  const deptRows = React.useMemo(() => {
    if (deptPeriod === 'month') {
      return deptViewMore.visibleItems;
    }

    return deptViewMore.visibleItems.map((row) => ({
      ...row,
      monthlyTarget: scaleMetricValue(row.monthlyTarget, 'year'),
      achieved: scaleMetricValue(row.achieved, 'year'),
    }));
  }, [deptViewMore.visibleItems, deptPeriod]);

  const slots = React.useMemo(
    () => ({
      kpis: (
        <DashboardWidget widget="kpis">
          <KpiStatGrid metrics={data.kpis} />
        </DashboardWidget>
      ),
      'sales-trend': (
        <DashboardCard
          title={data.salesTrend.title}
          action={
            <PeriodFilter
              value={salesTrendPeriod}
              onChange={setSalesTrendPeriod}
            />
          }
          className="min-w-0"
          contentClassName="min-w-0 pt-1 sm:pt-2"
        >
          <MultiLineChart series={salesTrendSeries} />
        </DashboardCard>
      ),
      'revenue-target': (
        <DashboardWidget widget="revenue">
          <DashboardCard title={data.revenueTarget.title} className="min-w-0">
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-stretch">
                <div className="h-[140px] w-[140px] shrink-0 sm:h-[148px] sm:w-[148px]">
                  <DonutChart
                    segments={[
                      {
                        id: 'achieved',
                        label: 'Achieved',
                        value: summary.achieved,
                        percent: summary.achievementPercent,
                        color: CHART_COLORS.primary,
                      },
                      {
                        id: 'remaining',
                        label: 'Remaining',
                        value: summary.remaining,
                        percent: 100 - summary.achievementPercent,
                        color: chartTheme.donutTrack,
                      },
                    ]}
                    centerValue={`${summary.achievementPercent}%`}
                    centerLabel="Achievement"
                    height={148}
                    showLegend={false}
                    showTooltip={false}
                    className="h-full"
                  />
                </div>

                <div
                  className="hidden w-px shrink-0 bg-border/70 sm:block"
                  aria-hidden
                />

                <dl className="flex w-full min-w-0 flex-col justify-center divide-y divide-border/70 sm:flex-1">
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs text-muted-foreground">Target</dt>
                    <dd className="text-right text-sm font-semibold">
                      {formatCurrency(summary.target)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs text-muted-foreground">Achieved</dt>
                    <dd className="text-right text-sm font-semibold text-primary">
                      {formatCurrency(summary.achieved)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-xs text-muted-foreground">Remaining</dt>
                    <dd className="text-right text-sm font-semibold">
                      {formatCurrency(summary.remaining)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-border/70 pt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Daily Achievement Trend
                  </p>
                  <PeriodFilter
                    value={achievementPeriod}
                    onChange={setAchievementPeriod}
                  />
                </div>
                <SimpleBarChart
                  data={achievementData}
                  size="sm"
                  valueFormatter={(value) => `${value}%`}
                  color={CHART_COLORS.secondary}
                />
              </div>
            </div>
          </DashboardCard>
        </DashboardWidget>
      ),
      'overall-performance': (
        <DashboardCard title={data.overallPerformance.title} className="min-w-0">
          <MetricRowList metrics={data.overallPerformance.metrics} />
        </DashboardCard>
      ),
      'team-performance': (
        <DashboardWidget widget="team">
          <DashboardCard
            title={data.teamPerformance.title}
            action={
              <PeriodFilter
                value={teamPeriod}
                onChange={(period) => setTeamPeriod(period as MonthYearPeriod)}
                options={['month', 'year']}
              />
            }
            className="min-w-0"
            contentClassName={TABLE_SCROLL_CLASS}
            footer={teamViewMore.footer}
          >
            <TeamPerformanceTable rows={teamRows} />
          </DashboardCard>
        </DashboardWidget>
      ),
      'top-agents': (
        <DashboardWidget widget="team">
          <DashboardCard
            title={data.topAgents.title}
            action={
              <PeriodFilter value={agentsPeriod} onChange={setAgentsPeriod} />
            }
            className="min-w-0"
            footer={agentsViewMore.footer}
          >
            <AgentRankList rows={agentRows} />
          </DashboardCard>
        </DashboardWidget>
      ),
      'order-status': (
        <DashboardWidget widget="orders">
          <DashboardCard
            title={data.orderStatus.title}
            action={
              <PeriodFilter
                value={orderStatusPeriod}
                onChange={setOrderStatusPeriod}
              />
            }
            className="min-w-0"
          >
            <DonutChart
              segments={orderStatusSegments}
              centerValue={totalSales.toLocaleString('en-BD')}
              centerLabel="Total Sales"
              height={180}
              legendPosition="responsive"
            />
          </DashboardCard>
        </DashboardWidget>
      ),
      'department-targets': (
        <DashboardCard
          title={data.departmentTargets.title}
          action={
            <PeriodFilter
              value={deptPeriod}
              onChange={(period) => setDeptPeriod(period as MonthYearPeriod)}
              options={['month', 'year']}
            />
          }
          className="min-w-0"
          contentClassName={TABLE_SCROLL_CLASS}
          footer={deptViewMore.footer}
        >
          <DepartmentTargetsTable rows={deptRows} />
        </DashboardCard>
      ),
      'monthly-revenue': (
        <DashboardWidget widget="revenue">
          <DashboardCard
            title={data.monthlyRevenue.title}
            action={
              <PeriodFilter
                value={revenuePeriod}
                onChange={(period) => setRevenuePeriod(period as MonthYearPeriod)}
                options={['month', 'year']}
              />
            }
            className="min-w-0"
          >
            <SimpleBarChart data={monthlyRevenueData} size="lg" />
          </DashboardCard>
        </DashboardWidget>
      ),
      alerts: (
        <DashboardCard
          title={data.alerts.title}
          className="min-w-0"
          footer={alertsViewMore.footer}
        >
          <AlertFeed items={alertsViewMore.visibleItems} />
        </DashboardCard>
      ),
    }),
    [
      achievementData,
      achievementPeriod,
      agentRows,
      agentsPeriod,
      agentsViewMore.footer,
      alertsViewMore.footer,
      alertsViewMore.visibleItems,
      chartTheme.donutTrack,
      data,
      deptPeriod,
      deptRows,
      deptViewMore.footer,
      monthlyRevenueData,
      orderStatusPeriod,
      orderStatusSegments,
      revenuePeriod,
      salesTrendPeriod,
      salesTrendSeries,
      summary,
      teamPeriod,
      teamRows,
      teamViewMore.footer,
      totalSales,
    ],
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
      <LowStockBanner />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground sm:text-lg">
            {chrome?.title ?? data.title}
          </h2>
          {chrome?.welcomeMessage || data.subtitle ? (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {chrome?.welcomeMessage ?? null}
              {chrome?.welcomeMessage && (chrome.subtitle || data.subtitle) ? ' · ' : null}
              <span className={chrome?.welcomeMessage ? 'text-foreground' : undefined}>
                {chrome?.subtitle ?? data.subtitle}
              </span>
            </p>
          ) : null}
        </div>
        <DateRangePicker
          value={range}
          onChange={setRange}
          align="end"
          className="w-full sm:w-auto"
        />
      </div>

      <DistrictSalesMap />

      <DashboardLayoutBody
        template="sales_head"
        slots={slots}
        gridClassName={DASHBOARD_GRID_LG_12}
      />
    </div>
  );
}
