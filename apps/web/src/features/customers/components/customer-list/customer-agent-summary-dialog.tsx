'use client';

import * as React from 'react';
import type {
  CustomerAgentSummary,
  CustomerAgentSummaryRow,
  CustomerListQuery,
} from '@laam/types';
import { UNASSIGNED_CUSTOMER_EMPLOYEE_FILTER } from '@laam/types';
import { Download, RefreshCw } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { customersApi } from '@/features/customers/api/customers-api';
import {
  detectDateRangePreset,
  rangeFromISO,
  toISODateRange,
  type DateRangePresetId,
} from '@/lib/date-range';
import { downloadExcel } from '@/lib/export-csv';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

export type CustomerAgentSummaryDateBasis = 'order' | 'created';

export type CustomerAgentSummaryDrill = {
  employee: string;
  status?: string;
  tag?: string;
  dateBasis: CustomerAgentSummaryDateBasis;
  dateFrom?: string;
  dateTo?: string;
};

type DateOverride = {
  basis: CustomerAgentSummaryDateBasis;
  from?: string;
  to?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: CustomerListQuery;
  onDrill: (drill: CustomerAgentSummaryDrill) => void;
};

function listDateBasis(query: CustomerListQuery): CustomerAgentSummaryDateBasis {
  if (query.orderDateFrom || query.orderDateTo) return 'order';
  if (query.createdFrom || query.createdTo) return 'created';
  return 'order';
}

function listDateRange(
  query: CustomerListQuery,
  basis: CustomerAgentSummaryDateBasis,
): { from?: string; to?: string } {
  if (basis === 'created') {
    return { from: query.createdFrom, to: query.createdTo };
  }
  return { from: query.orderDateFrom, to: query.orderDateTo };
}

function applyDateOverride(
  query: CustomerListQuery,
  override: DateOverride | null,
): CustomerListQuery {
  if (!override) return query;
  if (override.basis === 'created') {
    return {
      ...query,
      createdFrom: override.from,
      createdTo: override.to,
    };
  }
  return {
    ...query,
    orderDateFrom: override.from,
    orderDateTo: override.to,
  };
}

export function CustomerAgentSummaryDialog({
  open,
  onOpenChange,
  query,
  onDrill,
}: Props) {
  const [dateBasis, setDateBasis] =
    React.useState<CustomerAgentSummaryDateBasis>('order');
  const [dateOverride, setDateOverride] = React.useState<DateOverride | null>(
    null,
  );
  const [data, setData] = React.useState<CustomerAgentSummary | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
    setDateBasis(listDateBasis(query));
    setDateOverride(null);
    // Reset only when the dialog opens, not on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const effectiveQuery = React.useMemo(
    () => applyDateOverride(query, dateOverride),
    [query, dateOverride],
  );
  const activeRange = dateOverride
    ? { from: dateOverride.from, to: dateOverride.to }
    : listDateRange(query, dateBasis);
  const queryKey = JSON.stringify(effectiveQuery);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    customersApi
      .getAgentSummary(JSON.parse(queryKey) as CustomerListQuery)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not load the summary',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, queryKey, reloadKey]);

  const statuses = data?.statuses ?? [];
  const tags = data?.tags ?? [];

  function drill(
    row: CustomerAgentSummaryRow,
    extra?: { status?: string; tag?: string },
  ) {
    onDrill({
      employee: row.agentName ?? UNASSIGNED_CUSTOMER_EMPLOYEE_FILTER,
      status: extra?.status,
      tag: extra?.tag,
      dateBasis,
      dateFrom: activeRange.from,
      dateTo: activeRange.to,
    });
    onOpenChange(false);
  }

  function handleExport() {
    if (!data) return;
    const headers = [
      'Agent',
      'Customers',
      ...statuses.map((s) => s.label),
      ...tags.map((t) => t.label),
    ];
    const toCells = (row: CustomerAgentSummaryRow, label: string) => [
      label,
      row.customers,
      ...statuses.map((s) => row.byStatus[s.slug] ?? 0),
      ...tags.map((t) => row.byTag[t.label] ?? 0),
    ];
    downloadExcel('customer-agent-summary', headers, [
      ...data.rows.map((row) => toCells(row, row.agentName ?? 'Unassigned')),
      toCells(data.totals, 'Total'),
    ]);
  }

  const renderCount = (
    count: number | undefined,
    clickable: boolean,
    onClick: () => void,
    title: string,
  ) => {
    if (!count) {
      return <span className="text-muted-foreground/50">—</span>;
    }
    if (!clickable) {
      return <span className="tabular-nums">{formatNumber(count)}</span>;
    }
    return (
      <button
        type="button"
        className="w-full rounded px-1 text-right hover:bg-primary/10"
        onClick={onClick}
        title={title}
      >
        {formatNumber(count)}
      </button>
    );
  };

  const renderRow = (row: CustomerAgentSummaryRow, isTotal = false) => {
    const clickable = !isTotal;
    const agentLabel = isTotal ? 'Total' : (row.agentName ?? 'Unassigned');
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
              {agentLabel}
            </button>
          ) : (
            <span
              className={cn(!row.agentName && !isTotal && 'text-muted-foreground')}
            >
              {agentLabel}
            </span>
          )}
        </td>
        <td className="px-3 py-2 text-right tabular-nums">
          {clickable ? (
            <button
              type="button"
              className="rounded px-1 hover:bg-primary/10"
              onClick={() => drill(row)}
              title={`Show ${agentLabel} customers`}
            >
              {formatNumber(row.customers)}
            </button>
          ) : (
            formatNumber(row.customers)
          )}
        </td>
        {statuses.map((status) => (
          <td key={status.slug} className="px-3 py-1.5 text-right">
            {renderCount(
              row.byStatus[status.slug],
              clickable,
              () => drill(row, { status: status.slug }),
              `Show ${agentLabel} · ${status.label}`,
            )}
          </td>
        ))}
        {tags.map((tag) => (
          <td key={tag.id} className="px-3 py-1.5 text-right">
            {renderCount(
              row.byTag[tag.label],
              clickable,
              () => drill(row, { tag: tag.label }),
              `Show ${agentLabel} · ${tag.label}`,
            )}
          </td>
        ))}
      </tr>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[min(96vw,90rem)] flex-col gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Agent summary</DialogTitle>
          <DialogDescription>
            Customers matching your current filters, split by assigned agent.
            Click a name or number to open those customers in the list.
            {data?.scope === 'self' ? ' You can only see your own customers.' : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border p-0.5">
            {(
              [
                ['order', 'Order date'],
                ['created', 'Create date'],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={dateBasis === id ? 'secondary' : 'ghost'}
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  setDateBasis(id);
                  const range = listDateRange(query, id);
                  setDateOverride(
                    range.from || range.to
                      ? { basis: id, from: range.from, to: range.to }
                      : { basis: id },
                  );
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          <DateRangePicker
            align="start"
            placeholder="All Time"
            value={rangeFromISO(activeRange.from, activeRange.to)}
            preset={
              (detectDateRangePreset(
                rangeFromISO(activeRange.from, activeRange.to),
              ) as DateRangePresetId) ?? 'all_time'
            }
            onChange={(range: DateRange | undefined) => {
              const iso = toISODateRange(range);
              setDateOverride({
                basis: dateBasis,
                from: iso?.from,
                to: iso?.to,
              });
            }}
          />
          {dateOverride ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setDateOverride(null);
                setDateBasis(listDateBasis(query));
              }}
            >
              Use list dates
            </Button>
          ) : null}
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
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(
              [
                ['Customers', formatNumber(data.totals.customers)],
                ['Agents', formatNumber(data.rows.filter((row) => row.agentName).length)],
                [
                  'Unassigned',
                  formatNumber(
                    data.rows.find((row) => !row.agentName)?.customers ?? 0,
                  ),
                ],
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
              No customers match these filters.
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
                    Agent
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Customers</th>
                  {statuses.map((status) => (
                    <th
                      key={status.slug}
                      className="whitespace-nowrap px-3 py-2 text-right font-medium"
                    >
                      {status.label}
                    </th>
                  ))}
                  {tags.map((tag) => (
                    <th
                      key={tag.id}
                      title={tag.label}
                      className="max-w-[8.5rem] whitespace-normal px-2 py-2 text-right align-bottom font-medium"
                    >
                      <span className="break-words">{tag.label}</span>
                    </th>
                  ))}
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
