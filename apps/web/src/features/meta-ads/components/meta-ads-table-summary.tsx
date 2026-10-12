'use client';

import type { MetaAdsDashboardRow, MetaAdsListTotals, MetaAdsRealSalesRow } from '@laam/types';

import type { CrmSummaryItem } from '@/features/crm/components/crm-summary-strip';
import { metaMoney } from '@/features/meta-ads/components/meta-fx';
import { formatCurrency, formatUsd } from '@/lib/format';

function money(usd: number, rate: number | null): string {
  const shown = metaMoney(usd, rate);
  return shown.currency === 'bdt' ? formatCurrency(shown.value) : formatUsd(shown.value);
}

function ratio(part: number, whole: number, scale = 1): string {
  if (!whole) return '—';
  return ((part / whole) * scale).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function dashboardSummary(rows: MetaAdsDashboardRow[], rate: number | null): CrmSummaryItem[] {
  const spend = rows.reduce((sum, row) => sum + row.spend, 0);
  const purchases = rows.reduce((sum, row) => sum + row.purchases, 0);
  const purchaseValue = rows.reduce((sum, row) => sum + row.purchaseValue, 0);
  const impressions = rows.reduce((sum, row) => sum + (row.impressions ?? 0), 0);
  const clicks = rows.reduce((sum, row) => sum + (row.clicks ?? 0), 0);
  return [
    { id: 'count', label: 'Campaigns', value: String(rows.length), hint: 'Total' },
    { id: 'purchases', label: 'Purchases', value: purchases.toLocaleString(), hint: 'Total' },
    { id: 'spend', label: 'Spend', value: money(spend, rate), hint: 'Total' },
    { id: 'value', label: 'Purchase value', value: money(purchaseValue, rate), hint: 'Total' },
    {
      id: 'cpr',
      label: 'Cost / purchase',
      value: purchases ? money(spend / purchases, rate) : '—',
      hint: 'Total spend ÷ purchases',
    },
    {
      id: 'roas',
      label: 'ROAS',
      value: ratio(purchaseValue, spend),
      hint: 'Total value ÷ spend',
    },
    {
      id: 'ctr',
      label: 'CTR',
      value: impressions ? `${ratio(clicks, impressions, 100)}%` : '—',
      hint: 'Total clicks ÷ impressions',
    },
    {
      id: 'cpm',
      label: 'CPM',
      value: impressions ? money((spend / impressions) * 1000, rate) : '—',
      hint: 'Total spend per 1,000 impressions',
    },
  ];
}

export function realSalesSummary(
  rows: MetaAdsRealSalesRow[],
  displayRate: number | null,
  savedRate: number | null,
): CrmSummaryItem[] {
  const orders = rows.reduce((sum, row) => sum + row.orders, 0);
  const metaOrders = rows.reduce((sum, row) => sum + row.metaOrders, 0);
  const submitted = rows.reduce((sum, row) => sum + row.courierSubmitted, 0);
  const submittedAmount = rows.reduce((sum, row) => sum + row.courierSubmittedAmount, 0);
  const spend = rows.reduce((sum, row) => sum + row.spend, 0);
  const spendTaka = savedRate && savedRate > 0 ? spend * savedRate : null;
  return [
    { id: 'count', label: 'Campaigns', value: String(rows.length), hint: 'Total' },
    { id: 'orders', label: 'CRM orders', value: orders.toLocaleString(), hint: 'Total' },
    { id: 'meta', label: 'Meta orders', value: metaOrders.toLocaleString(), hint: 'Total' },
    { id: 'submitted', label: 'Courier submitted', value: submitted.toLocaleString(), hint: 'Total' },
    {
      id: 'amount',
      label: 'Submitted amount',
      value: formatCurrency(submittedAmount),
      hint: 'Total',
    },
    { id: 'spend', label: 'Spend', value: money(spend, displayRate), hint: 'Total' },
    {
      id: 'cost',
      label: 'Real CPR',
      value: submitted ? money(spend / submitted, displayRate) : '—',
      hint: 'Total spend ÷ submitted',
    },
    {
      id: 'roas',
      label: 'ROAS',
      value: spendTaka ? ratio(submittedAmount, spendTaka) : ratio(submittedAmount, spend),
      hint: spendTaka ? 'Submitted amount ÷ spend in taka' : 'Set $1 to calculate in taka',
    },
    {
      id: 'conversion',
      label: 'Conversion',
      value: orders ? `${ratio(submitted, orders, 100)}%` : '—',
      hint: 'Submitted ÷ CRM orders',
    },
  ];
}

export function listSummary(totals: MetaAdsListTotals | null, rate: number | null): CrmSummaryItem[] {
  if (!totals) return [];
  return [
    { id: 'count', label: 'Rows', value: totals.count.toLocaleString(), hint: 'Total in this filter' },
    { id: 'spend', label: 'Spend', value: money(totals.spend, rate), hint: 'Total' },
    { id: 'impressions', label: 'Impressions', value: totals.impressions.toLocaleString(), hint: 'Total' },
    { id: 'clicks', label: 'Clicks', value: totals.clicks.toLocaleString(), hint: 'Total' },
    { id: 'purchases', label: 'Purchases', value: totals.purchases.toLocaleString(), hint: 'Total' },
    {
      id: 'value',
      label: 'Purchase value',
      value: money(totals.purchaseValue, rate),
      hint: 'Total',
    },
    {
      id: 'cpr',
      label: 'Cost / purchase',
      value: totals.purchases ? money(totals.spend / totals.purchases, rate) : '—',
      hint: 'Total spend ÷ purchases',
    },
    {
      id: 'roas',
      label: 'ROAS',
      value: ratio(totals.purchaseValue, totals.spend),
      hint: 'Total value ÷ spend',
    },
    {
      id: 'ctr',
      label: 'CTR',
      value: totals.impressions ? `${ratio(totals.clicks, totals.impressions, 100)}%` : '—',
      hint: 'Total clicks ÷ impressions',
    },
    {
      id: 'cpc',
      label: 'CPC',
      value: totals.clicks ? money(totals.spend / totals.clicks, rate) : '—',
      hint: 'Total spend ÷ clicks',
    },
    {
      id: 'cpm',
      label: 'CPM',
      value: totals.impressions ? money((totals.spend / totals.impressions) * 1000, rate) : '—',
      hint: 'Total spend per 1,000 impressions',
    },
  ];
}

export function MetaAdsSummaryStrip({ items }: { items: CrmSummaryItem[] }) {
  if (!items.length) return null;
  return (
    <div className="flex gap-2 overflow-x-auto">
      {items.map((item) => (
        <div key={item.id} className="min-w-[8.5rem] flex-1 rounded-md border bg-card px-3 py-2">
          <p className="truncate text-[11px] text-muted-foreground">{item.label}</p>
          <p className="truncate text-sm font-semibold tabular-nums">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
