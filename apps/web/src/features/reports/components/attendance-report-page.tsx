'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { PageShell } from '@/components/layout/page-shell';
import { AttendanceReportPanel } from '@/features/attendance/components/attendance-report-panel';
import { readFilterParam } from '@/features/attendance/lib/attendance-report-filters';
import { usePermissions } from '@/features/auth/hooks/use-permissions';

function currentMonthRange() {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [year, month] = today.split('-');
  const last = new Date(Number(year), Number(month), 0).getDate();
  return {
    from: `${year}-${month}-01`,
    to: `${year}-${month}-${String(last).padStart(2, '0')}`,
  };
}

export function AttendanceReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const allowed =
    can('attendance.view') || can('attendance.manage') || can('settings.manage');
  const defaults = React.useMemo(() => currentMonthRange(), []);
  const from = searchParams.get('from') || defaults.from;
  const to = searchParams.get('to') || defaults.to;
  const departments = readFilterParam(searchParams, 'dept');
  const teamIds = readFilterParam(searchParams, 'team');
  const [search, setSearch] = React.useState(searchParams.get('q') || '');

  const replace = React.useCallback(
    (next: {
      from?: string;
      to?: string;
      dept?: string[];
      team?: string[];
    }) => {
      const params = new URLSearchParams();
      params.set('view', 'attendance');
      params.set('from', next.from ?? from);
      params.set('to', next.to ?? to);
      for (const dept of next.dept ?? departments) params.append('dept', dept);
      for (const team of next.team ?? teamIds) params.append('team', team);
      if (search.trim()) params.set('q', search.trim());
      router.replace(`/dashboard/reports?${params.toString()}`, { scroll: false });
    },
    [departments, from, router, search, teamIds, to],
  );

  React.useEffect(() => {
    if (searchParams.get('from') && searchParams.get('to')) return;
    replace({ from, to });
  }, [from, replace, searchParams, to]);

  if (!allowed) {
    return (
      <PageShell
        title="Attendance Report"
        description="Monthly attendance sheet by department and team."
        breadcrumbs={[
          { label: 'Reports', href: '/dashboard/reports' },
          { label: 'Attendance Report' },
        ]}
      >
        <p className="text-sm text-muted-foreground">
          You do not have permission to view attendance.
        </p>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Attendance Report"
      description="Monthly attendance sheet by department and team."
      breadcrumbs={[
        { label: 'Reports', href: '/dashboard/reports?view=cancelled-orders' },
        { label: 'Attendance Report' },
      ]}
    >
      <AttendanceReportPanel
        from={from}
        to={to}
        onRangeChange={(nextFrom, nextTo) => replace({ from: nextFrom, to: nextTo })}
        departments={departments}
        onDepartmentsChange={(value) => replace({ dept: value })}
        teamIds={teamIds}
        onTeamIdsChange={(value) => replace({ team: value })}
        search={search}
        onSearchChange={setSearch}
      />
    </PageShell>
  );
}
