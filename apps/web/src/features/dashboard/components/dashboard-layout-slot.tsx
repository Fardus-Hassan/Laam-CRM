'use client';

import type { DashboardTemplate } from '@laam/types';

import { useDashboardLayoutGate } from '@/features/dashboard/providers/dashboard-layout-provider';

type DashboardLayoutSlotProps = {
  template: DashboardTemplate;
  widgetId: string;
  children: React.ReactNode;
  /** Optional wrapper class when visible (keeps grid cell when needed). */
  className?: string;
};

/**
 * Preserves original dashboard markup. Only hides when org layout says so.
 */
export function DashboardLayoutSlot({
  template,
  widgetId,
  children,
  className,
}: DashboardLayoutSlotProps) {
  const { canRender } = useDashboardLayoutGate(template);
  if (!canRender(widgetId)) return null;
  if (className) {
    return <div className={className}>{children}</div>;
  }
  return children;
}
