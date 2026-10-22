'use client';

import type { DashboardTemplate } from '@laam/types';

import { DashboardSkeleton } from '@/features/dashboard/components/dashboard-skeleton';
import { spanClassForWidget, filledRowSpans } from '@/features/dashboard/config/dashboard-widget-spans';
import { DashboardWidgetScope } from '@/features/dashboard/providers/dashboard-date-provider';
import {
  useDashboardLayoutGate,
  useDashboardLayoutOrder,
} from '@/features/dashboard/providers/dashboard-layout-provider';
import { DASHBOARD_GRID_LG_12 } from '@/features/dashboard/lib/dashboard-grid';
import { cn } from '@/lib/utils';

type DashboardLayoutBodyProps = {
  template: DashboardTemplate;
  /** Prebuilt widget nodes keyed by catalog widget id. */
  slots: Record<string, React.ReactNode>;
  className?: string;
  /** Outer grid; default matches most role dashboards. */
  gridClassName?: string;
};

/**
 * Renders visible widgets in saved/draft order so drag-reorder is visible
 * in live dashboards and the layout settings preview.
 */
export function DashboardLayoutBody({
  template,
  slots,
  className,
  gridClassName = DASHBOARD_GRID_LG_12,
}: DashboardLayoutBodyProps) {
  const { ready } = useDashboardLayoutGate(template);
  const widgets = useDashboardLayoutOrder(template);

  if (!ready) {
    return <DashboardSkeleton />;
  }

  const placed = widgets.filter((item) => slots[item.id] != null);
  const spans = filledRowSpans(placed);

  return (
    <div className={cn(gridClassName, className)}>
      {placed.map((item) => {
        const node = slots[item.id];
        return (
          <div
            key={item.id}
            className={cn(
              'min-w-0',
              spanClassForWidget(template, item.id, spans.get(item.id)),
            )}
          >
            <DashboardWidgetScope widgetId={item.id}>
              {node}
            </DashboardWidgetScope>
          </div>
        );
      })}
    </div>
  );
}
