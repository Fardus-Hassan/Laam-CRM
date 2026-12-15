'use client';

import * as React from 'react';
import { orgSetupGapsSchema, type OrgSetupGaps } from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_SETUP_GAPS } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: OrgSetupGaps = {
  checked: 6,
  gapCount: 2,
  items: [
    {
      id: 'sms',
      title: 'SMS gateway not set',
      detail: 'Status SMS will not send until a gateway is connected.',
      href: '/dashboard/settings/integrations/sms',
    },
    {
      id: 'website',
      title: 'No website store',
      detail: 'Add a Woo/store ingest token to pull website orders.',
      href: '/dashboard/settings/integrations/websites',
    },
  ],
};

export function OrgSetupGapsCard() {
  const [data, setData] = React.useState<OrgSetupGaps>(EMPTY_SETUP_GAPS);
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
    apiRequest<unknown>('/crm/settings/setup-gaps', {
      signal: controller.signal,
    })
      .then((payload) => {
        const parsed = orgSetupGapsSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_SETUP_GAPS);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  return (
    <DashboardChartFrame
      loading={loading}
      title="Setup gaps"
      subtitle={
        data.gapCount
          ? `${data.gapCount} to finish`
          : data.checked
            ? 'Courier, SMS, website, and invites look set'
            : 'Could not load setup status'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No setup gaps</p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.items).map((row) => (
            <li
              key={row.id}
              className="border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <PreviewSafeLink
                href={row.href}
                className="block min-w-0 hover:underline"
              >
                <p className="truncate text-sm font-medium">{row.title}</p>
                <p className="truncate text-xs text-muted-foreground">{row.detail}</p>
              </PreviewSafeLink>
            </li>
          ))}
        </ul>
      )}
    </DashboardChartFrame>
  );
}
