'use client';

import type { TeamLeaderDashboard } from '@laam/types';

import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type TeamLeaderDashboardViewProps = {
  data: TeamLeaderDashboard;
};

export function TeamLeaderDashboardView({ data }: TeamLeaderDashboardViewProps) {
  return (
    <DashboardPageShell
      title={data.title}
      subtitle={
        data.subtitle ? (
          <>
            {data.subtitle}
            {data.teamName ? (
              <span className="text-foreground">
                {' '}
                · {data.teamName}
                {data.teamSize ? ` · Team Size: ${data.teamSize} Agents` : ''}
              </span>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
