import { cn } from '@/lib/utils';

export function RecoveredBadge({ className }: { className?: string }) {
  return (
    <span
      title="Recovered from Incomplete by the team"
      className={cn(
        'inline-flex max-w-full cursor-default truncate rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300',
        className,
      )}
    >
      Recovered
    </span>
  );
}
