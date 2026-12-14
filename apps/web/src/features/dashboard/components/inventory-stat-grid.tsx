'use client';

import { cn } from '@/lib/utils';

export type InventoryStatItem = {
  id: string;
  label: string;
  value: string | number;
};

type InventoryStatGridProps = {
  items: InventoryStatItem[];
  onClick?: () => void;
  className?: string;
};

/** Compact KPI strip — same density as Pending aging / Today outcome stats. */
export function InventoryStatGrid({
  items,
  onClick,
  className,
}: InventoryStatGridProps) {
  const cols =
    items.length >= 3 ? 'grid-cols-3' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-1';
  const body = (
    <div className={cn('grid gap-2', cols, className)}>
      {items.map((stat) => (
        <div key={stat.id} className="min-w-0">
          <p className="truncate text-[11px] text-muted-foreground">{stat.label}</p>
          <p className="truncate text-sm font-semibold tabular-nums sm:text-base">
            {typeof stat.value === 'number'
              ? stat.value.toLocaleString('en-BD')
              : stat.value}
          </p>
        </div>
      ))}
    </div>
  );

  if (!onClick) return body;

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {body}
    </button>
  );
}
