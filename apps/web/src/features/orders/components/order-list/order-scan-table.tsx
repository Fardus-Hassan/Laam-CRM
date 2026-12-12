'use client';

import * as React from 'react';
import type { BulkActionId, OrderListRow } from '@laam/types';
import { ScanLine, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ordersApi } from '@/features/orders/api/orders-api';
import { ORDER_CARD_CLASS, ORDER_SECTION_BODY_CLASS } from '@/features/orders/components/create-order/section-layout';
import { OrderDataTable } from '@/features/orders/components/order-list/order-data-table';
import { OrderSelectionBar } from '@/features/orders/components/order-list/order-selection-bar';
import { StatusTransitionShortcuts } from '@/features/orders/components/shared/status-transition-shortcuts';
import { admitScan } from '@/features/orders/lib/scan-move-decision';
import { useOrderStatusConfig } from '@/features/orders/hooks/use-order-status-config';
import { useStatusTransitionShortcuts } from '@/features/orders/hooks/use-status-transition-shortcuts';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

type OrderScanTableProps = {
  sourceStatus: string;
  actionIds: BulkActionId[];
  hiddenActionIds?: ReadonlySet<BulkActionId>;
  onClose: () => void;
  onChanged: () => void;
};

export function OrderScanTable({
  sourceStatus,
  actionIds,
  hiddenActionIds,
  onClose,
  onChanged,
}: OrderScanTableProps) {
  const { statuses } = useOrderStatusConfig();
  const [rows, setRows] = React.useState<OrderListRow[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [notice, setNotice] = React.useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [openStatusShortcut, setOpenStatusShortcut] = React.useState<
    string | null
  >(null);
  const clearOpenStatusShortcut = React.useCallback(() => {
    setOpenStatusShortcut(null);
  }, []);
  const canShowStatusShortcuts = actionIds.includes('status_change');
  const frequentShortcuts = useStatusTransitionShortcuts(
    canShowStatusShortcuts ? sourceStatus : '',
  );
  const inputRef = React.useRef<HTMLInputElement>(null);
  const rowsRef = React.useRef(rows);
  const queueRef = React.useRef<string[]>([]);
  const runningRef = React.useRef(false);
  rowsRef.current = rows;

  const labelFor = React.useCallback(
    (slug: string) => statuses.find((status) => status.slug === slug)?.label ?? slug,
    [statuses],
  );
  const sourceLabel = labelFor(sourceStatus);

  React.useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, []);

  async function takeScan(raw: string) {
    const code = raw.trim().replace(/^#/, '');
    if (!code) return;
    queueRef.current.push(code);
    if (runningRef.current) return;
    runningRef.current = true;
    setBusy(true);
    try {
      while (queueRef.current.length) {
        const next = queueRef.current.shift();
        if (next) await addCode(next);
      }
    } finally {
      runningRef.current = false;
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function addCode(code: string) {
    try {
      const found = await ordersApi.scanLookup(code);
      const verdict = admitScan({
        code,
        orders: found.orders,
        sourceStatus,
        sourceLabel,
        alreadyIds: new Set(rowsRef.current.map((row) => row.id)),
        labelFor,
      });
      if (verdict.kind === 'stop') {
        setNotice({ tone: 'bad', text: `${verdict.title} — ${verdict.detail}` });
        return;
      }
      const listed = await ordersApi.listOrderRows({
        search: verdict.order.orderNumber,
        status: sourceStatus,
        page: 1,
        pageSize: 10,
      });
      const row = listed.items.find((item) => item.id === verdict.order.id);
      if (!row) {
        setNotice({
          tone: 'bad',
          text: `${verdict.order.orderNumber} — Could not load this order into the table.`,
        });
        return;
      }
      setRows((current) => {
        const next = [row, ...current.filter((item) => item.id !== row.id)];
        rowsRef.current = next;
        return next;
      });
      setNotice({ tone: 'ok', text: `${row.orderNumber} added.` });
    } catch (error) {
      setNotice({
        tone: 'bad',
        text: error instanceof Error ? error.message : 'Could not look up this barcode.',
      });
    }
  }

  const selectedRows = rows.filter((row) => selectedIds.has(row.id));

  return (
    <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-visible')}>
      <div className="flex flex-col gap-2 border-b border-border px-3 py-2.5 sm:flex-row sm:items-center">
        <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
          <ScanLine className="size-4 text-muted-foreground" />
          Scan
        </label>
        <input
          ref={inputRef}
          className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
          placeholder="Scan the order barcode"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-busy={busy}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            const value = event.currentTarget.value;
            event.currentTarget.value = '';
            void takeScan(value);
          }}
        />
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" onClick={onClose} aria-label="Close scan table">
          <X className="size-4" />
        </Button>
      </div>
      {notice ? (
        <p
          className={cn(
            'px-3 py-2 text-sm',
            notice.tone === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-destructive',
          )}
        >
          {notice.text}
        </p>
      ) : (
        <p className="px-3 py-2 text-xs text-muted-foreground">
          Only orders in {sourceLabel} are added. Select them, then use bulk actions.
        </p>
      )}
      <OrderSelectionBar
        selectedCount={selectedIds.size}
        selectedOrderIds={[...selectedIds]}
        selectedRows={selectedRows}
        actionIds={actionIds}
        hiddenActionIds={hiddenActionIds}
        openStatusShortcut={openStatusShortcut}
        onOpenStatusShortcutConsumed={clearOpenStatusShortcut}
        onClearSelection={() => setSelectedIds(new Set())}
        onSuccess={() => {
          const done = new Set(selectedIds);
          setRows((current) => current.filter((row) => !done.has(row.id)));
          setSelectedIds(new Set());
          onChanged();
        }}
      />
      <CardContent className={cn('p-0', ORDER_SECTION_BODY_CLASS)}>
        <OrderDataTable
          title="Scanned"
          rows={rows}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          emptyMessage="Scan a sticker. The order will appear here."
          showPagination={false}
          total={rows.length}
          metaTrailingSlot={
            canShowStatusShortcuts &&
            sourceStatus &&
            !frequentShortcuts.loading &&
            frequentShortcuts.items.length > 0 ? (
              <StatusTransitionShortcuts
                fromStatus={sourceStatus}
                items={frequentShortcuts.items}
                className="border-0 bg-transparent px-0 py-0"
                onPick={(status) => {
                  if (selectedIds.size === 0) {
                    toast.error('Select at least one order');
                    return;
                  }
                  setOpenStatusShortcut(status);
                }}
              />
            ) : null
          }
        />
      </CardContent>
    </Card>
  );
}
