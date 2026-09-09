'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendancePolicy,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  AttendanceDailyTable,
  AttendancePolicyCard,
  AttendanceSummaryCards,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { cn } from '@/lib/utils';

export function HrAttendancePage() {
  const { can } = usePermissions();
  const canManage = can('attendance.manage') || can('settings.manage');

  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [employeeId, setEmployeeId] = React.useState('');
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [policy, setPolicy] = React.useState<AttendancePolicy | null>(null);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(null);
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [savingPolicy, setSavingPolicy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const results = await Promise.allSettled([
        attendanceApi.listEmployees(),
        attendanceApi.getPolicy(),
        attendanceApi.summary(from, to, employeeId || undefined),
        attendanceApi.listDaily(from, to, employeeId || undefined),
      ]);
      const [empsR, polR, sumR, dailyR] = results;
      if (empsR.status === 'fulfilled') {
        setEmployees(empsR.value.filter((e) => e.isActive));
      }
      if (polR.status === 'fulfilled') setPolicy(polR.value);
      if (sumR.status === 'fulfilled') setSummary(sumR.value);
      if (dailyR.status === 'fulfilled') setRows(dailyR.value);

      const firstError = results.find((r) => r.status === 'rejected');
      if (firstError && firstError.status === 'rejected') {
        toast.error(
          firstError.reason instanceof Error
            ? firstError.reason.message
            : 'Failed to load attendance',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [yearMonth, employeeId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleSavePolicy(next: AttendancePolicy) {
    setSavingPolicy(true);
    try {
      const saved = await attendanceApi.savePolicy(next);
      setPolicy(saved);
      toast.success('Shift policy saved');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSavingPolicy(false);
    }
  }

  return (
    <PageShell
      title="Attendance"
      description="HR attendance overview — present, absent, late & early from device punches."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Attendance' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">Month</span>
            <input
              type="month"
              className="flex h-9 rounded-md border bg-background px-2 text-sm"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-muted-foreground">Employee</span>
            <select
              className="flex h-9 min-w-[200px] rounded-md border bg-background px-2 text-sm"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">All employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} (PIN {e.devicePin})
                </option>
              ))}
            </select>
          </label>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/settings/integrations/attendance-devices">
              Devices & PIN map
            </Link>
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href="/dashboard/hr/my-attendance">My attendance</Link>
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <AttendanceSummaryCards summary={summary} />

            <Can permission={['attendance.manage', 'settings.manage']}>
              <AttendancePolicyCard
                policy={policy}
                canEdit={canManage}
                saving={savingPolicy}
                onSave={handleSavePolicy}
              />
            </Can>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Daily log ({rows.length})
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
                <AttendanceDailyTable
                  rows={rows}
                  showEmployee={!employeeId}
                />
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}
