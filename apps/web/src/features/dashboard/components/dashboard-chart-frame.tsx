'use client';

import type { ReactNode } from 'react';

import { DashboardCard } from '@/components/dashboard/dashboard-card';
import { Badge } from '@/components/ui/badge';
import { WidgetFilterAction } from '@/features/dashboard/components/dashboard-widget-filters';

export function DashboardChartFrame({
  title,
  description,
  subtitle,
  showSample,
  compact,
  loading,
  children,
  className,
}: {
  title: string;
  /** Help text via (i) icon next to the title. */
  description?: string;
  /** Live metric line under the title. */
  subtitle?: string;
  showSample?: boolean;
  compact?: boolean;
  loading?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <DashboardCard
      title={title}
      description={description}
      subtitle={subtitle}
      compact={compact}
      loading={loading}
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
