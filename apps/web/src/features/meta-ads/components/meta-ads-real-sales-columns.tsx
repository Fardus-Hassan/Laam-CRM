import type { MetaAdsRealSalesRow } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { MetaRealSalesRoas, MetaUsdAmount } from '@/features/meta-ads/components/meta-fx';

const STATUS_COLUMNS: Array<{ key: keyof MetaAdsRealSalesRow['statuses']; label: string }> = [
  { key: 'incomplete', label: 'Incomplete' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'in_courier', label: 'In courier' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'returned', label: 'Returned' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'other', label: 'Other' },
];

function metricColumn(
  id:
    | 'orders'
    | 'metaOrders'
    | 'courierSubmitted'
    | 'courierSubmittedAmount'
    | 'spend'
    | 'costPerPurchase'
    | 'roas'
    | 'conversion',
  label: string,
  options?: {
    money?: boolean;
    currency?: 'usd' | 'bdt';
    suffix?: string;
    size?: number;
    lowerIsBetter?: boolean;
  },
): CrmColumnDef<MetaAdsRealSalesRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    enableSorting: true,
    size: options?.size ?? 140,
    minSize: 120,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.money && options.currency !== 'bdt' ? (
        <MetaUsdAmount
          lowerIsBetter={options.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ) : (
        <MetaAdsMetricCell
          money={options?.money}
          currency={options?.currency}
          suffix={options?.suffix}
          lowerIsBetter={options?.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ),
  };
}

export function buildMetaAdsRealSalesColumns(): CrmColumnDef<MetaAdsRealSalesRow>[] {
  return [
    {
      id: 'accountName',
      accessorFn: (row) => row.accountName || row.adAccountId,
      header: 'Ad account',
      enableSorting: true,
      size: 170,
      minSize: 130,
      meta: { label: 'Ad account', priority: 'primary' },
      cell: ({ row }) => (
        <span className="text-sm">{row.original.accountName || row.original.adAccountId || '—'}</span>
      ),
    },
    {
      id: 'campaignName',
      accessorKey: 'campaignName',
      header: 'Campaign',
      enableSorting: true,
      size: 220,
      minSize: 160,
      meta: { label: 'Campaign', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.campaignName}</div>
          <div className="text-[11px] text-muted-foreground">
            {row.original.matched ? row.original.campaignId : 'UTM is not a campaign id'}
          </div>
          {row.original.status ? (
            <Badge variant={row.original.status === 'ACTIVE' ? 'success' : 'secondary'}>
              {row.original.status.toLowerCase()}
            </Badge>
          ) : null}
        </div>
      ),
    },
    metricColumn('orders', 'CRM orders', { size: 120 }),
    metricColumn('metaOrders', 'Meta orders', { size: 130 }),
    metricColumn('courierSubmitted', 'Courier submitted', { size: 160 }),
    metricColumn('courierSubmittedAmount', 'Submitted amount', { money: true, currency: 'bdt', size: 160 }),
    metricColumn('spend', 'Spend', { money: true }),
    metricColumn('costPerPurchase', 'Cost / submitted', { money: true, size: 160, lowerIsBetter: true }),
    {
      id: 'roas',
      accessorFn: (row) => row.roas,
      header: 'ROAS',
      enableSorting: true,
      size: 110,
      minSize: 96,
      meta: { label: 'ROAS', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <MetaRealSalesRoas
          roas={row.original.roas}
          compareRoas={row.original.compare.roas}
          change={row.original.change.roas}
        />
      ),
    },
    metricColumn('conversion', 'Conversion', { suffix: '%', size: 130 }),
    ...STATUS_COLUMNS.map(
      (column): CrmColumnDef<MetaAdsRealSalesRow> => ({
        id: column.key,
        accessorFn: (row) => row.statuses[column.key],
        header: column.label,
        enableSorting: true,
        size: 110,
        minSize: 96,
        meta: { label: column.label, cellClassName: 'text-right', headerClassName: 'text-right' },
        cell: ({ row }) => (
          <div className="text-right tabular-nums">{row.original.statuses[column.key] || '—'}</div>
        ),
      }),
    ),
  ];
}
