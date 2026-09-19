'use client';

import * as React from 'react';
import type {
  LeaveBalance,
  LeaveCalendarItem,
  LeaveRequest,
  LeaveType,
} from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { leaveApi } from '@/features/leave/api/leave-api';
import {
  LeaveBalanceCards,
  LeaveEmptyState,
  LeaveMonthCalendar,
  LeaveSegmentedControl,
  LeaveStatusBadge,
} from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type RequestFilter = 'all' | 'pending' | 'approved' | 'history';

export function MyLeavePage() {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [calendar, setCalendar] = React.useState<LeaveCalendarItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [dayPart, setDayPart] = React.useState<'full' | 'am' | 'pm'>('full');
  const [filter, setFilter] = React.useState<RequestFilter>('all');
  const [calendarTypeId, setCalendarTypeId] = React.useState('');
  const [attachments, setAttachments] = React.useState<
    Array<{ name: string; url: string }>
  >([]);
  const [uploading, setUploading] = React.useState(false);

  const todayYmd = React.useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
        new Date(),
      ),
    [],
  );

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const [t, b, r, c] = await Promise.all([
        leaveApi.listTypes(),
        leaveApi.myBalances(),
        leaveApi.myRequests(),
        leaveApi.myCalendar(from, to, calendarTypeId || undefined),
      ]);
      setTypes(t.filter((x) => x.isActive));
      setBalances(b);
      setRequests(r);
      setCalendar(c);
      setLeaveTypeId((prev) => prev || t.find((x) => x.isActive)?.id || '');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load leave');
    } finally {
      setLoading(false);
    }
  }, [yearMonth, calendarTypeId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submit() {
    setSubmitting(true);
    try {
      const effectiveTo = dayPart === 'full' ? toDate || fromDate : fromDate;
      await leaveApi.createMyRequest({
        leaveTypeId,
        fromDate,
        toDate: effectiveTo,
        dayPart,
        reason,
        attachmentNames: attachments.map((a) => a.name),
        attachmentUrls: attachments.map((a) => a.url),
      });
      toast.success('Leave request submitted');
      setReason('');
      setFromDate('');
      setToDate('');
      setDayPart('full');
      setAttachments([]);
      setFilter('pending');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function onPickFile(file: File | null) {
    if (!file) return;
    if (attachments.length >= 5) {
      toast.error('Max 5 attachments');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await leaveApi.uploadAttachment(file);
      setAttachments((prev) => [
        ...prev,
        { name: uploaded.name, url: uploaded.url },
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  const filtered = requests.filter((r) => {
    if (filter === 'pending')
      return r.status === 'pending' || r.status === 'pending_manager';
    if (filter === 'approved') return r.status === 'approved';
    if (filter === 'history')
      return r.status === 'rejected' || r.status === 'cancelled';
    return true;
  });

  const selectedBalance = balances.find((b) => b.leaveTypeId === leaveTypeId);

  return (
    <PageShell
      title="My leave"
      description="Check balances, request time off, and track approvals."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'My leave' },
      ]}
    >
      <div className={cn(ORDER_PAGE_GAP)}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <FormField label="Calendar month">
            <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
          </FormField>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <section className="space-y-2">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Balances</h2>
                  <p className="text-xs text-muted-foreground">
                    Remaining days after used and pending holds.
                  </p>
                </div>
              </div>
              <LeaveBalanceCards balances={balances} />
            </section>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Request leave</CardTitle>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <FormField label="Leave type">
                      <FormSelect
                        value={leaveTypeId}
                        onChange={setLeaveTypeId}
                        options={types.map((t) => ({
                          value: t.id,
                          label: `${t.name} (${t.daysPerYear}/yr)`,
                        }))}
                        placeholder="Select type"
                      />
                    </FormField>
                    <div className="rounded-lg border bg-muted/30 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Available</p>
                      <p className="text-lg font-semibold tabular-nums">
                        {selectedBalance?.remainingDays ?? '—'}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          days
                        </span>
                      </p>
                    </div>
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
                          { value: 'am', label: 'Half day — AM' },
                          { value: 'pm', label: 'Half day — PM' },
                        ]}
                      />
                    </FormField>
                  </div>
                  <FormField label="Reason">
                    <Input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Short reason (min 3 characters)"
                    />
                  </FormField>
                  <FormField label="Attachments (optional)">
                    <div className="space-y-2">
                      <Input
                        type="file"
                        disabled={uploading || attachments.length >= 5}
                        onChange={(e) =>
                          void onPickFile(e.target.files?.[0] ?? null)
                        }
                      />
                      {attachments.length > 0 ? (
                        <ul className="space-y-1 text-xs text-muted-foreground">
                          {attachments.map((a) => (
                            <li
                              key={a.url}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">{a.name}</span>
                              <button
                                type="button"
                                className="text-[11px] underline"
                                onClick={() =>
                                  setAttachments((prev) =>
                                    prev.filter((x) => x.url !== a.url),
                                  )
                                }
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </FormField>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      Weekends and holidays are excluded automatically.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        submitting ||
                        !leaveTypeId ||
                        !fromDate ||
                        reason.trim().length < 3
                      }
                      onClick={() => void submit()}
                    >
                      {submitting ? 'Submitting…' : 'Submit request'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">This month</CardTitle>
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
                  <LeaveMonthCalendar
                    yearMonth={yearMonth}
                    items={calendar}
                    compactEmployee
                  />
                </CardContent>
              </Card>
            </div>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm">My requests</CardTitle>
                  <LeaveSegmentedControl
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { value: 'all', label: 'All', count: requests.length },
                      {
                        value: 'pending',
                        label: 'Pending',
                        count: requests.filter(
                          (r) =>
                            r.status === 'pending' ||
                            r.status === 'pending_manager',
                        ).length,
                      },
                      {
                        value: 'approved',
                        label: 'Approved',
                        count: requests.filter((r) => r.status === 'approved').length,
                      },
                      {
                        value: 'history',
                        label: 'History',
                        count: requests.filter(
                          (r) =>
                            r.status === 'rejected' || r.status === 'cancelled',
                        ).length,
                      },
                    ]}
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {filtered.length === 0 ? (
                  <LeaveEmptyState
                    title="No requests here"
                    description="Submit a leave request to get started."
                  />
                ) : (
                  filtered.map((r) => {
                    const canCancel =
                      r.status === 'pending' ||
                      r.status === 'pending_manager' ||
                      (r.status === 'approved' && r.fromDate >= todayYmd);
                    return (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium">
                              {r.leaveTypeName}
                            </p>
                            <LeaveStatusBadge status={r.status} />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {r.fromDate}
                            {r.toDate !== r.fromDate ? ` → ${r.toDate}` : ''} ·{' '}
                            {r.days}d
                            {r.dayPart && r.dayPart !== 'full'
                              ? ` · ${r.dayPart.toUpperCase()}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {r.reason}
                          </p>
                        </div>
                        {canCancel ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void leaveApi
                                .cancelMyRequest(r.id)
                                .then(() => {
                                  toast.success(
                                    r.status === 'approved'
                                      ? 'Leave cancelled — balance restored'
                                      : 'Request cancelled',
                                  );
                                  return refresh();
                                })
                                .catch((e) =>
                                  toast.error(
                                    e instanceof Error ? e.message : 'Cancel failed',
                                  ),
                                )
                            }
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}
