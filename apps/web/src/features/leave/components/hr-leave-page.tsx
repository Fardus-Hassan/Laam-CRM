'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceEmployee,
  LeaveActivity,
  LeaveBalance,
  LeaveCalendarItem,
  LeaveRequest,
  LeaveType,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { ExportMenu } from '@/components/export-menu';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { leaveApi } from '@/features/leave/api/leave-api';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { downloadCsvText, type TableExportFormat } from '@/lib/export-csv';
import {
  LeaveBalanceCards,
  LeaveEmptyState,
  LeaveKpiStrip,
  LeaveMonthCalendar,
  LeaveSegmentedControl,
  LeaveStatusBadge,
} from '@/features/leave/components/leave-ui';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type HrTab = 'inbox' | 'calendar' | 'balances' | 'audit';

export function HrLeavePage() {
  const { can } = usePermissions();
  const leaveBrand = useReportBrand('Leave requests');
  const canManageLeave = can('leave.manage');
  const canReviewAsManager = can('leave.view') || canManageLeave;
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [tab, setTab] = React.useState<HrTab>('inbox');
  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [calendar, setCalendar] = React.useState<LeaveCalendarItem[]>([]);
  const [activities, setActivities] = React.useState<LeaveActivity[]>([]);
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [employeeId, setEmployeeId] = React.useState('');
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [balanceQuery, setBalanceQuery] = React.useState('');
  const [reviewNote, setReviewNote] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [dayPart, setDayPart] = React.useState<'full' | 'am' | 'pm'>('full');
  const [calendarTypeId, setCalendarTypeId] = React.useState('');
  const [reviewTarget, setReviewTarget] = React.useState<{
    id: string;
    decision: 'approve' | 'reject';
  } | null>(null);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const [reqs, bals, cal, acts, t, emps] = await Promise.all([
        leaveApi.listRequests(),
        leaveApi.listBalances(),
        leaveApi.calendar(from, to, {
          leaveTypeId: calendarTypeId || undefined,
        }),
        leaveApi.listActivities({ take: 50 }),
        leaveApi.listTypes(),
        attendanceApi.listEmployees(),
      ]);
      setRequests(reqs);
      setBalances(bals);
      setCalendar(cal);
      setActivities(acts);
      const activeTypes = t.filter((x) => x.isActive);
      setTypes(activeTypes);
      const activeEmps = emps.filter((e) => e.isActive);
      setEmployees(activeEmps);
      setLeaveTypeId((prev) => prev || activeTypes[0]?.id || '');
      setEmployeeId((prev) => prev || activeEmps[0]?.id || '');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load leave');
    } finally {
      setLoading(false);
    }
  }, [yearMonth, calendarTypeId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function review(id: string, decision: 'approve' | 'reject', note?: string) {
    setBusyId(id);
    try {
      const payload = note?.trim() ? { reviewNote: note.trim() } : {};
      const result =
        decision === 'approve'
          ? await leaveApi.approve(id, payload)
          : await leaveApi.reject(id, payload);
      if (decision === 'reject') {
        toast.success('Leave rejected');
      } else if (result.status === 'approved') {
        toast.success('Leave approved');
      } else if (result.status === 'pending') {
        toast.success('Sent to HR for final approval');
      } else {
        toast.success('Leave updated');
      }
      setReviewTarget(null);
      setReviewNote('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(id: string) {
    setBusyId(id);
    try {
      await leaveApi.revoke(id, { reviewNote: 'Revoked by HR' });
      toast.success('Leave revoked — balance restored');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Revoke failed');
    } finally {
      setBusyId(null);
    }
  }

  async function createOnBehalf() {
    setSubmitting(true);
    try {
      await leaveApi.createForEmployee({
        employeeId,
        leaveTypeId,
        fromDate,
        toDate: dayPart === 'full' ? toDate || fromDate : fromDate,
        dayPart,
        reason,
      });
      toast.success('Leave request created');
      setReason('');
      setFromDate('');
      setToDate('');
      setDayPart('full');
      setShowCreate(false);
      setTab('inbox');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Create failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function bulkReview(decision: 'approved' | 'rejected') {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setBusyId('bulk');
    try {
      const result = await leaveApi.bulkReview({
        ids,
        decision,
        reviewNote: reviewNote.trim() || undefined,
      });
      toast.success(
        `${decision === 'approved' ? 'Approved' : 'Rejected'} ${result.ok}` +
          (result.failed.length ? `, ${result.failed.length} failed` : ''),
      );
      setSelectedIds(new Set());
      setReviewNote('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExport(format: TableExportFormat) {
    try {
      const csv = await leaveApi.exportRequestsCsv();
      downloadCsvText(`leave-requests-${Date.now()}`, csv, format, leaveBrand);
      toast.success(
        format === 'pdf'
          ? 'Print dialog opened — choose Save as PDF'
          : `${format.toUpperCase()} exported`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed');
    }
  }

  const pendingHr = requests.filter((r) => r.status === 'pending');
  const pendingManager = requests.filter((r) => r.status === 'pending_manager');
  const pending = [...pendingManager, ...pendingHr];
  const approved = requests.filter((r) => r.status === 'approved');
  const remainingTotal = balances.reduce((sum, b) => sum + b.remainingDays, 0);
  const balanceGroups = React.useMemo(() => {
    const q = balanceQuery.trim().toLowerCase();
    const grouped = balances.reduce<Record<string, LeaveBalance[]>>((acc, b) => {
      if (
        q &&
        !b.employeeName.toLowerCase().includes(q) &&
        !b.leaveTypeName.toLowerCase().includes(q)
      ) {
        return acc;
      }
      (acc[b.employeeName] ??= []).push(b);
      return acc;
    }, {});
    return Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b));
  }, [balances, balanceQuery]);

  return (
    <PageShell
      title="Leave"
      description="Review requests, team calendar, balances, and audit history."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Leave' },
      ]}
    >
      <div className={cn(ORDER_PAGE_GAP)}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Month">
              <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
            </FormField>
            <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
              <ExportMenu
                filename={`leave-requests-${yearMonth}`}
                title="Leave requests"
                headers={[]}
                rows={[[]]}
                onExport={(format) => void handleExport(format)}
              />
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/dashboard/hr/my-leave">My leave</Link>
              </Button>
            <Can permission="leave.manage">
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/dashboard/settings/leave">Setup</Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showCreate ? 'secondary' : 'default'}
                onClick={() => setShowCreate((v) => !v)}
              >
                {showCreate ? 'Close form' : 'Create for employee'}
              </Button>
            </Can>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <LeaveKpiStrip
              pending={pending.length}
              onLeave={approved.length}
              remainingTotal={remainingTotal}
            />

            <Can permission="leave.manage">
              {showCreate ? (
                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <CardTitle className="text-sm">Create leave for employee</CardTitle>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                      <FormField label="Employee">
                        <FormSelect
                          value={employeeId}
                          onChange={setEmployeeId}
                          options={employees.map((e) => ({
                            value: e.id,
                            label: e.name,
                          }))}
                          placeholder="Select employee"
                        />
                      </FormField>
                      <FormField label="Type">
                        <FormSelect
                          value={leaveTypeId}
                          onChange={setLeaveTypeId}
                          options={types.map((t) => ({
                            value: t.id,
                            label: t.name,
                          }))}
                          placeholder="Select type"
                        />
                      </FormField>
                      <FormField label="From">
                        <Input
                          type="date"
                          value={fromDate}
                          onChange={(e) => setFromDate(e.target.value)}
                        />
                      </FormField>
                      <FormField label="To">
                        <Input
                          type="date"
                          value={toDate}
                          disabled={dayPart !== 'full'}
                          onChange={(e) => setToDate(e.target.value)}
                        />
                      </FormField>
                      <FormField label="Day">
                        <FormSelect
                          value={dayPart}
                          onChange={(v) => {
                            const next = v as 'full' | 'am' | 'pm';
                            setDayPart(next);
                            if (next !== 'full') setToDate(fromDate);
                          }}
                          options={[
                            { value: 'full', label: 'Full day(s)' },
                            { value: 'am', label: 'Half — AM' },
                            { value: 'pm', label: 'Half — PM' },
                          ]}
                        />
                      </FormField>
                      <FormField label="Reason">
                        <Input
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="Sick / family…"
                        />
                      </FormField>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          submitting ||
                          !employeeId ||
                          !leaveTypeId ||
                          !fromDate ||
                          reason.trim().length < 3
                        }
                        onClick={() => void createOnBehalf()}
                      >
                        {submitting ? 'Saving…' : 'Submit request'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </Can>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <LeaveSegmentedControl
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'inbox', label: 'Inbox', count: pending.length },
                  { value: 'calendar', label: 'Calendar' },
                  { value: 'balances', label: 'Balances', count: balances.length },
                  { value: 'audit', label: 'Audit' },
                ]}
              />
              {tab === 'inbox' ? (
                <p className="text-xs text-muted-foreground">
                  {approved.length} approved · {requests.length} total
                </p>
              ) : null}
            </div>

            {tab === 'inbox' ? (
              <div className="grid gap-4 xl:grid-cols-2">
                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-sm">
                        Pending ({pending.length})
                      {pendingManager.length > 0
                        ? ` · ${pendingManager.length} manager`
                        : ''}
                      {pendingHr.length > 0 ? ` · ${pendingHr.length} HR` : ''}
                      </CardTitle>
                      <Can permission="leave.manage">
                        {selectedIds.size > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === 'bulk'}
                              onClick={() => void bulkReview('approved')}
                            >
                              Approve {selectedIds.size}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === 'bulk'}
                              onClick={() => void bulkReview('rejected')}
                            >
                              Reject {selectedIds.size}
                            </Button>
                          </div>
                        ) : null}
                      </Can>
                    </div>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                    {pending.length === 0 ? (
                      <LeaveEmptyState
                        title="Inbox clear"
                        description="No leave waiting for review."
                      />
                    ) : (
                      pending.map((r) => {
                        const canActOnRow =
                          canManageLeave ||
                          (canReviewAsManager && r.status === 'pending_manager');
                        return (
                        <div
                          key={r.id}
                          className="rounded-lg border px-3 py-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2">
                              {canManageLeave ? (
                                <input
                                  type="checkbox"
                                  className="mt-1"
                                  checked={selectedIds.has(r.id)}
                                  onChange={(e) => {
                                    setSelectedIds((prev) => {
                                      const next = new Set(prev);
                                      if (e.target.checked) next.add(r.id);
                                      else next.delete(r.id);
                                      return next;
                                    });
                                  }}
                                />
                              ) : null}
                              <div className="min-w-0 space-y-0.5">
                              <p className="text-sm font-medium">{r.employeeName}</p>
                              <p className="text-xs text-muted-foreground">
                                {r.leaveTypeName} · {r.fromDate}
                                {r.toDate !== r.fromDate ? ` → ${r.toDate}` : ''} ·{' '}
                                {r.days}d
                                {r.dayPart && r.dayPart !== 'full'
                                  ? ` · ${r.dayPart.toUpperCase()}`
                                  : ''}
                              </p>
                              <p className="text-[11px] text-muted-foreground line-clamp-2">
                                {r.reason}
                              </p>
                              {r.attachmentUrls?.length ? (
                                <p className="text-[11px] text-muted-foreground">
                                  {r.attachmentUrls.length} attachment
                                  {r.attachmentUrls.length > 1 ? 's' : ''}
                                </p>
                              ) : null}
                              </div>
                            </div>
                            <LeaveStatusBadge status={r.status} />
                          </div>
                          {canActOnRow ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyId === r.id}
                                onClick={() => {
                                  setReviewTarget({ id: r.id, decision: 'approve' });
                                  setReviewNote('');
                                }}
                              >
                                {r.status === 'pending_manager' && canManageLeave
                                  ? 'Approve (final)'
                                  : r.status === 'pending_manager'
                                    ? 'Approve → HR'
                                    : 'Approve'}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === r.id}
                                onClick={() => {
                                  setReviewTarget({ id: r.id, decision: 'reject' });
                                  setReviewNote('');
                                }}
                              >
                                Reject
                              </Button>
                            </div>
                          ) : null}
                          {r.status === 'pending_manager' ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {canManageLeave
                                ? 'Stage: awaiting manager — HR can final-approve in one step.'
                                : 'Stage: your approval sends this to HR.'}
                            </p>
                          ) : r.status === 'pending' ? (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Stage: awaiting HR final approval.
                            </p>
                          ) : null}
                          {canActOnRow && reviewTarget?.id === r.id ? (
                            <div className="mt-2 space-y-2 rounded-md border bg-muted/30 p-2">
                              <Input
                                value={reviewNote}
                                onChange={(e) => setReviewNote(e.target.value)}
                                placeholder="Optional note for the employee"
                              />
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={busyId === r.id}
                                  onClick={() =>
                                    void review(
                                      r.id,
                                      reviewTarget.decision,
                                      reviewNote,
                                    )
                                  }
                                >
                                  Confirm{' '}
                                  {reviewTarget.decision === 'approve'
                                    ? 'approve'
                                    : 'reject'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setReviewTarget(null);
                                    setReviewNote('');
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <CardTitle className="text-sm">
                      Approved ({approved.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                    {approved.length === 0 ? (
                      <LeaveEmptyState title="No approved leave yet" />
                    ) : (
                      approved.slice(0, 40).map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium">
                              {r.employeeName}
                              <span className="font-normal text-muted-foreground">
                                {' '}
                                · {r.leaveTypeName}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {r.fromDate}
                              {r.toDate !== r.fromDate ? ` → ${r.toDate}` : ''} ·{' '}
                              {r.days}d
                            </p>
                          </div>
                          <Can permission="leave.manage">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === r.id}
                              onClick={() => void revoke(r.id)}
                            >
                              Revoke
                            </Button>
                          </Can>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {tab === 'calendar' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">Team leave calendar</CardTitle>
                    <FormSelect
                      value={calendarTypeId || '__all__'}
                      onChange={(v) =>
                        setCalendarTypeId(v === '__all__' ? '' : v)
                      }
                      options={[
                        { value: '__all__', label: 'All types' },
                        ...types.map((t) => ({ value: t.id, label: t.name })),
                      ]}
                    />
                  </div>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <LeaveMonthCalendar yearMonth={yearMonth} items={calendar} />
                </CardContent>
              </Card>
            ) : null}

            {tab === 'balances' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">
                      Team balances ({balanceGroups.length})
                    </CardTitle>
                    <Input
                      className="h-8 max-w-xs"
                      value={balanceQuery}
                      onChange={(e) => setBalanceQuery(e.target.value)}
                      placeholder="Search employee or type…"
                    />
                  </div>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                  {balances.length === 0 ? (
                    <LeaveEmptyState
                      title="No balances"
                      description="Employees get balances when leave types are active."
                    />
                  ) : balanceGroups.length === 0 ? (
                    <LeaveEmptyState
                      title="No matches"
                      description="Try another employee or leave type name."
                    />
                  ) : (
                    <div className="space-y-4">
                      {balanceGroups.map(([name, rows]) => (
                        <div key={name} className="space-y-2">
                          <p className="text-sm font-medium">{name}</p>
                          <LeaveBalanceCards
                            balances={rows}
                            editable={canManageLeave}
                            onSaveEntitled={async (id, entitledDays) => {
                              try {
                                await leaveApi.updateBalanceEntitlement(id, {
                                  entitledDays,
                                });
                                toast.success('Entitlement updated');
                                await refresh();
                              } catch (error) {
                                toast.error(
                                  error instanceof Error
                                    ? error.message
                                    : 'Update failed',
                                );
                                throw error;
                              }
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {tab === 'audit' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Audit trail</CardTitle>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                  {activities.length === 0 ? (
                    <LeaveEmptyState title="No activity logged yet" />
                  ) : (
                    <div className="relative space-y-0">
                      {activities.map((a) => (
                        <div
                          key={a.id}
                          className="relative flex gap-3 border-l border-border pl-4 pb-4 last:pb-0"
                        >
                          <span className="absolute -left-1 top-1.5 size-2 rounded-full bg-[var(--brand-primary,#127a3b)]" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium">{a.label}</p>
                              <span className="text-[11px] tabular-nums text-muted-foreground">
                                {a.createdAt.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {a.description || a.action}
                              {a.actorName ? ` · ${a.actorName}` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </div>
    </PageShell>
  );
}
