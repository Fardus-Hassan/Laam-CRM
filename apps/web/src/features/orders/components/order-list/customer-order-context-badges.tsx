'use client';

import type { OrderListItem } from '@laam/types';

import { getStatusConfigBySlug } from '@/features/orders/config/order-status-config';
import { cn } from '@/lib/utils';

function dhakaDayStartMs(iso: string): number | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = Number(parts.find((p) => p.type === 'year')?.value);
  const m = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  if (!y || !m || !day) return null;
  return Date.UTC(y, m - 1, day);
}

function formatDaysAgo(iso: string): string | null {
  const then = dhakaDayStartMs(iso);
  const now = dhakaDayStartMs(new Date().toISOString());
  if (then == null || now == null) return null;
  const days = Math.max(0, Math.round((now - then) / 86_400_000));
  if (days === 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

type CustomerOrderContextBadgesProps = {
  row: Pick<
    OrderListItem,
    | 'status'
    | 'incompleteReason'
    | 'incompleteAt'
    | 'customerLastOrderedAt'
    | 'customerNotConversionStatus'
    | 'isNotConversion'
  >;
  className?: string;
};

/** Status-column hints: prior order by phone + not-conversion context. */
export function CustomerOrderContextBadges({
  row,
  className,
}: CustomerOrderContextBadgesProps) {
  const showHistory =
    row.status === 'incomplete' || Boolean(row.incompleteReason);
  const lastOrderedLabel =
    showHistory && row.customerLastOrderedAt
      ? formatDaysAgo(row.customerLastOrderedAt)
      : null;

  const notConversionSlug =
    row.isNotConversion || row.customerNotConversionStatus
      ? (row.customerNotConversionStatus ?? row.status)
      : null;
  const notConversionLabel = notConversionSlug
    ? (getStatusConfigBySlug(notConversionSlug)?.label ?? notConversionSlug)
    : null;

  if (!lastOrderedLabel && !notConversionLabel) return null;

  return (
    <div
      className={cn(
        'flex w-full flex-col items-center gap-0.5 text-center',
        className,
      )}
    >
      {lastOrderedLabel ? (
        <span
          className="inline-flex max-w-full truncate rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300"
          title={`This number last placed a real order ${lastOrderedLabel}`}
        >
          Ordered {lastOrderedLabel}
        </span>
      ) : null}
      {notConversionLabel ? (
        <span
          className="inline-flex max-w-full truncate rounded border border-zinc-500/40 bg-zinc-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-700 dark:text-zinc-300"
          title={`Not a conversion · ${notConversionLabel}`}
        >
          Not conversion · {notConversionLabel}
        </span>
      ) : null}
    </div>
  );
}
