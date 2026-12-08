'use client';

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DualAxisPoint } from '@laam/types';

import { cn } from '@/lib/utils';
import { formatCompactNumber } from '@/lib/format';
import { CHART_COLORS } from '@/components/charts/chart-theme';
import { ChartTooltipContent } from '@/components/charts/chart-tooltip';
import { useChartTheme } from '@/components/charts/use-chart-theme';
import { useIsMobile } from '@/hooks/use-mobile';

type ComboPoint = DualAxisPoint & { bar2?: number };

type DualAxisComboChartProps = {
  data: ComboPoint[];
  barLabel: string;
  lineLabel: string;
  bar2Label?: string;
  barFormatter?: (value: number) => string;
  lineFormatter?: (value: number) => string;
  bar2Formatter?: (value: number) => string;
  className?: string;
  heightClassName?: string;
  showLegend?: boolean;
  /** X-axis tick interval. Default 0 = every point (desktop). */
  xAxisInterval?: number | 'preserveStartEnd' | 'preserveStart' | 'preserveEnd';
  /** Plot the line on the same axis as the bars so the counts share one scale. */
  shareAxis?: boolean;
  onPointClick?: (point: ComboPoint) => void;
};

export function DualAxisComboChart({
  data,
  barLabel,
  lineLabel,
  bar2Label,
  barFormatter = (value) => formatCompactNumber(value),
  lineFormatter = (value) => formatCompactNumber(value),
  bar2Formatter = (value) => formatCompactNumber(value),
  className,
  heightClassName = 'h-[220px] w-full sm:h-[240px]',
  showLegend = true,
  xAxisInterval,
  shareAxis = false,
  onPointClick,
}: DualAxisComboChartProps) {
  const theme = useChartTheme();
  const isMobile = useIsMobile();
  const tickSize = isMobile ? 10 : 11;
  const tickInterval =
    xAxisInterval ??
    (isMobile || data.length > 16 ? 'preserveStartEnd' : 0);
  const multilineLabels = data.some((point) =>
    String(point.label).includes('\n'),
  );

  return (
    <div className={cn('w-full min-w-0', className)}>
      <div className={cn(heightClassName)}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            barGap={isMobile ? 0 : 4}
            barCategoryGap={isMobile ? '8%' : '10%'}
            margin={{
              top: 8,
              right: isMobile ? 4 : 12,
              left: isMobile ? -8 : 0,
              bottom: multilineLabels ? (isMobile ? 18 : 22) : 0,
            }}
            className={onPointClick ? 'cursor-pointer' : undefined}
            onClick={(state) => {
              const raw = state?.activeIndex ?? state?.activeTooltipIndex;
              if (raw == null || raw === '') return;
              const index = Number(raw);
              if (!Number.isInteger(index) || index < 0) return;
              const point = data[index];
              if (point) onPointClick?.(point);
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
            <XAxis
              dataKey="label"
              tick={
                multilineLabels
                  ? (props) => {
                      const { x, y, payload } = props;
                      const lines = String(payload?.value ?? '').split('\n');
                      return (
                        <g transform={`translate(${x},${y})`}>
                          {lines.map((line, index) => (
                            <text
                              key={`${line}-${index}`}
                              x={0}
                              y={0}
                              dy={12 + index * (tickSize + 2)}
                              textAnchor="middle"
                              fill={theme.tick}
                              fontSize={index === 0 ? tickSize : tickSize - 1}
                              opacity={index === 0 ? 1 : 0.75}
                            >
                              {line}
                            </text>
                          ))}
                        </g>
                      );
                    }
                  : { fontSize: tickSize, fill: theme.tick }
              }
              axisLine={false}
              tickLine={false}
              interval={tickInterval}
              minTickGap={8}
              height={multilineLabels ? 36 : undefined}
            />
            <YAxis
              yAxisId="left"
              width={isMobile ? 40 : 48}
              tick={{ fontSize: tickSize, fill: theme.tick }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) => formatCompactNumber(Number(value))}
            />
            {shareAxis ? null : (
              <YAxis
                yAxisId="right"
                orientation="right"
                width={isMobile ? 40 : 48}
                tick={{ fontSize: tickSize, fill: theme.tick }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => formatCompactNumber(Number(value))}
              />
            )}
            <Tooltip
              cursor={{ fill: theme.cursor }}
              wrapperStyle={{ zIndex: 50, outline: 'none' }}
              content={
                <ChartTooltipContent
                  valueFormatter={(value, name) => {
                    if (name === lineLabel) return lineFormatter(value);
                    if (bar2Label && name === bar2Label) return bar2Formatter(value);
                    return barFormatter(value);
                  }}
                />
              }
            />
            <Bar
              yAxisId="left"
              dataKey="bar"
              name={barLabel}
              fill={CHART_COLORS.primary}
              radius={isMobile ? [2, 2, 0, 0] : [4, 4, 0, 0]}
              maxBarSize={isMobile ? 14 : 28}
            />
            {bar2Label ? (
              <Bar
                yAxisId="left"
                dataKey="bar2"
                name={bar2Label}
                fill={CHART_COLORS.blue}
                radius={isMobile ? [2, 2, 0, 0] : [4, 4, 0, 0]}
                maxBarSize={isMobile ? 14 : 28}
              />
            ) : null}
            <Line
              yAxisId={shareAxis ? 'left' : 'right'}
              type="monotone"
              dataKey="line"
              name={lineLabel}
              stroke={CHART_COLORS.secondary}
              strokeWidth={isMobile ? 2.5 : 2}
              dot={{ r: isMobile ? 2.5 : 3, strokeWidth: 0 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {showLegend ? (
        <ul className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border/70 pt-3 text-xs">
          <li className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: CHART_COLORS.primary }}
            />
            <span className="text-muted-foreground">{barLabel}</span>
          </li>
          <li className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: CHART_COLORS.secondary }}
            />
            <span className="text-muted-foreground">{lineLabel}</span>
          </li>
          {bar2Label ? (
            <li className="flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: CHART_COLORS.blue }}
              />
              <span className="text-muted-foreground">{bar2Label}</span>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
