'use client';

import * as React from 'react';
import {
  payrollPeriodSnapshotSchema,
  type PayrollPeriodSnapshot,
} from '@laam/types';

import { MetricRowList } from '@/components/dashboard/metric-row-list';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_PAYROLL_PERIOD } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { formatCurrency } from '@/lib/format';

const SAMPLE: PayrollPeriodSnapshot = {
  yearMonth: '2026-10',
  generated: true,
  status: 'draft',
  lineCount: 24,
  totalNetBdt: 412000,
};

export function HrPayrollPeriodCard() {
  const [data, setData] =
    React.useState<PayrollPeriodSnapshot>(EMPTY_PAYROLL_PERIOD);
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
    payrollApi
      .currentPeriod({ signal: controller.signal })
      .then((payload) => {
        const parsed = payrollPeriodSnapshotSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_PAYROLL_PERIOD);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const statusLabel = !data.generated
    ? 'Not generated'
    : data.status === 'paid'
      ? 'Paid'
      : data.status === 'approved'
        ? 'Approved'
        : 'Draft';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Payroll period"
      subtitle={data.yearMonth || 'This month'}
      compact
      className="h-full"
      showSample={showSample}
    >
      <MetricRowList
        className="space-y-3"
        metrics={[
          { id: 'status', label: 'Status', value: statusLabel },
          { id: 'lines', label: 'Payslips', value: data.lineCount },
          {
            id: 'net',
            label: 'Net (generated)',
            value: data.generated ? formatCurrency(data.totalNetBdt) : '—',
          },
        ]}
      />
      <PreviewSafeLink
        href="/dashboard/hr/payroll"
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open payroll
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
