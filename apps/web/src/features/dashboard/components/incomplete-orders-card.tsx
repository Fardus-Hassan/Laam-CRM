'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  incompleteReportSchema,
  type IncompleteReport,
} from '@laam/types';

import { FunnelChart } from '@/components/charts/funnel-chart';
import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { EMPTY_INCOMPLETE_REPORT } from '@/features/dashboard/data/empty-dashboard-charts';
import { sampleIncompleteReport } from '@/features/dashboard/data/sample-order-extra-charts';
import { ordersListHref } from '@/features/dashboard/hooks/use-dashboard-breakdown';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

export function IncompleteOrdersCard() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [report, setReport] = React.useState<IncompleteReport>(
    EMPTY_INCOMPLETE_REPORT,
  );
  const [sample, setSample] = React.useState(false);
  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setReport({ ...sampleIncompleteReport(), from, to });
      setSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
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
  }, [from, to, storeKey]);

  function open(reason?: string) {
    if (preview || sample || !from || !to) return;
    router.push(
      ordersListHref({
        extra: reason ? { reason } : undefined,
        from,
        to,
        storeIds,
        path: '/dashboard/orders/queues/incomplete',
      }),
    );
  }

  return (
    <DashboardChartFrame
      loading={loading}
      title="Incomplete checkout"
      description="Never became a real order"
      compact
      className="h-full"
      showSample={sample}
    >
      {report.total <= 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No incomplete leads
        </p>
      ) : (
        <button type="button" className="w-full text-left" onClick={() => open()}>
          <FunnelChart
            stages={[
              {
                id: 'total',
                label: 'Entered',
                value: report.total,
                percent: 100,
              },
              {
                id: 'open',
                label: 'Still open',
                value: report.stillIncomplete,
                percent: report.total
                  ? Math.round((report.stillIncomplete / report.total) * 1000) / 10
                  : 0,
              },
              {
                id: 'recovered',
                label: 'Recovered',
                value: report.recovered,
                percent: report.recoveryRate,
              },
            ]}
          />
        </button>
      )}
    </DashboardChartFrame>
  );
}
