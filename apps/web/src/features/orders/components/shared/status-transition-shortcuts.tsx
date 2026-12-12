'use client';

import * as React from 'react';
import type { OrderStatusTransitionShortcut } from '@laam/types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { ordersApi } from '@/features/orders/api/orders-api';
import { cn } from '@/lib/utils';

type StatusTransitionShortcutsProps = {
  fromStatus: string;
  className?: string;
  /**
   * Called when a shortcut is chosen. Always opens the status confirmation
   * dialog (`needsDialog: true`) so Hold / warehouse / accidental clicks are safe.
   */
  onPick: (
    status: string,
    meta?: { needsDialog: boolean },
  ) => void | Promise<void>;
  /** Disable all chips (e.g. while saving). */
  disabled?: boolean;
};

export function StatusTransitionShortcuts({
  fromStatus,
  className,
  onPick,
  disabled,
}: StatusTransitionShortcutsProps) {
  const [items, setItems] = React.useState<OrderStatusTransitionShortcut[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [busySlug, setBusySlug] = React.useState<string | null>(null);
  const from = fromStatus.trim().toLowerCase();

  React.useEffect(() => {
    if (!from || process.env.NEXT_PUBLIC_USE_API !== 'true') {
      setItems([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const res = await ordersApi.getStatusTransitionShortcuts(from);
        if (!cancelled) {
          setItems(res.items.filter((i) => i.status !== from));
        }
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from]);

  if (!from || (!loading && items.length === 0)) return null;

  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-1.5 rounded-md border border-border/70 bg-muted/30 px-2.5 py-2',
        className,
      )}
    >
      <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Frequent
      </span>
      {loading ? (
        <span className="text-xs text-muted-foreground">Loading…</span>
      ) : (
        items.map((item) => (
          <Button
            key={item.status}
            type="button"
            size="sm"
            variant="outline"
            className="h-7 max-w-[11rem] truncate px-2 text-xs"
            disabled={disabled || busySlug !== null}
            title={`${item.label} · used ${item.count}× from here`}
            onClick={() => {
              void (async () => {
                setBusySlug(item.status);
                try {
                  // Always confirm via status dialog (prefilled target).
                  await onPick(item.status, { needsDialog: true });
                } catch (error) {
                  toast.error(
                    error instanceof Error
                      ? error.message
                      : 'Could not change status',
                  );
                } finally {
                  setBusySlug(null);
                }
              })();
            }}
          >
            <span className="truncate">{item.label}</span>
            <span className="ml-1 tabular-nums text-muted-foreground">
              {item.count}
            </span>
          </Button>
        ))
      )}
    </div>
  );
}
