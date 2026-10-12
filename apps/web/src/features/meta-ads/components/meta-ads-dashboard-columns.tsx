import type { MetaAdsDashboardRow } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { MetaUsdAmount, MetaUsdText } from '@/features/meta-ads/components/meta-fx';

function metricColumn(
  id: 'purchases' | 'costPerPurchase' | 'spend' | 'purchaseValue' | 'roas' | 'ctr' | 'cpm',
  label: string,
  options?: { money?: boolean; suffix?: string; size?: number; lowerIsBetter?: boolean },
): CrmColumnDef<MetaAdsDashboardRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    enableSorting: true,
    size: options?.size ?? 130,
    minSize: 110,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.money ? (
        <MetaUsdAmount
          lowerIsBetter={options.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ) : (
        <MetaAdsMetricCell
          suffix={options?.suffix}
          lowerIsBetter={options?.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ),
  };
}

export function buildMetaAdsDashboardColumns(): CrmColumnDef<MetaAdsDashboardRow>[] {
  return [
    {
      id: 'accountName',
      accessorFn: (row) => row.accountName || row.adAccountId,
      header: 'Ad account',
      enableSorting: true,
      size: 180,
      minSize: 140,
      meta: { label: 'Ad account', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="text-sm">{row.original.accountName || row.original.adAccountId}</div>
          <div className="text-[11px] text-muted-foreground">{row.original.adAccountId}</div>
        </div>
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
          <div className="text-[11px] text-muted-foreground">{row.original.campaignId}</div>
        </div>
      ),
    },
    metricColumn('purchases', 'Purchase', { size: 120 }),
    metricColumn('costPerPurchase', 'Cost / purchase', { money: true, size: 150, lowerIsBetter: true }),
    metricColumn('spend', 'Spend', { money: true }),
    metricColumn('purchaseValue', 'Purchase value', { money: true, size: 150 }),
    metricColumn('roas', 'ROAS', { size: 110 }),
    metricColumn('ctr', 'CTR', { suffix: '%', size: 110 }),
    metricColumn('cpm', 'CPM', { money: true, size: 120, lowerIsBetter: true }),
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
      enableSorting: true,
      size: 110,
      meta: { label: 'Status' },
      cell: ({ row }) =>
        row.original.status ? (
          <Badge variant={row.original.status === 'ACTIVE' ? 'success' : 'secondary'}>
            {row.original.status.toLowerCase()}
          </Badge>
        ) : (
          '—'
        ),
    },
    {
      id: 'dailyBudget',
      accessorFn: (row) => row.dailyBudget ?? -1,
      header: 'Daily budget',
      enableSorting: true,
      size: 140,
      meta: { label: 'Daily budget', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {row.original.dailyBudget == null ? (
            '—'
          ) : (
            <>
              <MetaUsdText value={row.original.dailyBudget} />
              /day
            </>
          )}
        </div>
      ),
    },
  ];
}
