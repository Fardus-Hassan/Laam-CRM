import type { MetaAdsLevel, MetaAdsRow } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { MetaUsdText } from '@/features/meta-ads/components/meta-fx';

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
    moneyColumn('purchases', 'Purchase', (row) => row.purchases, false),
    moneyColumn('costPerPurchase', 'Cost / purchase', (row) =>
      row.purchases ? row.spend / row.purchases : null,
    ),
    moneyColumn('spend', 'Spend', (row) => row.spend),
    moneyColumn('purchaseValue', 'Purchase value', (row) => row.purchaseValue),
    {
      id: 'roas',
      accessorFn: (row) => (row.spend ? row.purchaseValue / row.spend : 0),
      header: 'ROAS',
      size: 110,
      meta: { label: 'ROAS', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          {row.original.spend ? (row.original.purchaseValue / row.original.spend).toFixed(2) : '—'}
        </div>
      ),
    },
    {
      id: 'ctr',
      accessorKey: 'ctr',
      header: 'CTR',
      size: 90,
      meta: { label: 'CTR', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => <div className="text-right tabular-nums">{row.original.ctr.toFixed(2)}%</div>,
    },
    moneyColumn('cpm', 'CPM', (row) => row.cpm),
  );
  return columns;
}

function moneyColumn(
  id: string,
  label: string,
  value: (row: MetaAdsRow) => number | null,
  money = true,
): CrmColumnDef<MetaAdsRow> {
  return {
    id,
    accessorFn: (row) => value(row) ?? 0,
    header: label,
    size: label === 'Cost / purchase' || label === 'Purchase value' ? 150 : 120,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) => {
      const amount = value(row.original);
      return (
        <div className="text-right tabular-nums">
          {amount == null ? '—' : money ? <MetaUsdText value={amount} /> : amount.toLocaleString()}
        </div>
      );
    },
  };
}
