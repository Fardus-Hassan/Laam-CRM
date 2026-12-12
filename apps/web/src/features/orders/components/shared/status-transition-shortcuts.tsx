'use client';

import * as React from 'react';
import type {
  OrderStatusTransitionShortcut,
  OrderStatusTransitionShortcutsResponse,
} from '@laam/types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { cn } from '@/lib/utils';

type StatusTransitionShortcutsProps = {
  fromStatus: string;
  className?: string;
  /**
   * Controlled items from parent (e.g. list bulk bar). When set, skips
   * internal fetch so the parent owns loading.
   */
  items?: OrderStatusTransitionShortcut[];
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

async function fetchShortcuts(
  fromStatus: string,
): Promise<OrderStatusTransitionShortcut[]> {
  const from = fromStatus.trim().toLowerCase();
  const params = new URLSearchParams({ fromStatus: from, limit: '8' });
  const res = await apiRequest<OrderStatusTransitionShortcutsResponse>(
    `${crmEndpoints.orders}/meta/status-transition-shortcuts?${params}`,
    { timeoutMs: 12_000 },
  );
  return (res.items ?? []).filter((i) => i.status !== from);
}

export function StatusTransitionShortcuts({
  fromStatus,
  className,
  items: controlledItems,
  onPick,
  disabled,
}: StatusTransitionShortcutsProps) {
  const from = fromStatus.trim().toLowerCase();
  const useApi = process.env.NEXT_PUBLIC_USE_API === 'true';
  const isControlled = controlledItems !== undefined;
  const [fetchedItems, setFetchedItems] = React.useState<
    OrderStatusTransitionShortcut[]
  >([]);
  const [loading, setLoading] = React.useState(
    () => !isControlled && Boolean(from && useApi),
  );
  const [busySlug, setBusySlug] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (isControlled) {
      setLoading(false);
      return;
    }
    if (!from || !useApi) {
      setFetchedItems([]);
      setLoading(false);
      return;
    }

    let alive = true;
    setLoading(true);
    void fetchShortcuts(from)
      .then((next) => {
        if (!alive) return;
        setFetchedItems(next);
      })
      .catch(() => {
        if (!alive) return;
        setFetchedItems([]);
      })
      .finally(() => {
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [from, useApi, isControlled]);

  const items = (controlledItems ?? fetchedItems).filter(
    (item) => item.status !== from,
  );

  if (!from || (!isControlled && loading) || items.length === 0) return null;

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
      {items.map((item) => (
        <Button
          key={item.status}
          type="button"
          size="sm"
          variant="outline"
          className="h-7 max-w-[11rem] truncate px-2 text-xs"
          disabled={disabled || busySlug !== null}
          title={
            item.count > 0
              ? `${item.label} · used ${item.count}× from here`
              : `Change to ${item.label}`
          }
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
          {item.count > 0 ? (
            <span className="ml-1 tabular-nums text-muted-foreground">
              {item.count}
            </span>
          ) : null}
        </Button>
      ))}
    </div>
  );
}
