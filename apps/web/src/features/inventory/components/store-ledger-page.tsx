'use client';

import * as React from 'react';
import type { StoreLedgerKind, StoreLedgerLine, StoreLedgerResponse } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { CrmSummaryStrip } from '@/features/crm/components/crm-summary-strip';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventoryResponsiveList } from '@/features/inventory/components/inventory-responsive-list';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { ORDER_PAGE_GAP } from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type StoreLedgerPageProps = {
  kind: StoreLedgerKind;
  title: string;
  description: string;
};

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function qtyCell(value: number, tone?: 'in' | 'out') {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        'tabular-nums',
        tone === 'in' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'out' && 'text-rose-700 dark:text-rose-400',
      )}
    >
      {value}
    </span>
  );
}

export function StoreLedgerPage({ kind, title, description }: StoreLedgerPageProps) {
  const [date, setDate] = React.useState(todayIsoDate);
  const [data, setData] = React.useState<StoreLedgerResponse | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .getStoreLedger({ kind, date })
      .then(setData)
      .catch((error) => {
        setData(null);
        toast.error(error instanceof Error ? error.message : 'Could not load store ledger');
      })
      .finally(() => setLoading(false));
  }, [kind, date]);

  React.useEffect(() => {
    load();
  }, [load]);

  const isFg = kind === 'fg';

  const headers = isFg
    ? ['Product', 'Opening', 'Production in', 'Courier out', 'Return in', 'Closing']
    : ['Product', 'Opening', 'Purchase in', 'Issue out', 'Closing'];

  const rows = (data?.items ?? []).map((row: StoreLedgerLine) => ({
    id: row.variantId,
    cells: isFg
      ? [
          <div key="p">
            <div className="font-medium">{row.productName}</div>
            <div className="text-xs text-muted-foreground">
              {row.variantLabel} · {row.variantSku}
            </div>
          </div>,
          <span key="o" className="tabular-nums">
            {row.opening}
          </span>,
          qtyCell(row.productionIn, 'in'),
          qtyCell(row.courierOut, 'out'),
          qtyCell(row.returnIn, 'in'),
          <span key="c" className="tabular-nums font-medium">
            {row.closing}
          </span>,
        ]
      : [
          <div key="p">
            <div className="font-medium">{row.productName}</div>
            <div className="text-xs text-muted-foreground">
              {row.categoryLabel ?? row.categorySlug ?? '—'} · {row.variantLabel}
            </div>
          </div>,
          <span key="o" className="tabular-nums">
            {row.opening}
          </span>,
          qtyCell(row.purchaseIn, 'in'),
          qtyCell(row.issueOut, 'out'),
          <span key="c" className="tabular-nums font-medium">
            {row.closing}
          </span>,
        ],
  }));

  return (
    <PageShell title="Inventory" description={description}>
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-end gap-2">
            <FormField label="Date" className="w-[11rem]">
              <FormInput
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </FormField>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={load}
              disabled={loading}
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        <CrmSummaryStrip
          items={[
            {
              id: 'opening',
              label: 'Opening',
              value: data ? String(data.summary.openingTotal) : '—',
            },
            ...(isFg
              ? [
                  {
                    id: 'production',
                    label: 'Production in',
                    value: data ? String(data.summary.productionInTotal) : '—',
                  },
                  {
                    id: 'courier',
                    label: 'Courier out',
                    value: data ? String(data.summary.courierOutTotal) : '—',
                  },
                  {
                    id: 'return',
                    label: 'Return in',
                    value: data ? String(data.summary.returnInTotal) : '—',
                  },
                ]
              : [
                  {
                    id: 'purchase',
                    label: 'Purchase in',
                    value: data ? String(data.summary.purchaseInTotal) : '—',
                  },
                  {
                    id: 'issue',
                    label: 'Issue to production',
                    value: data ? String(data.summary.issueOutTotal) : '—',
                  },
                ]),
            {
              id: 'closing',
              label: 'Closing',
              value: data ? String(data.summary.closingTotal) : '—',
            },
          ]}
        />

        <InventoryResponsiveList
          loading={loading}
          headers={headers}
          rows={rows}
          emptyTitle={isFg ? 'No finished goods yet' : 'No raw / packaging items yet'}
          emptyDescription={
            isFg
              ? 'Run production to stock FG, then courier out / returns will show here.'
              : 'Approve purchases and issue to production to see movement here.'
          }
        />
      </div>
    </PageShell>
  );
}
