import type { AgentRankRow } from '@laam/types';

import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

type AgentRankListProps = {
  rows: AgentRankRow[];
  className?: string;
  highlightId?: string;
  showScore?: boolean;
  /** Tighter rows for dashboard cards. */
  dense?: boolean;
  onRowClick?: (row: AgentRankRow) => void;
};

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function AgentRankList({
  rows,
  className,
  highlightId,
  showScore = true,
  dense = false,
  onRowClick,
}: AgentRankListProps) {
  return (
    <ul className={cn(dense ? 'space-y-0' : 'space-y-3', className)}>
      {rows.map((row) => (
        <li
          key={row.id}
          className={cn(
            'flex items-center gap-2',
            dense
              ? 'border-b border-border/60 py-1.5 last:border-0 last:pb-0'
              : 'rounded-lg border border-border/60 p-2.5 sm:gap-3 sm:p-3',
            !dense &&
              highlightId === row.id &&
              'border-[color:var(--brand-primary)] bg-[color:color-mix(in_oklab,var(--brand-primary)_8%,transparent)]',
            dense &&
              highlightId === row.id &&
              'rounded-md bg-[color:color-mix(in_oklab,var(--brand-primary)_8%,transparent)] px-1',
            onRowClick && 'cursor-pointer hover:bg-muted/40',
          )}
          onClick={onRowClick ? () => onRowClick(row) : undefined}
        >
          <span
            className={cn(
              'flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-bold text-primary',
              dense ? 'size-5 text-[10px]' : 'size-6 text-xs',
            )}
          >
            {row.rank}
          </span>
          <Avatar className={dense ? 'size-6' : 'size-9'}>
            <AvatarFallback className="bg-muted text-[10px]">
              {initials(row.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-medium', dense ? 'text-xs' : 'text-sm')}>
              {row.name}
            </p>
            <p className={cn('text-muted-foreground', dense ? 'text-[10px]' : 'text-[11px]')}>
              {row.orders} orders · {formatCurrency(row.revenue, { compact: true })}
            </p>
          </div>
          {showScore ? (
            <div className="text-right">
              <p className="text-sm font-semibold text-primary">{row.score}</p>
              <p className="text-[10px] text-muted-foreground">score</p>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
