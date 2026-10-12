import type { MetaAdsLevel, MetaAdsRow } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { MetaUsdAmount, MetaUsdText } from '@/features/meta-ads/components/meta-fx';

export function buildMetaAdsListColumns(level: MetaAdsLevel): CrmColumnDef<MetaAdsRow>[] {
  const columns: CrmColumnDef<MetaAdsRow>[] = [
    {
      id: 'objectName',
      accessorKey: 'objectName',
      header: 'Name',
      size: 240,
      minSize: 180,
      meta: { label: 'Name', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.objectName}</div>
          <div className="text-[11px] text-muted-foreground">{row.original.objectId}</div>
        </div>
      ),
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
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
  ];
  if (level !== 'campaign') {
    columns.push({
      id: 'campaignName',
      accessorKey: 'campaignName',
      header: 'Campaign',
      size: 180,
      meta: { label: 'Campaign' },
      cell: ({ row }) => row.original.campaignName || '—',
    });
  }
  if (level === 'ad') {
    columns.push({
      id: 'adsetName',
      accessorKey: 'adsetName',
      header: 'Ad set',
      size: 180,
      meta: { label: 'Ad set' },
      cell: ({ row }) => row.original.adsetName || '—',
    });
  }
  columns.push(
    comparedColumn('purchases', 'Purchase'),
    comparedColumn('costPerPurchase', 'Cost / purchase', { money: true, lowerIsBetter: true }),
    comparedColumn('spend', 'Spend', { money: true }),
    comparedColumn('purchaseValue', 'Purchase value', { money: true }),
    comparedColumn('roas', 'ROAS'),
    comparedColumn('ctr', 'CTR', { suffix: '%' }),
    comparedColumn('cpm', 'CPM', { money: true, lowerIsBetter: true }),
  );
  if (level !== 'ad') {
    columns.push({
      id: 'dailyBudget',
      accessorFn: (row) => row.dailyBudget ?? -1,
      header: 'Daily budget',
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
    });
  }
  return columns;
}

function comparedColumn(
  id: 'purchases' | 'costPerPurchase' | 'spend' | 'purchaseValue' | 'roas' | 'ctr' | 'cpm',
  label: string,
  options?: { money?: boolean; suffix?: string; lowerIsBetter?: boolean },
): CrmColumnDef<MetaAdsRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    size: id === 'costPerPurchase' || id === 'purchaseValue' ? 150 : 120,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.money ? (
        <MetaUsdAmount
          lowerIsBetter={options.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare?.[id] ?? 0}
          change={row.original.change?.[id] ?? null}
        />
      ) : (
        <MetaAdsMetricCell
          suffix={options?.suffix}
          lowerIsBetter={options?.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare?.[id] ?? 0}
          change={row.original.change?.[id] ?? null}
        />
      ),
  };
}
