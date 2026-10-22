'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

import { SimpleBarChart } from '@/components/charts/simple-bar-chart';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';
import { env } from '@/config/env';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { useDashboardDate } from '@/features/dashboard/providers/dashboard-date-provider';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { formatCurrency } from '@/lib/format';

type DistrictSales = {
  totals: { orders: number; amount: number };
  unassigned: { orders: number; amount: number };
  districts: Array<{ name: string; orders: number; amount: number }>;
};

const EMPTY: DistrictSales = {
  totals: { orders: 0, amount: 0 },
  unassigned: { orders: 0, amount: 0 },
  districts: [],
};

const SAMPLE: DistrictSales = {
  totals: { orders: 186, amount: 842_500 },
  unassigned: { orders: 12, amount: 48_000 },
  districts: [
    { name: 'Dhaka', orders: 64, amount: 312_000 },
    { name: 'Chittagong', orders: 28, amount: 126_000 },
    { name: 'Gazipur', orders: 18, amount: 81_000 },
    { name: 'Narayanganj', orders: 14, amount: 62_000 },
    { name: 'Sylhet', orders: 11, amount: 48_000 },
    { name: 'Khulna', orders: 9, amount: 39_000 },
    { name: 'Rajshahi', orders: 8, amount: 34_000 },
    { name: 'Cumilla', orders: 7, amount: 31_000 },
  ],
};

export function DistrictTopTable() {
  const router = useRouter();
  const preview = useIsDashboardPreview();
  const { isoRange, websiteStoreIds: storeIds } = useDashboardDate();
  const [sales, setSales] = React.useState<DistrictSales>(EMPTY);
  const [sample, setSample] = React.useState(false);

  const from = isoRange?.from;
  const to = isoRange?.to;
  const storeKey = storeIds.join(',');

  const [loading, setLoading] = React.useState(env.useApi);

  React.useEffect(() => {
    if (!from || !to) return;
    if (!env.useApi) {
      setLoading(false);
      setSales(SAMPLE);
      setSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ from, to });
    if (storeKey) params.set('websiteStoreIds', storeKey);
    apiRequest<DistrictSales>(
      `${crmEndpoints.dashboard}/district-sales?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((payload) => {
        setSales(payload);
        setSample(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setSales(EMPTY);
        setSample(false);
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [from, to, storeKey]);

  const ranked = [...sales.districts]
    .filter((row) => row.orders > 0)
    .sort((a, b) => b.amount - a.amount || b.orders - a.orders)
    .slice(0, 5);
  function openDistrict(name: string) {
    if (preview || sample || !from || !to) return;
    const params = new URLSearchParams();
    params.set('district', name);
    params.set('dateRange', 'custom');
    params.set('dateFrom', from);
    params.set('dateTo', to);
    if (storeIds.length) params.set('websiteStoreIds', storeIds.join(','));
    router.push(`/dashboard/orders?${params.toString()}`);
  }

  return (
    <DashboardCard
      loading={loading}
      title="Top districts"
      description="Highest order value"
      compact
      className="h-full min-w-0"
      action={
        <WidgetFilterAction
          extra={
            sample ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Sample
              </Badge>
            ) : null
          }
        />
      }
    >
      {!ranked.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No district sales in this range
        </p>
      ) : (
        <SimpleBarChart
          data={ranked.map((row) => ({
            label: row.name,
            value: row.amount,
          }))}
          size="md"
          color={CHART_COLORS.primary}
          valueFormatter={(value) => formatCurrency(value, { compact: true })}
          onBarClick={(point) => openDistrict(point.label)}
        />
      )}
    </DashboardCard>
  );
}
