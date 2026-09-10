'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CorrectionRequestDialog,
  MyCorrectionRequestsCard,
} from '@/features/attendance/components/attendance-correction-ui';
import {
  AttendanceDailyTable,
  AttendanceMonthPicker,
  AttendanceMyTodayCard,
  AttendanceSummaryCards,
  ATTENDANCE_TIMEZONE,
  currentYearMonth,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { Can } from '@/components/auth/can';
import { cn } from '@/lib/utils';

export function MyAttendancePage() {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [profile, setProfile] = React.useState<AttendanceEmployee | null>(null);
  const [summary, setSummary] = React.useState<AttendancePeriodSummary | null>(null);
  const [rows, setRows] = React.useState<AttendanceDailyRow[]>([]);
  const [todayRow, setTodayRow] = React.useState<AttendanceDailyRow | null>(null);
  const [corrections, setCorrections] = React.useState<
    AttendanceCorrectionRequest[]
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [requestOpen, setRequestOpen] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
    try {
      const [meRes, sum, daily, todayDaily, reqs] = await Promise.all([
        attendanceApi.myProfile(),
        attendanceApi.mySummary(from, to),
        attendanceApi.myDaily(from, to),
        attendanceApi.myDaily(today, today),
        attendanceApi.myCorrectionRequests(),
      ]);
      setProfile(meRes.employee);
      setSummary(sum);
      setRows(daily);
      setTodayRow(todayDaily[0] ?? null);
      setCorrections(reqs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [yearMonth]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <PageShell
      title="My attendance"
      description="Your check-in / check-out summary from office devices."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/my-attendance' },
        { label: 'My attendance' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Month" className="w-auto">
            <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
          </FormField>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          <Can permission={['attendance.view', 'attendance.manage', 'settings.manage']}>
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/hr/attendance">HR attendance</Link>
            </Button>
          </Can>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !profile ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'py-6')}>
              <p className="text-sm text-muted-foreground">
                Your CRM login is not linked to an attendance employee yet. Ask
                HR to map your Device PIN and link your user in Attendance
                devices.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">{profile.name}</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <p className="text-xs text-muted-foreground">
                  PIN {profile.devicePin}
                  {profile.employeeCode ? ` · ${profile.employeeCode}` : ''}
                </p>
              </CardContent>
            </Card>

            <AttendanceMyTodayCard row={todayRow} timezone={ATTENDANCE_TIMEZONE} />

            <AttendanceSummaryCards summary={summary} />

            <MyCorrectionRequestsCard
              requests={corrections}
              onRequest={() => setRequestOpen(true)}
            />

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Daily log</CardTitle>
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                <AttendanceDailyTable rows={rows} timezone={ATTENDANCE_TIMEZONE} />
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <CorrectionRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        onSaved={refresh}
      />
    </PageShell>
  );
}
