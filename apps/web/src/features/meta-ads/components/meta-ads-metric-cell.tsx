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
}: {
  value: number;
  compare: number;
  change: number | null;
  money?: boolean;
  currency?: 'usd' | 'bdt';
  suffix?: string;
}) {
  const format = currency === 'bdt' ? formatCurrency : formatUsd;
  const text = money ? format(value) : `${value.toLocaleString()}${suffix ?? ''}`;
  const previous = money ? format(compare) : `${compare.toLocaleString()}${suffix ?? ''}`;
  const up = (change ?? 0) > 0;
  const down = (change ?? 0) < 0;
  return (
    <div className="text-right">
      <div className="tabular-nums">{text}</div>
      <div
        className={cn(
          'text-[11px] tabular-nums',
          up && 'text-emerald-600 dark:text-emerald-400',
          down && 'text-red-600 dark:text-red-400',
          !up && !down && 'text-muted-foreground',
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
