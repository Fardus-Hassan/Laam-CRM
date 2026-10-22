'use client';

import { DonutChart } from '@/components/charts/donut-chart';
import { getSeriesColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { sampleOrderSourceChart } from '@/features/dashboard/data/sample-order-source-chart';
import {
  breakdownToDonut,
  useDashboardBreakdown,
} from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { formatNumber } from '@/lib/format';

function sourceColor(_slug: string, index: number) {
  return getSeriesColor(index);
}

export function OrderSourceChart() {
  const data = useDashboardBreakdown({
    endpoint: 'order-source',
    sampleFor: sampleOrderSourceChart,
    colorFor: sourceColor,
  });

  return (
    <DashboardChartFrame
      loading={data.status === 'loading'}
      title="Order Sources"
      description="Share of each source in this period"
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
          onSegmentClick={(segment) => data.open('source', segment.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
