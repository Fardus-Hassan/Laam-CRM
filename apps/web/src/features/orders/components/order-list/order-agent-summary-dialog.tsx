'use client';

import * as React from 'react';
import type {
  OrderAgentSummary,
  OrderAgentSummaryGroupBy,
  OrderAgentSummaryRow,
  OrderListFilters,
} from '@laam/types';
import { UNASSIGNED_EMPLOYEE_FILTER } from '@laam/types';
import { Download, RefreshCw } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ordersApi } from '@/features/orders/api/orders-api';
import {
  detectDateRangePreset,
  presetToOrderQuery,
  rangeFromISO,
  resolvePresetToRange,
  type DateRangePresetId,
} from '@/lib/date-range';
import { downloadExcel } from '@/lib/export-csv';
import { formatCurrency, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type DateFilter = Pick<
  OrderListFilters,
  'dateRange' | 'dateFrom' | 'dateTo' | 'createdTimeFrom' | 'createdTimeTo'
>;

function dateFilterToRange(filter: DateFilter): DateRange | undefined {
  return (
    rangeFromISO(filter.dateFrom, filter.dateTo) ??
    (filter.dateRange &&
    filter.dateRange !== 'all_time' &&
    filter.dateRange !== 'custom'
      ? resolvePresetToRange(filter.dateRange as DateRangePresetId)
      : undefined)
  );
}

export type AgentSummaryDrill = { employee: string; status?: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The order list's current query (filters only — paging is ignored). */
  query: OrderListFilters;
  /** False on fixed-status queues: status cells then only narrow by agent. */
  canDrillStatus: boolean;
  onDrill: (drill: AgentSummaryDrill) => void;
};

function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—';
}

function deliveryRate(row: OrderAgentSummaryRow): string {
  return percent(row.delivered, row.delivered + row.returned);
}

export function OrderAgentSummaryDialog({
  open,
  onOpenChange,
  query,
  canDrillStatus,
  onDrill,
}: Props) {
  const [groupBy, setGroupBy] =
    React.useState<OrderAgentSummaryGroupBy>('sales');
  /** null = follow the order list's dates. */
  const [dateOverride, setDateOverride] = React.useState<DateFilter | null>(
    null,
  );
  const [includeShipping, setIncludeShipping] = React.useState(true);
  const [data, setData] = React.useState<OrderAgentSummary | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    if (open) setDateOverride(null);
  }, [open]);

  const effectiveQuery = React.useMemo<OrderListFilters>(
    () => (dateOverride ? { ...query, ...dateOverride } : query),
    [query, dateOverride],
  );
  const dateFilter: DateFilter = dateOverride ?? query;
  const queryKey = JSON.stringify(effectiveQuery);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    ordersApi
      .getAgentSummary(JSON.parse(queryKey) as OrderListFilters, groupBy)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((cause) => {
        if (!cancelled)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not load the summary',
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, queryKey, groupBy, reloadKey]);

  const value = (amount: number, deliveryCharge: number) =>
    includeShipping ? amount : amount - deliveryCharge;
  const drillable = groupBy === 'sales';
  const statuses = data?.statuses ?? [];

  function drill(row: OrderAgentSummaryRow, status?: string) {
    if (!drillable) return;
    onDrill({
      employee: row.agentName ?? UNASSIGNED_EMPLOYEE_FILTER,
      status: canDrillStatus ? status : undefined,
    });
    onOpenChange(false);
  }

  function handleExport() {
    if (!data) return;
    const headers = [
      groupBy === 'sales' ? 'Agent' : 'Logistic',
      'Orders',
      'Value',
      ...statuses.flatMap((s) => [`${s.label} (orders)`, `${s.label} (value)`]),
      'Upsell',
      'Cross sell',
      'Added value',
      'Delivery %',
      'Cancel %',
    ];
    const toCells = (row: OrderAgentSummaryRow, label: string) => [
      label,
      row.orders,
      value(row.amount, row.deliveryCharge),
      ...statuses.flatMap((s) => {
        const cell = row.byStatus[s.slug];
        return [
          cell?.count ?? 0,
          cell ? value(cell.amount, cell.deliveryCharge) : 0,
        ];
      }),
      row.upsellCount,
      row.crossSellCount,
      row.addedValue,
      deliveryRate(row),
      percent(row.cancelled, row.orders),
    ];
    downloadExcel(`agent-summary-${groupBy}`, headers, [
      ...data.rows.map((row) => toCells(row, row.agentName ?? 'Unassigned')),
      toCells(data.totals, 'Total'),
    ]);
  }

  const renderRow = (row: OrderAgentSummaryRow, isTotal = false) => {
    const clickable = drillable && !isTotal;
    return (
      <tr
        key={isTotal ? '__total__' : (row.agentName ?? '__unassigned__')}
        className={cn('border-t', isTotal && 'bg-muted/40 font-semibold')}
      >
        <td className="sticky left-0 z-10 bg-background px-3 py-2 text-left">
          {clickable ? (
            <button
              type="button"
              className="text-left font-medium text-primary hover:underline"
              onClick={() => drill(row)}
            >
              {row.agentName ?? 'Unassigned'}
            </button>
          ) : (
            <span
              className={cn(
                !row.agentName && !isTotal && 'text-muted-foreground',
              )}
            >
              {isTotal ? 'Total' : (row.agentName ?? 'Unassigned')}
            </span>
          )}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {formatNumber(row.orders)}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {formatCurrency(value(row.amount, row.deliveryCharge))}
        </td>
        {statuses.map((s) => {
          const cell = row.byStatus[s.slug];
          if (!cell) {
            return (
              <td
                key={s.slug}
                className="px-3 py-2 text-right text-muted-foreground/50"
              >
                —
              </td>
            );
          }
          const content = (
            <>
              <span className="block tabular-nums">
                {formatNumber(cell.count)}
              </span>
              <span className="block text-[10px] font-normal text-muted-foreground tabular-nums">
                {formatCurrency(value(cell.amount, cell.deliveryCharge))}
              </span>
            </>
          );
          return (
            <td key={s.slug} className="px-3 py-1.5 text-right">
              {clickable ? (
                <button
                  type="button"
                  className="w-full rounded px-1 text-right hover:bg-primary/10"
                  onClick={() => drill(row, s.slug)}
                  title={`Show ${row.agentName ?? 'unassigned'} · ${s.label} orders`}
                >
                  {content}
                </button>
              ) : (
                content
              )}
            </td>
          );
        })}
        <td className="px-3 py-2 text-right tabular-nums">
          {formatNumber(row.upsellCount)}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {formatNumber(row.crossSellCount)}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {formatCurrency(row.addedValue)}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {deliveryRate(row)}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {percent(row.cancelled, row.orders)}
        </td>
      </tr>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[min(96vw,90rem)] flex-col gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Agent summary</DialogTitle>
          <DialogDescription>
            The orders matching your current filters, split by{' '}
            {groupBy === 'sales' ? 'sales agent' : 'logistic assignee'}.
            {drillable
              ? ' Click a name or number to open those orders in the list.'
              : ''}
            {data?.scope === 'self' ? ' You can only see your own orders.' : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5">
            {(
              [
                ['sales', 'Sales agent'],
                ['logistic', 'Logistic'],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={groupBy === id ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setGroupBy(id)}
              >
                {label}
              </Button>
            ))}
          </div>
          <DateRangePicker
            align="start"
            placeholder="All Time"
            value={dateFilterToRange(dateFilter)}
            preset={(dateFilter.dateRange as DateRangePresetId) ?? 'all_time'}
            timeFrom={dateFilter.createdTimeFrom}
            timeTo={dateFilter.createdTimeTo}
            onChange={(range, apply) => {
              const preset = apply?.preset ?? detectDateRangePreset(range);
              const q = presetToOrderQuery(preset, range);
              setDateOverride({
                dateRange: q.dateRange as OrderListFilters['dateRange'],
                dateFrom: q.dateFrom,
                dateTo: q.dateTo,
                createdTimeFrom: preset === 'hourly' ? apply?.timeFrom : undefined,
                createdTimeTo: preset === 'hourly' ? apply?.timeTo : undefined,
              });
            }}
          />
          {dateOverride ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setDateOverride(null)}
            >
              Use list dates
            </Button>
          ) : null}
          <label className="flex items-center gap-1.5 text-xs">
            <Checkbox
              checked={includeShipping}
              onCheckedChange={(checked) =>
                setIncludeShipping(checked === true)
              }
            />
            Include shipping charge
          </label>
          <div className="ml-auto flex items-center gap-2">
            {error ? (
              <span className="text-xs text-destructive">{error}</span>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => setReloadKey((k) => k + 1)}
            >
              <RefreshCw
                className={cn('size-3.5', loading && 'animate-spin')}
              />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!data?.rows.length}
              onClick={handleExport}
            >
              <Download className="size-3.5" />
              Excel
            </Button>
          </div>
        </div>

        {data ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(
              [
                ['Orders', formatNumber(data.totals.orders)],
                [
                  'Total value',
                  formatCurrency(
                    value(data.totals.amount, data.totals.deliveryCharge),
                  ),
                ],
                [
                  'Upsell / Cross sell',
                  `${data.totals.upsellCount} / ${data.totals.crossSellCount}`,
                ],
                ['Added by upsell', formatCurrency(data.totals.addedValue)],
                ['Delivery success', deliveryRate(data.totals)],
              ] as const
            ).map(([label, text]) => (
              <div key={label} className="rounded-lg border px-3 py-2">
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className="text-lg font-semibold tabular-nums">{text}</p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="min-h-64 flex-1 shrink-0 overflow-auto rounded-lg border">
          {!data && loading ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              Loading…
            </p>
          ) : data && data.rows.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No orders match these filters.
            </p>
          ) : data ? (
            <table
              className={cn(
                'w-full whitespace-nowrap text-xs',
                loading && 'opacity-60',
              )}
            >
              <thead className="sticky top-0 z-20 bg-muted text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-30 bg-muted px-3 py-2 text-left font-medium">
                    {groupBy === 'sales' ? 'Agent' : 'Logistic'}
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Orders</th>
                  <th className="px-3 py-2 text-right font-medium">Value</th>
                  {statuses.map((s) => (
                    <th
                      key={s.slug}
                      className="whitespace-nowrap px-3 py-2 text-right font-medium"
                    >
                      {s.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right font-medium">Upsell</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-medium">
                    Cross sell
                  </th>
                  <th
                    className="whitespace-nowrap px-3 py-2 text-right font-medium"
                    title="Value added over the original website cart"
                  >
                    Added value
                  </th>
                  <th
                    className="whitespace-nowrap px-3 py-2 text-right font-medium"
                    title="Delivered ÷ (delivered + returned)"
                  >
                    Delivery %
                  </th>
                  <th
                    className="whitespace-nowrap px-3 py-2 text-right font-medium"
                    title="Cancelled ÷ orders"
                  >
                    Cancel %
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => renderRow(row))}
                {renderRow(data.totals, true)}
              </tbody>
            </table>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
