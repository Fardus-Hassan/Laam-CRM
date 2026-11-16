import type { AgentRankRow } from '@laam/types';

import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/format';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

type AgentRankListProps = {
  rows: AgentRankRow[];
  className?: string;
  highlightId?: string;
  showScore?: boolean;
  /** Show revenue on the right instead of score. */
  showAmount?: boolean;
  /** Insert a gap marker before this row id (e.g. when "you" is outside top). */
  gapBeforeId?: string;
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
  showAmount = false,
  gapBeforeId,
  onRowClick,
}: AgentRankListProps) {
  return (
    <ul className={cn('space-y-2', className)}>
      {rows.map((row) => (
        <li key={row.id} className="list-none">
          {gapBeforeId && gapBeforeId === row.id ? (
            <p
              className="mb-2 px-1 text-center text-[10px] font-medium tracking-[0.2em] text-muted-foreground"
              aria-hidden
            >
              · · ·
            </p>
          ) : null}
          <div
            className={cn(
              'flex items-center gap-2 rounded-lg border border-border/60 p-2.5 sm:gap-3 sm:p-3',
              highlightId === row.id &&
                'border-[color:var(--brand-primary)] bg-[color:color-mix(in_oklab,var(--brand-primary)_8%,transparent)]',
              onRowClick && 'cursor-pointer hover:bg-muted/40',
            )}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={
              onRowClick
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  }
                : undefined
            }
            role={onRowClick ? 'button' : undefined}
            tabIndex={onRowClick ? 0 : undefined}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {row.rank}
            </span>
            <Avatar className="size-9">
              <AvatarFallback className="bg-muted text-xs">
                {initials(row.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{row.name}</p>
              <p className="text-xs text-muted-foreground">
                {row.orders} orders
                {!showAmount
                  ? ` · ${formatCurrency(row.revenue, { compact: true })}`
                  : null}
              </p>
            </div>
            {showScore ? (
              <div className="text-right">
                <p className="text-sm font-semibold text-primary">{row.score}</p>
                <p className="text-[10px] text-muted-foreground">score</p>
              </div>
            ) : null}
            {showAmount ? (
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums">
                  {formatCurrency(row.revenue, { compact: true })}
                </p>
                <p className="text-[10px] text-muted-foreground">amount</p>
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
