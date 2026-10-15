import type { OrderStatusChart } from '@laam/types';

/** Local visual sample only — never returned by the live API. */
export const SAMPLE_ORDER_STATUS_CHART: OrderStatusChart = {
  sample: true,
  total: 186,
  amount: 842_500,
  rows: [
    {
      slug: 'pending',
      label: 'Pending',
      color: 'hsl(38 92% 48%)',
      count: 42,
      amount: 168_000,
    },
    {
      slug: 'confirmed',
      label: 'Confirmed',
      color: 'hsl(152 62% 36%)',
      count: 31,
      amount: 148_800,
    },
    {
      slug: 'in_courier',
      label: 'In Courier',
      color: 'hsl(217 78% 48%)',
      count: 38,
      amount: 182_400,
    },
    {
      slug: 'courier_hold',
      label: 'Courier Hold',
      color: 'hsl(24 85% 48%)',
      count: 9,
      amount: 36_000,
    },
    {
      slug: 'delivered',
      label: 'Delivered',
      color: 'hsl(173 58% 34%)',
      count: 28,
      amount: 134_400,
    },
    {
      slug: 'completed',
      label: 'Completed',
      color: 'hsl(152 72% 28%)',
      count: 24,
      amount: 120_000,
    },
    {
      slug: 'cancelled',
      label: 'Cancelled',
      color: 'hsl(0 0% 46%)',
      count: 8,
      amount: 28_800,
    },
    {
      slug: 'returned',
      label: 'Returned',
      color: 'hsl(350 70% 48%)',
      count: 6,
      amount: 24_100,
    },
  ],
};

export const SAMPLE_WEBSITE_STORES = [
  { id: 'sample-woo', name: 'Laam Shop' },
  { id: 'sample-landing', name: 'Landing site' },
];

export function sampleOrderStatusChart(storeIds: string[]): OrderStatusChart {
  if (!storeIds.length) return SAMPLE_ORDER_STATUS_CHART;
  const factor = 0.35 + (storeIds.join('').length % 6) * 0.1;
  const rows = SAMPLE_ORDER_STATUS_CHART.rows
    .map((row) => ({
      ...row,
      count: Math.max(1, Math.round(row.count * factor)),
      amount: Math.round(row.amount * factor),
    }))
    .filter((row) => row.count > 0);
  return {
    sample: true,
    total: rows.reduce((sum, row) => sum + row.count, 0),
    amount: rows.reduce((sum, row) => sum + row.amount, 0),
    rows,
  };
}
