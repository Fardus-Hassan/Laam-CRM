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
    {
      id: 'spend',
      accessorKey: 'spend',
      header: 'Spend',
      size: 120,
      meta: { label: 'Spend', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          <MetaUsdText value={row.original.spend} />
        </div>
      ),
    },
    {
      id: 'clicks',
      accessorKey: 'clicks',
      header: 'Clicks',
      size: 100,
      meta: { label: 'Clicks', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">{row.original.clicks.toLocaleString()}</div>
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
    {
      id: 'cpc',
      accessorKey: 'cpc',
      header: 'CPC',
      size: 110,
      meta: { label: 'CPC', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">
          <MetaUsdText value={row.original.cpc} />
        </div>
      ),
    },
    {
      id: 'purchases',
      accessorKey: 'purchases',
      header: 'Purchases',
      size: 110,
      meta: { label: 'Purchases', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) => (
        <div className="text-right tabular-nums">{row.original.purchases.toLocaleString()}</div>
      ),
    },
  );
  return columns;
}
