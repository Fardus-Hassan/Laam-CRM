'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { courierFloorSchema, type CourierFloor } from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_COURIER_FLOOR } from '@/features/dashboard/data/empty-dashboard-charts';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { env } from '@/config/env';
import { courierApi } from '@/features/courier/api/courier-api';

const SAMPLE: CourierFloor = {
  readyCount: 12,
  submittedToday: 40,
  inTransit: 18,
  deliveredToday: 22,
  failedToday: 2,
};

export function CourierFloorCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const [data, setData] = React.useState<CourierFloor>(EMPTY_COURIER_FLOOR);
  const [showSample, setShowSample] = React.useState(false);

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample) {
      setLoading(false);
      setData(SAMPLE);
      setShowSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    courierApi
      .getFloor({ signal: controller.signal })
      .then((payload) => {
        const parsed = courierFloorSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_COURIER_FLOOR);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const href = '/dashboard/courier';

  function open() {
    if (preview || showSample) return;
    router.push(href);
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Courier floor"
      subtitle={
        data.readyCount
          ? `${data.readyCount} ready to book`
          : 'Nothing waiting to book'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        onMetricClick={() => open()}
        metrics={[
          { id: 'ready', label: 'Ready to book', value: data.readyCount },
          { id: 'submitted', label: 'Booked today', value: data.submittedToday },
          { id: 'transit', label: 'In transit', value: data.inTransit },
          {
            id: 'delivered',
            label: 'Delivered today',
            value: data.deliveredToday,
          },
          { id: 'failed', label: 'Failed today', value: data.failedToday },
        ]}
      />
      <PreviewSafeLink
        href={href}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open courier hub
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
