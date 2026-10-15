import type { OrderSourceChart } from '@laam/types';

/** Local visual sample only — never returned by the live API. */
export const SAMPLE_ORDER_SOURCE_CHART: OrderSourceChart = {
  sample: true,
  total: 186,
  amount: 842_500,
  rows: [
    { slug: 'facebook', label: 'Facebook', color: '#127A3B', count: 54, amount: 248_400 },
    { slug: 'campaign', label: 'Facebook Campaign', color: '#127A3B', count: 38, amount: 174_800 },
    { slug: 'website', label: 'Website', color: '#127A3B', count: 32, amount: 147_200 },
    { slug: 'ecommerce', label: 'Online Store', color: '#127A3B', count: 28, amount: 128_800 },
    { slug: 'landing_page', label: 'Landing Page', color: '#127A3B', count: 16, amount: 73_600 },
    { slug: 'call', label: 'Call', color: '#127A3B', count: 12, amount: 48_000 },
    { slug: 'walk_in', label: 'Walk-in', color: '#127A3B', count: 6, amount: 21_700 },
  ],
};

export function sampleOrderSourceChart(storeIds: string[]): OrderSourceChart {
  if (!storeIds.length) return SAMPLE_ORDER_SOURCE_CHART;
  const factor = 0.4 + (storeIds.join('').length % 5) * 0.1;
  const rows = SAMPLE_ORDER_SOURCE_CHART.rows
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
