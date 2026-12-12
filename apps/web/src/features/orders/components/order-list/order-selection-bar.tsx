'use client';

import type * as React from 'react';
import type { BulkActionId, OrderListRow } from '@laam/types';
import { CheckSquare, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { OrderBulkActions } from '@/features/orders/components/order-list/order-bulk-actions';
import { OrderSelectionSummary } from '@/features/orders/components/order-list/order-selection-summary';
import { cn } from '@/lib/utils';

type OrderSelectionBarProps = {
  selectedCount: number;
  selectedOrderIds: string[];
  selectedRows: OrderListRow[];
  actionIds: BulkActionId[];
  onClearSelection: () => void;
  onSuccess?: () => void;
  /** Queue-specific actions shown beside "Clear selection". */
  extraActions?: React.ReactNode;
  hiddenActionIds?: ReadonlySet<BulkActionId>;
  /** Status queue slug — drives frequent status shortcuts. */
  fromStatusHint?: string;
  className?: string;
};

export function OrderSelectionBar({
  selectedCount,
  selectedOrderIds,
  selectedRows,
  actionIds,
  onClearSelection,
  onSuccess,
  extraActions,
  hiddenActionIds,
  fromStatusHint,
  className,
}: OrderSelectionBarProps) {
  const showShortcutsOnly =
    selectedCount === 0 &&
    Boolean(fromStatusHint) &&
    actionIds.includes('status_change');

  if (selectedCount === 0 && !showShortcutsOnly) {
    return null;
  }

  return (
    <div
      className={cn(
        selectedCount > 0
          ? 'border-b border-primary/25 border-l-4 border-l-primary bg-primary/5 px-4 py-3'
          : 'border-b border-border/70 bg-muted/20 px-4 py-2.5',
        className,
      )}
    >
      {selectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-background/80 px-2 py-1 text-xs font-semibold text-primary">
            <CheckSquare className="size-3.5" />
            <span className="tabular-nums">{selectedCount}</span>
            order{selectedCount === 1 ? '' : 's'} selected
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={onClearSelection}
          >
            <X className="size-3.5" />
            Clear selection
          </Button>
          {extraActions}
        </div>
      ) : null}
      <div className={selectedCount > 0 ? 'mt-2.5' : undefined}>
        <OrderBulkActions
          variant="compact"
          actionIds={actionIds}
          selectedCount={selectedCount}
          selectedOrderIds={selectedOrderIds}
          selectedRows={selectedRows}
          onSuccess={onSuccess}
          hiddenActionIds={hiddenActionIds}
          fromStatusHint={fromStatusHint}
        />
      </div>
      {selectedCount > 0 ? (
        <div className="mt-3">
          <OrderSelectionSummary rows={selectedRows} variant="inline" />
        </div>
      ) : null}
    </div>
  );
}
