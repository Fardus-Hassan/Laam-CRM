import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { InfoHint } from '@/components/ui/info-hint';

type DashboardCardProps = {
  title: string;
  /**
   * Short help copy — shown via an (i) icon next to the title (hover / click).
   * Prefer this over a permanent subtitle for explanatory text.
   */
  description?: string;
  /** Optional live metric line under the title (counts, ranges, etc.). */
  subtitle?: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  compact?: boolean;
  /** Dims the body and shows a spinner. Header actions (filters) stay usable. */
  loading?: boolean;
};

export function DashboardCard({
  title,
  description,
  subtitle,
  action,
  footer,
  children,
  className,
  contentClassName,
  compact,
  loading = false,
}: DashboardCardProps) {
  return (
    <Card
      aria-busy={loading || undefined}
      className={cn('@container h-fit w-full gap-0 py-0 shadow-none', className)}
    >
      <div
        className={cn(
          'flex flex-col gap-2 border-b sm:flex-row sm:items-start sm:justify-between sm:gap-3',
          compact ? 'px-3 py-2 sm:px-4' : 'px-3 py-3 sm:px-5',
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <CardTitle className="text-sm font-semibold leading-snug text-balance">
              {title}
            </CardTitle>
            {description ? (
              <InfoHint content={description} label={`${title} help`} />
            ) : null}
          </div>
          {subtitle ? (
            <CardDescription className="mt-0.5 text-xs">{subtitle}</CardDescription>
          ) : null}
        </div>
        {action ? (
          <div className="flex flex-wrap items-center justify-end gap-2 sm:shrink-0">
            {action}
          </div>
        ) : null}
      </div>
      <CardContent
        className={cn(
          'relative',
          compact ? 'px-3 py-2 sm:px-4 sm:py-2.5' : 'px-3 py-3 sm:px-5 sm:py-3',
          contentClassName,
        )}
      >
        <div className={cn(loading && 'pointer-events-none opacity-40')}>{children}</div>
        {loading ? (
          <div
            role="status"
            className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-card/75"
          >
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
            <span className="text-xs font-medium text-muted-foreground">Loading</span>
          </div>
        ) : null}
        {footer}
      </CardContent>
    </Card>
  );
}
