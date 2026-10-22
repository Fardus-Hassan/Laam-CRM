'use client';

import { DonutChart } from '@/components/charts/donut-chart';
import { dashboardPaymentColor } from '@/components/charts/chart-theme';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { sampleOrderPaymentChart } from '@/features/dashboard/data/sample-order-extra-charts';
import {
  breakdownToDonut,
  useDashboardBreakdown,
} from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { formatNumber } from '@/lib/format';

export function OrderPaymentChart() {
  const data = useDashboardBreakdown({
    endpoint: 'order-payment',
    sampleFor: sampleOrderPaymentChart,
    colorFor: dashboardPaymentColor,
  });

  return (
    <DashboardChartFrame
      loading={data.status === 'loading'}
      title="How they pay"
      description="COD vs collected money"
      compact
      className="h-full"
      showSample={data.showSample}
    >
      {!data.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No payments</p>
      ) : (
        <DonutChart
          segments={breakdownToDonut(data.rows)}
          centerValue={formatNumber(data.chart.total)}
          centerLabel="Orders"
          height={148}
          legendPosition="responsive"
          legendVariant="value-percent"
          onSegmentClick={(segment) => data.open('paymentStatus', segment.id)}
        />
      )}
    </DashboardChartFrame>
  );
}
