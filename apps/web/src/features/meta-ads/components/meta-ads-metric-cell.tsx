import { ArrowDown, ArrowUp } from 'lucide-react';

import { formatCurrency, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';

export function MetaAdsMetricCell({
  value,
  compare,
  change,
  money,
  currency = 'usd',
  suffix,
  lowerIsBetter = false,
}: {
  value: number;
  compare: number;
  change: number | null;
  money?: boolean;
  currency?: 'usd' | 'bdt';
  suffix?: string;
  /** Cost metrics: a rise is worse, a drop is better. */
  lowerIsBetter?: boolean;
}) {
  const format = currency === 'bdt' ? formatCurrency : formatUsd;
  const text = money ? format(value) : `${value.toLocaleString()}${suffix ?? ''}`;
  const previous = money ? format(compare) : `${compare.toLocaleString()}${suffix ?? ''}`;
  const up = (change ?? 0) > 0;
  const down = (change ?? 0) < 0;
  const improved = lowerIsBetter ? down : up;
  const worsened = lowerIsBetter ? up : down;
  return (
    <div className="text-right">
      <div className="tabular-nums">{text}</div>
      <div
        className={cn(
          'text-[11px] tabular-nums',
          improved && 'text-emerald-600 dark:text-emerald-400',
          worsened && 'text-red-600 dark:text-red-400',
          !improved && !worsened && 'text-muted-foreground',
        )}
      >
        vs {previous}
        {change == null ? (
          ' · new'
        ) : change !== 0 ? (
          <span className="inline-flex items-center">
            {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
            {Math.abs(change).toFixed(1)}%
          </span>
        ) : null}
      </div>
    </div>
  );
}
