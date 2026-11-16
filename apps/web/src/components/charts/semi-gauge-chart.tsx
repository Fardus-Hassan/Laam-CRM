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
  /** Override the big label inside the arc (defaults to target currency). */
  centerValue?: string;
  /** Override the small caption under the center value. */
  centerLabel?: string;
  /** Larger percent and a thicker arc, for the KPI card. */
  prominent?: boolean;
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
  centerValue,
  centerLabel,
  prominent = false,
  totalLabel = 'Total Budget',
  achievedLabel = 'Spent',
  remainingLabel = 'Remaining',
  usedLabel = 'Used',
  onClick,
}: SemiGaugeChartProps) {
  const theme = useChartTheme();
  const achieved = Math.max(0, summary.achieved);
  const remaining = Math.max(0, summary.remaining);
  // Keep a visible track even when both values are 0.
  const segments = [
    {
      id: 'spent',
      value: achieved > 0 ? achieved : 0,
      color: CHART_COLORS.primary,
    },
    {
      id: 'remaining',
      value: remaining > 0 || achieved <= 0 ? Math.max(remaining, 1) : remaining,
      color: theme.donutTrack,
    },
  ];

  const displayValue =
    centerValue ?? formatCurrency(summary.target, { compact: true });
  const displayLabel = centerLabel ?? totalLabel;

  return (
    <div
      className={cn(
        'flex w-full flex-col items-center',
        compact ? 'gap-1.5' : 'gap-4',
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
      <div
        className={cn('relative w-full', compact && 'aspect-[2/1]')}
        style={compact ? undefined : { height }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Pie
              data={segments}
              dataKey="value"
              startAngle={180}
              endAngle={0}
              innerRadius={prominent ? '62%' : compact ? '72%' : '68%'}
              outerRadius={compact ? '96%' : '100%'}
              paddingAngle={prominent ? 3 : 2}
              strokeWidth={0}
              cx="50%"
              cy="100%"
              cornerRadius={compact || prominent ? 8 : 0}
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
            compact ? 'bottom-0' : 'bottom-2',
          )}
        >
          <p
            className={cn(
              'font-bold leading-none tabular-nums text-foreground',
              prominent
                ? 'text-3xl'
                : compact
                  ? 'text-lg sm:text-xl'
                  : 'text-xl sm:text-2xl',
            )}
          >
            {displayValue}
          </p>
          <p
            className={cn(
              'mt-1 text-muted-foreground',
              prominent ? 'text-xs' : compact ? 'text-[10px] leading-tight' : 'text-xs',
            )}
          >
            {displayLabel}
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
