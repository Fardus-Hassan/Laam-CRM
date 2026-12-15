'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  attendanceTodayAlertsSchema,
  type AttendanceTodayAlerts,
} from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_TODAY_FLOOR } from '@/features/dashboard/data/empty-dashboard-charts';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { env } from '@/config/env';
import { attendanceApi } from '@/features/settings/api/attendance-api';

const SAMPLE: AttendanceTodayAlerts = {
  ...EMPTY_TODAY_FLOOR,
  date: '2026-10-18',
  expectedCount: 24,
  inCount: 21,
  presentCount: 18,
  onLeaveCount: 2,
  lateCount: 3,
  absentCount: 1,
  earlyLeaveCount: 1,
  total: 5,
  badgeCount: 5,
  alertWindowOpen: true,
};

export function HrTodayFloorCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const [data, setData] = React.useState<AttendanceTodayAlerts>(EMPTY_TODAY_FLOOR);
  const [showSample, setShowSample] = React.useState(false);

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample || preview) {
      setLoading(false);
      setData(SAMPLE);
      setShowSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    attendanceApi
      .todayAlerts({ signal: controller.signal })
      .then((payload) => {
        if (controller.signal.aborted) return;
        const parsed = attendanceTodayAlertsSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_TODAY_FLOOR);
          setShowSample(false);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [preview]);

  const href = data.date
    ? `/dashboard/hr/attendance?date=${encodeURIComponent(data.date)}`
    : '/dashboard/hr/attendance';

  function open() {
    if (preview || showSample) return;
    router.push(href);
  }

  const expected = data.expectedCount ?? 0;
  const inCount = data.inCount ?? 0;
  const present = data.presentCount ?? 0;
  const onLeave = data.onLeaveCount ?? 0;

  return (
    <DashboardChartFrame
      loading={loading}
      title="Today floor"
      subtitle={
        expected
          ? `${inCount} of ${expected} in${
              data.alertWindowOpen ? '' : ' · late/absent after grace'
            }`
          : 'No one scheduled today'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        onMetricClick={() => open()}
        metrics={[
          { id: 'present', label: 'On time', value: present },
          { id: 'late', label: 'Late', value: data.lateCount },
          { id: 'absent', label: 'Absent', value: data.absentCount },
          { id: 'leave', label: 'On leave', value: onLeave },
          { id: 'early', label: 'Early leave', value: data.earlyLeaveCount },
        ]}
      />
      <PreviewSafeLink
        href={href}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open attendance
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
