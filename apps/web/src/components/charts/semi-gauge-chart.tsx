'use client';

import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import type { TargetSummary } from '@laam/types';

import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/format';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { useChartTheme } from '@/components/charts/use-chart-theme';

type SemiGaugeChartProps = {
  summary: TargetSummary;
  className?: string;
  height?: number;
  /** Smaller gauge + legend for dashboard cards. */
  compact?: boolean;
  /** Hide the 3-col legend under the arc (stats live elsewhere). */
  hideLegend?: boolean;
  totalLabel?: string;
  achievedLabel?: string;
  remainingLabel?: string;
  usedLabel?: string;
  onClick?: () => void;
};

export function SemiGaugeChart({
  summary,
  className,
  height = 160,
  compact = false,
  hideLegend = false,
  totalLabel = 'Total Budget',
  achievedLabel = 'Spent',
  remainingLabel = 'Remaining',
  usedLabel = 'Used',
  onClick,
}: SemiGaugeChartProps) {
  const theme = useChartTheme();
  const segments = [
    {
      id: 'spent',
      value: summary.achieved,
      color: CHART_COLORS.primary,
    },
    {
      id: 'remaining',
      value: summary.remaining,
      color: theme.donutTrack,
    },
  ];

  return (
    <div
      className={cn(
        'flex flex-col items-center',
        compact ? 'gap-2' : 'gap-4',
        onClick && 'cursor-pointer',
        className,
      )}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') onClick();
            }
          : undefined
      }
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="relative w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={segments}
              dataKey="value"
              startAngle={180}
              endAngle={0}
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={2}
              strokeWidth={0}
              cx="50%"
              cy="100%"
            >
              {segments.map((segment) => (
                <Cell key={segment.id} fill={segment.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 text-center',
            compact ? 'bottom-1' : 'bottom-2',
          )}
        >
          <p
            className={cn(
              'font-bold text-foreground',
              compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl',
            )}
          >
            {formatCurrency(summary.target, { compact: true })}
          </p>
          <p className={cn('text-muted-foreground', compact ? 'text-[10px]' : 'text-xs')}>
            {totalLabel}
          </p>
        </div>
      </div>

      {hideLegend ? null : (
        <dl
          className={cn(
            'grid w-full grid-cols-3 gap-2 text-center',
            compact ? 'text-[10px] leading-tight' : 'text-xs sm:text-sm',
          )}
        >
          <div>
            <dt className="text-muted-foreground">{achievedLabel}</dt>
            <dd className={cn('font-semibold text-primary', compact ? 'mt-0' : 'mt-0.5')}>
              {formatCurrency(summary.achieved, { compact: true })}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{usedLabel}</dt>
            <dd className="mt-0.5 font-semibold">{summary.achievementPercent}%</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{remainingLabel}</dt>
            <dd className="mt-0.5 font-semibold">
              {formatCurrency(summary.remaining, { compact: true })}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}
