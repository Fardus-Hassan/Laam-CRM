'use client';

import * as React from 'react';
import {
  incompleteReportSchema,
  type IncompleteReport,
} from '@laam/types';

import { FunnelChart } from '@/components/charts/funnel-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_INCOMPLETE_REPORT } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleIncompleteReport } from '@/features/dashboard/data/sample-order-extra-charts';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

export function IncompleteOrdersCard() {
  const { isoRange, timeFrom, timeTo, websiteStoreIds: storeIds } = useDashboardDate();
  const [report, setReport] = React.useState<IncompleteReport>(
    EMPTY_INCOMPLETE_REPORT,
  );
  const [sample, setSample] = React.useState(false);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (!from || !to) return;
    if (env.dashboardSample) {
      setLoading(false);
      setReport({ ...sampleIncompleteReport(), from, to });
      setSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    if (timeFrom && timeTo) {
      params.set('timeFrom', timeFrom);
      params.set('timeTo', timeTo);
    }
    apiRequest<unknown>(
      `${crmEndpoints.orders}/incomplete/report?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        const parsed = incompleteReportSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setReport(parsed.data);
        setSample(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setReport(EMPTY_INCOMPLETE_REPORT);
        setSample(false);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey, timeFrom, timeTo]);

  const converted = report.selfCompleted + report.recovered;
  const notConverted = report.notConverted ?? report.stillIncomplete + report.cancelled;
  const share = (value: number) =>
    report.total ? Math.round((value / report.total) * 1000) / 10 : 0;
  const stages = [
    { id: 'total', label: 'Entered', value: report.total, percent: 100 },
    { id: 'converted', label: 'Converted', value: converted, percent: share(converted) },
    {
      id: 'open',
      label: 'Not converted',
      value: notConverted,
      percent: share(notConverted),
    },
    ...(report.deleted > 0
      ? [
          {
            id: 'deleted',
            label: 'Deleted',
            value: report.deleted,
            percent: share(report.deleted),
          },
        ]
      : []),
  ];

  return (
    <DashboardChartFrame
      loading={loading}
      title="Incomplete checkout"
      description="Entered, then converted or not"
      compact
      className="h-full"
      showSample={sample}
    >
      {report.total <= 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No incomplete leads
        </p>
      ) : (
        <FunnelChart stages={stages} />
      )}
    </DashboardChartFrame>
  );
}
