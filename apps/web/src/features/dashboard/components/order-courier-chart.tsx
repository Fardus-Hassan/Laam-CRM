'use client';

import { DonutChart } from '@/components/charts/donut-chart';
import { dashboardCourierColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { sampleOrderCourierChart } from '@/features/dashboard/data/sample-order-extra-charts';
import {
  breakdownToDonut,
  useDashboardBreakdown,
} from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { formatNumber } from '@/lib/format';

export function OrderCourierChart() {
  const data = useDashboardBreakdown({
    endpoint: 'order-courier',
    sampleFor: sampleOrderCourierChart,
    colorFor: dashboardCourierColor,
  });

  return (
    <DashboardChartFrame
      loading={data.status === 'loading'}
      title="Courier coverage"
      description="Who is carrying these orders"
      compact
      className="h-full"
      showSample={data.showSample}
    >
      {!data.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No orders</p>
      ) : (
        <DonutChart
          segments={breakdownToDonut(data.rows)}
          centerValue={formatNumber(data.chart.total)}
          centerLabel="Orders"
          height={148}
          legendPosition="responsive"
          legendVariant="value-percent"
          onSegmentClick={(segment) => data.open('courier', segment.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
