'use client';

import type { ReactNode } from 'react';

import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';

export function DashboardChartFrame({
  title,
  description,
  showSample,
  compact,
  children,
  className,
}: {
  title: string;
  description?: string;
  showSample?: boolean;
  compact?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <DashboardCard
      title={title}
      description={description}
      compact={compact}
      className={className}
      action={
        <WidgetFilterAction
          extra={
            showSample ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Sample
              </Badge>
            ) : null
          }
        />
      }
    >
      {children}
    </DashboardCard>
  );
}
