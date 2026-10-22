'use client';

import { PackageSearch } from 'lucide-react';

import { DonutChart } from '@/components/charts/donut-chart';
import { dashboardStatusColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { sampleOrderStatusChart } from '@/features/dashboard/data/sample-order-status-chart';
import {
  breakdownToDonut,
  useDashboardBreakdown,
} from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { formatNumber } from '@/lib/format';

export function OrderStatusChart() {
  const data = useDashboardBreakdown({
    endpoint: 'order-status',
    sampleFor: sampleOrderStatusChart,
    colorFor: dashboardStatusColor,
  });

  return (
    <DashboardChartFrame
      loading={data.status === 'loading'}
      title="Order Status"
      description="Where orders sit right now"
      compact
      className="h-full"
      showSample={data.showSample}
    >
      {!data.rows.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <PackageSearch className="size-8 text-muted-foreground/70" />
          <p className="text-sm">No orders in this range</p>
        </div>
      ) : (
        <DonutChart
          segments={breakdownToDonut(data.rows)}
          centerValue={formatNumber(data.chart.total)}
          centerLabel="Orders"
          height={148}
          legendPosition="responsive"
          legendVariant="value-percent"
          onSegmentClick={(segment) => data.open('orderStatus', segment.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
