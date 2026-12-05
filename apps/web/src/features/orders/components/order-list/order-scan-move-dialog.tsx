'use client';

import * as React from 'react';
import { ScanLine } from 'lucide-react';

import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ordersApi, type ScanLookupOrder } from '@/features/orders/api/orders-api';
import { judgeScan } from '@/features/orders/lib/scan-move-decision';
import { OrderDatePicker } from '@/features/orders/components/create-order/order-date-picker';
import {
  FulfillmentWarehouseSelect,
  STOCK_CUT_STATUS_SET,
} from '@/features/orders/components/shared/fulfillment-warehouse-select';
import { invalidateOrderQueryCaches } from '@/features/orders/data/order-query-cache';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';
import { useOrderStatusConfig } from '@/features/orders/hooks/use-order-status-config';
import { cn } from '@/lib/utils';

type ScanLog = {
  key: string;
  tone: 'ok' | 'bad';
  title: string;
  detail: string;
};

type OrderScanMoveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceStatus: string;
  onMoved?: () => void;
};

function toYmd(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function playTone(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 196;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.08 : 0.16));
    osc.onended = () => void ctx.close();
  } catch {
    // Speakers are optional. The colored row is the result.
  }
}

export function OrderScanMoveDialog({
  open,
  onOpenChange,
  sourceStatus,
  onMoved,
}: OrderScanMoveDialogProps) {
  const { statuses } = useOrderStatusConfig();
  const [target, setTarget] = React.useState('');
  const [warehouseId, setWarehouseId] = React.useState('');
  const [holdDate, setHoldDate] = React.useState<Date>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  });
  const [logs, setLogs] = React.useState<ScanLog[]>([]);
  const [moved, setMoved] = React.useState(0);
  const [blocked, setBlocked] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const queueRef = React.useRef<string[]>([]);
  const runningRef = React.useRef(false);
  const targetRef = React.useRef(target);
  const warehouseRef = React.useRef(warehouseId);
  const holdDateRef = React.useRef(holdDate);
  targetRef.current = target;
  warehouseRef.current = warehouseId;
  holdDateRef.current = holdDate;

  const labelFor = React.useCallback(
    (slug: string) => statuses.find((status) => status.slug === slug)?.label ?? slug,
    [statuses],
  );
  const sourceLabel = labelFor(sourceStatus);
  const needsWarehouse = STOCK_CUT_STATUS_SET.has(target);
  const needsHoldDate = target === 'hold';
  const targetOptions = statuses
    .filter((status) => status.slug !== sourceStatus)
    .map((status) => ({ value: status.slug, label: status.label }));

  React.useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [open]);

  function pushLog(entry: Omit<ScanLog, 'key'>) {
    setLogs((current) => [
      { ...entry, key: `${Date.now()}-${current.length}` },
      ...current,
    ].slice(0, 12));
    if (entry.tone === 'ok') setMoved((count) => count + 1);
    else setBlocked((count) => count + 1);
    playTone(entry.tone === 'ok');
  }

  async function processCode(raw: string) {
    const code = raw.trim().replace(/^#/, '');
    if (!code) return;

    const nextStatus = targetRef.current.trim();
    let found: ScanLookupOrder[] = [];
    if (nextStatus) {
      try {
        const result = await ordersApi.scanLookup(code);
        found = result.orders;
      } catch (error) {
        pushLog({
          tone: 'bad',
          title: code,
          detail: error instanceof Error ? error.message : 'Could not look up this barcode.',
        });
        return;
      }
    }

    const verdict = judgeScan({
      code,
      orders: found,
      sourceStatus,
      sourceLabel,
      targetStatus: nextStatus,
      targetLabel: labelFor(nextStatus),
      labelFor,
      needsWarehouse: STOCK_CUT_STATUS_SET.has(nextStatus),
      warehouseId: warehouseRef.current,
      needsHoldDate: nextStatus === 'hold',
      hasHoldDate: Boolean(holdDateRef.current),
    });
    if (verdict.kind === 'stop') {
      pushLog({ tone: 'bad', title: verdict.title, detail: verdict.detail });
      return;
    }

    const order = verdict.order;
    try {
      const result = await ordersApi.bulkAction({
        action: 'status_change',
        orderIds: [order.id],
        status: nextStatus,
        ...(STOCK_CUT_STATUS_SET.has(nextStatus)
          ? { fulfillmentWarehouseId: warehouseRef.current.trim() }
          : {}),
        ...(nextStatus === 'hold' ? { followUpDate: toYmd(holdDateRef.current) } : {}),
      });
      if (result.failedCount > 0 || result.successCount < 1) {
        pushLog({
          tone: 'bad',
          title: order.orderNumber,
          detail: result.message || 'Status could not be changed.',
        });
        return;
      }
      invalidateOrderQueryCaches();
      requestOrderNavCountsRefresh();
      onMoved?.();
      pushLog({
        tone: 'ok',
        title: order.orderNumber,
        detail: `${order.customerName} moved to ${labelFor(nextStatus)}.`,
      });
    } catch (error) {
      pushLog({
        tone: 'bad',
        title: order.orderNumber,
        detail: error instanceof Error ? error.message : 'Status could not be changed.',
      });
    }
  }

  async function drain() {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      while (queueRef.current.length) {
        const next = queueRef.current.shift();
        if (next) await processCode(next);
      }
    } finally {
      runningRef.current = false;
      inputRef.current?.focus();
    }
  }

  function takeScan(raw: string) {
    const code = raw.trim();
    if (!code) return;
    if (inputRef.current) inputRef.current.value = '';
    queueRef.current.push(code);
    void drain();
  }

  const latest = logs[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Scan parcels</DialogTitle>
          <DialogDescription>
            Orders leave {sourceLabel}. Choose where they go, then scan the sticker.
          </DialogDescription>
        </DialogHeader>

        <FormField label="Move to" required>
          <FormSearchSelect
            value={target}
            onChange={setTarget}
            options={targetOptions}
            placeholder="Choose a status"
            searchPlaceholder="Search statuses"
            portal
          />
        </FormField>

        {needsWarehouse ? (
          <FulfillmentWarehouseSelect
            value={warehouseId}
            onChange={setWarehouseId}
          />
        ) : null}
        {needsHoldDate ? (
          <OrderDatePicker
            label="Hold follow-up date"
            value={holdDate}
            onChange={setHoldDate}
          />
        ) : null}

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <ScanLine className="size-4 text-muted-foreground" />
            Barcode
          </label>
          <input
            ref={inputRef}
            className="h-12 w-full rounded-lg border border-border bg-background px-3 text-base font-semibold tracking-tight outline-none placeholder:text-sm placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
            placeholder="Scan or type the order number"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              takeScan(event.currentTarget.value);
            }}
          />
          {latest ? (
            <p
              className={cn(
                'rounded-lg px-3 py-2 text-sm',
                latest.tone === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-destructive/10 text-destructive',
              )}
            >
              <span className="font-semibold">{latest.title}</span>
              <span className="mt-0.5 block text-current/80">{latest.detail}</span>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              The scanner types the order number and presses Enter.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Moved <span className="font-semibold tabular-nums text-foreground">{moved}</span>
            <span className="px-1.5">·</span>
            Stopped <span className="font-semibold tabular-nums text-foreground">{blocked}</span>
          </span>
          {logs.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => {
                setLogs([]);
                setMoved(0);
                setBlocked(0);
                inputRef.current?.focus();
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>

        {logs.length > 1 ? (
          <ul className="custom-scrollbar max-h-40 space-y-1.5 overflow-y-auto">
            {logs.slice(1).map((entry) => (
              <li
                key={entry.key}
                className="flex items-start gap-2 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs"
              >
                <span
                  className={cn(
                    'mt-1 size-1.5 shrink-0 rounded-full',
                    entry.tone === 'ok' ? 'bg-emerald-500' : 'bg-destructive',
                  )}
                />
                <span className="min-w-0">
                  <span className="font-medium">{entry.title}</span>
                  <span className="text-muted-foreground"> — {entry.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
