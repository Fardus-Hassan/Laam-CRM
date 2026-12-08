'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartPoint } from '@laam/types';

import { cn } from '@/lib/utils';
import { formatCompactNumber, formatCurrency } from '@/lib/format';
import { CHART_COLORS, getSeriesColor } from '@/components/charts/chart-theme';
import { ChartTooltipContent } from '@/components/charts/chart-tooltip';
import { useChartTheme } from '@/components/charts/use-chart-theme';
import { useIsMobile } from '@/hooks/use-mobile';

type SimpleBarChartProps = {
  data: ChartPoint[];
  color?: string;
  valueFormatter?: (value: number) => string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showValueLabels?: boolean;
  /** Category labels on the Y axis. Better when names are long. */
  orientation?: 'vertical' | 'horizontal';
  /** One color per bar, in data order. Horizontal charts only. */
  colored?: boolean;
  onBarClick?: (point: ChartPoint) => void;
};

const SIZE_CLASS = {
  sm: 'h-[120px] sm:h-[140px]',
  md: 'h-[180px] sm:h-[220px]',
  lg: 'h-[200px] sm:h-[260px]',
} as const;

export function SimpleBarChart({
  data,
  color = CHART_COLORS.primary,
  valueFormatter,
  className,
  size = 'md',
  showValueLabels = false,
  orientation = 'vertical',
  colored = false,
  onBarClick,
}: SimpleBarChartProps) {
  const theme = useChartTheme();
  const isMobile = useIsMobile();
  const tickSize = isMobile ? 10 : 11;
  const formatValue = (value: number) =>
    valueFormatter ? valueFormatter(value) : formatCurrency(value, { compact: true });

  if (orientation === 'horizontal') {
    const chartHeight = Math.max(168, data.length * (isMobile ? 28 : 32) + 16);
    return (
      <div className={cn('w-full min-w-0', className)} style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: showValueLabels ? 36 : 12, left: 4, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: tickSize, fill: theme.tick }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => formatCompactNumber(Number(value))}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={isMobile ? 96 : 148}
              tick={{ fontSize: tickSize, fill: theme.tick }}
              axisLine={false}
              tickLine={false}
              interval={0}
              tickFormatter={(value) => {
                const text = String(value);
                const limit = isMobile ? 14 : 22;
                return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
              }}
            />
            <Tooltip
              cursor={{ fill: theme.cursor }}
              content={
                <ChartTooltipContent valueFormatter={(value) => formatValue(value)} />
              }
            />
            <Bar
              dataKey="value"
              fill={color}
              radius={[0, 4, 4, 0]}
              maxBarSize={18}
              className={onBarClick ? 'cursor-pointer' : undefined}
              onClick={(entry) => {
                const point = (entry as { payload?: ChartPoint }).payload;
                if (point) onBarClick?.(point);
              }}
            >
              {colored
                ? data.map((point, index) => (
                    <Cell key={`${point.label}-${index}`} fill={getSeriesColor(index)} />
                  ))
                : null}
              {showValueLabels ? (
                <LabelList
                  dataKey="value"
                  position="right"
                  className="fill-muted-foreground text-[10px] sm:text-[11px]"
                  formatter={(value) => formatValue(Number(value))}
                />
              ) : null}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className={cn('w-full min-w-0', SIZE_CLASS[size], className)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{
            top: showValueLabels ? 20 : 8,
            right: isMobile ? 4 : 8,
            left: isMobile ? -8 : 0,
            bottom: 0,
          }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={theme.grid}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: tickSize, fill: theme.tick }}
            axisLine={false}
            tickLine={false}
            interval={isMobile ? 'preserveStartEnd' : 0}
          />
          <YAxis
            width={isMobile ? 40 : 48}
            tick={{ fontSize: tickSize, fill: theme.tick }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value) => formatCompactNumber(Number(value))}
          />
          <Tooltip
            cursor={{ fill: theme.cursor }}
            content={
              <ChartTooltipContent
                valueFormatter={(value) =>
                  valueFormatter
                    ? valueFormatter(value)
                    : formatCurrency(value, { compact: true })
                }
              />
            }
          />
          <Bar
            dataKey="value"
            fill={color}
            radius={[4, 4, 0, 0]}
            maxBarSize={isMobile ? 28 : 40}
            className={onBarClick ? 'cursor-pointer' : undefined}
            onClick={(entry) => {
              const point = (entry as { payload?: ChartPoint }).payload;
              if (point) onBarClick?.(point);
            }}
          >
            {showValueLabels ? (
              <LabelList
                dataKey="value"
                position="top"
                className="fill-muted-foreground text-[10px] sm:text-[11px]"
                formatter={(value) => {
                  const numeric = Number(value);
                  return valueFormatter
                    ? valueFormatter(numeric)
                    : formatCurrency(numeric, { compact: true });
                }}
              />
            ) : null}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
