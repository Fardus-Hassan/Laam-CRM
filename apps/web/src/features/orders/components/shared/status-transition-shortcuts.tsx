'use client';

import * as React from 'react';
import type { OrderStatusTransitionShortcut } from '@laam/types';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  FREQUENT_STATUS_LIMIT,
  useStatusTransitionShortcuts,
} from '@/features/orders/hooks/use-status-transition-shortcuts';
import { cn } from '@/lib/utils';

type StatusTransitionShortcutsProps = {
  fromStatus: string;
  className?: string;
  /**
   * Controlled items from parent (e.g. list meta bar). When set, skips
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

export function StatusTransitionShortcuts({
  fromStatus,
  className,
  items: controlledItems,
  onPick,
  disabled,
}: StatusTransitionShortcutsProps) {
  const from = fromStatus.trim().toLowerCase();
  const isControlled = controlledItems !== undefined;
  const fetched = useStatusTransitionShortcuts(isControlled ? '' : from);
  const [busySlug, setBusySlug] = React.useState<string | null>(null);

  const items = (controlledItems ?? fetched.items)
    .filter((item) => item.status !== from && item.count > 0)
    .slice(0, FREQUENT_STATUS_LIMIT);

  const loading = !isControlled && fetched.loading;

  if (!from || loading || items.length === 0) return null;

  return (
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-center gap-1.5 rounded-md border border-border/70 bg-muted/30 px-2.5 py-2',
        className,
      )}
    >
      <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Recent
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
