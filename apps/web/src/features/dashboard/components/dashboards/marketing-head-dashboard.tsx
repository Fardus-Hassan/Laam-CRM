'use client';

import type { MarketingHeadDashboard } from '@laam/types';

import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type MarketingHeadDashboardViewProps = {
  data: MarketingHeadDashboard;
};

export function MarketingHeadDashboardView({
  data,
}: MarketingHeadDashboardViewProps) {
  return (
    <DashboardPageShell
      title={data.title}
      subtitle={
        data.welcomeMessage ? (
          <>
            {data.welcomeMessage}
            {data.subtitle ? (
              <span className="text-foreground"> · {data.subtitle}</span>
            ) : null}
          </>
        ) : (
          data.subtitle
        )
      }
    />
  );
}
