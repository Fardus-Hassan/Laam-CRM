'use client';

import * as React from 'react';
import {
  rosterTodayCoverageSchema,
  type RosterMismatchKind,
  type RosterTodayCoverage,
} from '@laam/types';

import { DashboardChartFrame } from '@/features/dashboard/components/dashboard-chart-frame';
import { PreviewSafeLink } from '@/features/dashboard/components/preview-safe-link';
import { EMPTY_ROSTER_TODAY } from '@/features/dashboard/data/empty-dashboard-charts';
import { env } from '@/config/env';
import { rosterApi } from '@/features/roster/api/roster-api';
import { previewRows } from '@/features/dashboard/lib/dashboard-preview';

const SAMPLE: RosterTodayCoverage = {
  date: '2026-10-18',
  onDutyCount: 12,
  mismatchCount: 2,
  mismatches: [
    {
      kind: 'absent_on_duty',
      date: '2026-10-18',
      employeeId: 's1',
      employeeName: 'Imran Agent',
      devicePin: '1011',
      message: 'Rostered on duty, no punch',
      rosterLabel: 'Morning',
      attendanceStatus: 'absent',
    },
    {
      kind: 'worked_on_off',
      date: '2026-10-18',
      employeeId: 's2',
      employeeName: 'Mitu Agent',
      devicePin: '1012',
      message: 'Punched on a rostered-off day',
      rosterLabel: 'Off',
      attendanceStatus: 'present',
    },
  ],
};

function mismatchLabel(kind: RosterMismatchKind) {
  if (kind === 'absent_on_duty') return 'Absent on duty';
  if (kind === 'worked_on_off') return 'Worked on off';
  return 'No assignment';
}

export function HrRosterTodayCard() {
  const [data, setData] = React.useState<RosterTodayCoverage>(EMPTY_ROSTER_TODAY);
  const [showSample, setShowSample] = React.useState(false);

  const [loading, setLoading] = React.useState(!env.dashboardSample);

  React.useEffect(() => {
    if (env.dashboardSample) {
      setLoading(false);
      setData(SAMPLE);
      setShowSample(true);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    rosterApi
      .todayCoverage(undefined, { signal: controller.signal })
      .then((payload) => {
        const parsed = rosterTodayCoverageSchema.safeParse(payload);
        if (!parsed.success) throw new Error('bad payload');
        setData(parsed.data);
        setShowSample(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(EMPTY_ROSTER_TODAY);
          setShowSample(false);
        }
      })
    .finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const href = '/dashboard/hr/roster';

  return (
    <DashboardChartFrame
      loading={loading}
      title="Roster today"
      subtitle={
        data.date
          ? `${data.onDutyCount} on duty · ${data.mismatchCount} mismatch${
              data.mismatchCount === 1 ? '' : 'es'
            }`
          : 'No roster for today'
      }
      compact
      className="h-full"
      showSample={showSample}
    >
      {data.mismatches.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {data.onDutyCount ? 'Roster matches attendance' : 'No one on duty'}
        </p>
      ) : (
        <ul className="space-y-2">
          {previewRows(data.mismatches).map((row) => (
            <li
              key={`${row.employeeId}-${row.kind}-${row.date}`}
              className="flex items-start justify-between gap-2 border-b border-border/60 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.rosterLabel ?? mismatchLabel(row.kind)}
                </p>
              </div>
              <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {mismatchLabel(row.kind)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PreviewSafeLink
        href={href}
        className="mt-3 block text-center text-xs font-medium text-primary hover:underline"
      >
        Open roster
      </PreviewSafeLink>
    </DashboardChartFrame>
  );
}
