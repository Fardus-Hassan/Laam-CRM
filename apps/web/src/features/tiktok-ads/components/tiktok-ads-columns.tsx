import type { TikTokAdsDashboardRow, TikTokAdsLevel, TikTokAdsRealSalesRow, TikTokAdsRow, TikTokAccountCurrency } from '@laam/types';

import type { CrmColumnDef } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { MetaAdsMetricCell } from '@/features/meta-ads/components/meta-ads-metric-cell';
import { MetaRealSalesRoas, MetaUsdAmount, MetaUsdText } from '@/features/meta-ads/components/meta-fx';
import { formatCurrency } from '@/lib/format';
import { tiktokObjectiveLabel } from '@/features/tiktok-ads/lib/tiktok-ads-labels';

function moneyCell(currency: TikTokAccountCurrency, value: number, compare: number, change: number | null, lowerIsBetter?: boolean) {
  if (currency === 'BDT') {
    return (
      <MetaAdsMetricCell
        money
        currency="bdt"
        lowerIsBetter={lowerIsBetter}
        value={value}
        compare={compare}
        change={change}
      />
    );
  }
  return <MetaUsdAmount lowerIsBetter={lowerIsBetter} value={value} compare={compare} change={change} />;
}

function budgetText(currency: TikTokAccountCurrency, value: number) {
  if (currency === 'BDT') return formatCurrency(value);
  return <MetaUsdText value={value} />;
}

export function buildTikTokDashboardColumns(currency: TikTokAccountCurrency): CrmColumnDef<TikTokAdsDashboardRow>[] {
  return [
    {
      id: 'accountName',
      accessorFn: (row) => row.accountName || row.advertiserId,
      header: 'Advertiser',
      enableSorting: true,
      size: 180,
      meta: { label: 'Advertiser', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="text-sm">{row.original.accountName || row.original.advertiserId}</div>
          <div className="text-[11px] text-muted-foreground">{row.original.advertiserId}</div>
        </div>
      ),
    },
    {
      id: 'campaignName',
      accessorKey: 'campaignName',
      header: 'Campaign',
      enableSorting: true,
      size: 220,
      meta: { label: 'Campaign', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.campaignName}</div>
          <div className="text-[11px] text-muted-foreground">
            {row.original.objective ? tiktokObjectiveLabel(row.original.objective) : row.original.campaignId}
          </div>
        </div>
      ),
    },
    metric('purchases', 'Purchase', currency),
    metric('costPerPurchase', 'Cost / purchase', currency, { money: true, lowerIsBetter: true }),
    metric('spend', 'Spend', currency, { money: true }),
    metric('purchaseValue', 'Purchase value', currency, { money: true }),
    metric('roas', 'ROAS', currency),
    metric('ctr', 'CTR', currency, { suffix: '%' }),
    metric('cpm', 'CPM', currency, { money: true, lowerIsBetter: true }),
    statusColumn(),
    budgetColumn(currency),
  ];
}

export function buildTikTokListColumns(
  level: TikTokAdsLevel,
  currency: TikTokAccountCurrency,
): CrmColumnDef<TikTokAdsRow>[] {
  const columns: CrmColumnDef<TikTokAdsRow>[] = [
    {
      id: 'objectName',
      accessorKey: 'objectName',
      header: 'Name',
      size: 240,
      meta: { label: 'Name', priority: 'primary' },
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.objectName}</div>
          <div className="text-[11px] text-muted-foreground">{row.original.objectId}</div>
        </div>
      ),
    },
    statusColumn(),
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
      id: 'adgroupName',
      accessorKey: 'adgroupName',
      header: 'Ad group',
      size: 180,
      meta: { label: 'Ad group' },
      cell: ({ row }) => row.original.adgroupName || '—',
    });
  }
  columns.push(
    listMetric('purchases', 'Purchase', currency),
    listMetric('costPerPurchase', 'Cost / purchase', currency, { money: true, lowerIsBetter: true }),
    listMetric('spend', 'Spend', currency, { money: true }),
    listMetric('purchaseValue', 'Purchase value', currency, { money: true }),
    listMetric('roas', 'ROAS', currency),
    listMetric('ctr', 'CTR', currency, { suffix: '%' }),
    listMetric('cpm', 'CPM', currency, { money: true, lowerIsBetter: true }),
  );
  if (level !== 'ad') columns.push(listBudget(currency));
  return columns;
}

export function buildTikTokRealSalesColumns(currency: TikTokAccountCurrency): CrmColumnDef<TikTokAdsRealSalesRow>[] {
  return [
    {
      id: 'campaignName',
      accessorKey: 'campaignName',
      header: 'Campaign',
      size: 220,
      meta: { label: 'Campaign', priority: 'primary' },
      cell: ({ row }) => <div className="font-medium">{row.original.campaignName}</div>,
    },
    salesMetric('orders', 'CRM orders', currency),
    salesMetric('tiktokOrders', 'TikTok orders', currency),
    salesMetric('courierSubmitted', 'Courier submitted', currency),
    salesMetric('courierSubmittedAmount', 'Submitted amount', currency, { money: true, bdt: true }),
    salesMetric('spend', 'Spend', currency, { money: true }),
    salesMetric('costPerPurchase', 'Real CPR', currency, { money: true, lowerIsBetter: true }),
    {
      id: 'roas',
      accessorFn: (row) => row.roas,
      header: 'ROAS',
      size: 110,
      meta: { label: 'ROAS', cellClassName: 'text-right', headerClassName: 'text-right' },
      cell: ({ row }) =>
        currency === 'BDT' ? (
          <MetaAdsMetricCell value={row.original.roas} compare={row.original.compare.roas} change={row.original.change.roas} />
        ) : (
          <MetaRealSalesRoas
            roas={row.original.roas}
            compareRoas={row.original.compare.roas}
            change={row.original.change.roas}
          />
        ),
    },
  ];
}

function metric(
  id: 'purchases' | 'costPerPurchase' | 'spend' | 'purchaseValue' | 'roas' | 'ctr' | 'cpm',
  label: string,
  currency: TikTokAccountCurrency,
  options?: { money?: boolean; suffix?: string; lowerIsBetter?: boolean },
): CrmColumnDef<TikTokAdsDashboardRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    enableSorting: true,
    size: 130,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.money ? (
        moneyCell(currency, row.original[id], row.original.compare[id], row.original.change[id], options.lowerIsBetter)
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

function listMetric(
  id: 'purchases' | 'costPerPurchase' | 'spend' | 'purchaseValue' | 'roas' | 'ctr' | 'cpm',
  label: string,
  currency: TikTokAccountCurrency,
  options?: { money?: boolean; suffix?: string; lowerIsBetter?: boolean },
): CrmColumnDef<TikTokAdsRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    size: 130,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.money ? (
        moneyCell(currency, row.original[id], row.original.compare[id], row.original.change[id], options.lowerIsBetter)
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

function salesMetric(
  id: 'orders' | 'tiktokOrders' | 'courierSubmitted' | 'courierSubmittedAmount' | 'spend' | 'costPerPurchase',
  label: string,
  currency: TikTokAccountCurrency,
  options?: { money?: boolean; lowerIsBetter?: boolean; bdt?: boolean },
): CrmColumnDef<TikTokAdsRealSalesRow> {
  return {
    id,
    accessorFn: (row) => row[id],
    header: label,
    enableSorting: true,
    size: 140,
    meta: { label, cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) =>
      options?.bdt || (options?.money && currency === 'BDT') ? (
        <MetaAdsMetricCell
          money
          currency="bdt"
          lowerIsBetter={options?.lowerIsBetter}
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ) : options?.money ? (
        moneyCell(currency, row.original[id], row.original.compare[id], row.original.change[id], options.lowerIsBetter)
      ) : (
        <MetaAdsMetricCell
          value={row.original[id]}
          compare={row.original.compare[id]}
          change={row.original.change[id]}
        />
      ),
  };
}

function statusColumn<T extends { status: string | null }>(): CrmColumnDef<T> {
  return {
    id: 'status',
    accessorFn: (row) => row.status ?? '',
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
  };
}

function budgetColumn(currency: TikTokAccountCurrency): CrmColumnDef<TikTokAdsDashboardRow> {
  return {
    id: 'dailyBudget',
    accessorFn: (row) => row.dailyBudget ?? -1,
    header: 'Daily budget',
    enableSorting: true,
    size: 140,
    meta: { label: 'Daily budget', cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.dailyBudget == null ? '—' : <>{budgetText(currency, row.original.dailyBudget)}/day</>}
      </div>
    ),
  };
}

function listBudget(currency: TikTokAccountCurrency): CrmColumnDef<TikTokAdsRow> {
  return {
    id: 'dailyBudget',
    accessorFn: (row) => row.dailyBudget ?? -1,
    header: 'Daily budget',
    size: 140,
    meta: { label: 'Daily budget', cellClassName: 'text-right', headerClassName: 'text-right' },
    cell: ({ row }) => (
      <div className="text-right tabular-nums">
        {row.original.dailyBudget == null ? '—' : <>{budgetText(currency, row.original.dailyBudget)}/day</>}
      </div>
    ),
  };
}
