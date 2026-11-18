'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  CreateLeaveRequestPayload,
  LeaveApplicationContext,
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
import {
  AttendanceMonthPicker,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { leaveApi } from '@/features/leave/api/leave-api';
import { LeaveApplicationForm } from '@/features/leave/components/leave-application-form';
import {
  LeaveBalanceCards,
  LeaveChargeTable,
  LeaveEmptyState,
  LeaveMonthCalendar,
  LeaveReasonText,
  LeaveSegmentedControl,
  LeaveStatusBadge,
} from '@/features/leave/components/leave-ui';
import { useLeavePrintOrg } from '@/features/leave/hooks/use-leave-print-org';
import { printLeaveApplication } from '@/features/leave/lib/leave-application-print';
import { leaveChargeSuffix } from '@/features/leave/lib/leave-charge';
import { LEAVE_INFO } from '@/features/leave/lib/leave-info-copy';
import { InfoHint } from '@/components/ui/info-hint';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

type RequestFilter = 'all' | 'pending' | 'approved' | 'history';

async function fetchMyRequestsByFilter(
  filter: RequestFilter,
  page: number,
  pageSize: number,
) {
  if (filter === 'approved') {
    return leaveApi.myRequestsPaged({ status: 'approved', page, pageSize });
  }
  if (filter === 'all') {
    return leaveApi.myRequestsPaged({ page, pageSize });
  }
  if (filter === 'pending') {
    const [mgr, hr] = await Promise.all([
      leaveApi.myRequestsPaged({ status: 'pending_manager', page, pageSize }),
      leaveApi.myRequestsPaged({ status: 'pending', page, pageSize }),
    ]);
    return {
      items: [...mgr.items, ...hr.items]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, pageSize),
      total: mgr.total + hr.total,
      page,
      pageSize,
    };
  }
  const [rejected, cancelled] = await Promise.all([
    leaveApi.myRequestsPaged({ status: 'rejected', page, pageSize }),
    leaveApi.myRequestsPaged({ status: 'cancelled', page, pageSize }),
  ]);
  return {
    items: [...rejected.items, ...cancelled.items]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, pageSize),
    total: rejected.total + cancelled.total,
    page,
    pageSize,
  };
}

export function MyLeavePage() {
  const searchParams = useSearchParams();
  const printOrg = useLeavePrintOrg();
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [context, setContext] = React.useState<LeaveApplicationContext | null>(
    null,
  );
  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [requestsTotal, setRequestsTotal] = React.useState(0);
  const [requestPage, setRequestPage] = React.useState(1);
  const [requestPageSize] = React.useState(25);
  const [filterCounts, setFilterCounts] = React.useState({
    all: 0,
    pending: 0,
    approved: 0,
    history: 0,
  });
  const [calendar, setCalendar] = React.useState<LeaveCalendarItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [editingRequestId, setEditingRequestId] = React.useState<string | null>(
    null,
  );
  const [editingRequest, setEditingRequest] = React.useState<LeaveRequest | null>(
    null,
  );
  const [filter, setFilter] = React.useState<RequestFilter>(
    (queryParam(searchParams, 'status', 'all') as RequestFilter) || 'all',
  );
  usePersistQuery(
    [{ key: 'status', value: filter, omit: 'all' }],
    (next) => setFilter((next.status || 'all') as RequestFilter),
  );
  const [calendarTypeId, setCalendarTypeId] = React.useState('');

  const todayYmd = React.useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
        new Date(),
      ),
    [],
  );

  React.useEffect(() => {
    setRequestPage(1);
  }, [filter]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    try {
      const [
        t,
        b,
        ctx,
        r,
        c,
        allCount,
        pendingCount,
        approvedCount,
        historyCount,
      ] = await Promise.all([
        leaveApi.listTypes(),
        leaveApi.myBalances(),
        leaveApi.applicationContext(),
        fetchMyRequestsByFilter(filter, requestPage, requestPageSize),
        leaveApi.myCalendar(from, to, calendarTypeId || undefined),
        leaveApi.myRequestsPaged({ page: 1, pageSize: 1 }),
        fetchMyRequestsByFilter('pending', 1, 1),
        leaveApi.myRequestsPaged({ status: 'approved', page: 1, pageSize: 1 }),
        fetchMyRequestsByFilter('history', 1, 1),
      ]);
      setTypes(t.filter((x) => x.isActive));
      setBalances(b);
      setContext(ctx);
      setRequests(r.items);
      setRequestsTotal(r.total);
      setCalendar(c);
      setFilterCounts({
        all: allCount.total,
        pending: pendingCount.total,
        approved: approvedCount.total,
        history: historyCount.total,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load leave');
    } finally {
      setLoading(false);
    }
  }, [yearMonth, calendarTypeId, filter, requestPage, requestPageSize]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function resetRequestForm() {
    setEditingRequestId(null);
    setEditingRequest(null);
  }

  async function submit(payload: CreateLeaveRequestPayload) {
    setSubmitting(true);
    try {
      if (editingRequestId) {
        await leaveApi.updateMyRequest(editingRequestId, payload);
        toast.success('Leave application updated');
      } else {
        await leaveApi.createMyRequest(payload);
        toast.success('Leave application submitted');
      }
      resetRequestForm();
      setFilter('pending');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Request failed');
      throw error;
    } finally {
      setSubmitting(false);
    }
  }

  async function onUpload(file: File) {
    setUploading(true);
    try {
      const uploaded = await leaveApi.uploadAttachment(file);
      return { name: uploaded.name, url: uploaded.url };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
      return null;
    } finally {
      setUploading(false);
    }
  }

  return (
    <PageShell
      title="My leave"
      description="Digital leave application — balances, approvals, and calendar."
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <section className="space-y-2">
              <div>
                <h2 className="text-sm font-semibold">Balances</h2>
                <p className="text-xs text-muted-foreground">
                  Remaining days after used and pending holds.
                </p>
              </div>
              <LeaveBalanceCards balances={balances} />
            </section>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
              <LeaveApplicationForm
                context={context}
                types={types}
                balances={balances}
                submitting={submitting}
                uploading={uploading}
                editingRequestId={editingRequestId}
                initial={editingRequest}
                onCancelEdit={resetRequestForm}
                onSubmit={submit}
                onUpload={onUpload}
              />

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
                  <CardTitle className="text-sm">My applications</CardTitle>
                  <LeaveSegmentedControl
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { value: 'all', label: 'All', count: filterCounts.all },
                      {
                        value: 'pending',
                        label: 'Pending',
                        count: filterCounts.pending,
                      },
                      {
                        value: 'approved',
                        label: 'Approved',
                        count: filterCounts.approved,
                      },
                      {
                        value: 'history',
                        label: 'History',
                        count: filterCounts.history,
                      },
                    ]}
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {requestsTotal === 0 ? (
                  <LeaveEmptyState
                    title="No applications yet"
                    description="Submit a leave application to get started."
                  />
                ) : (
                  requests.map((r) => {
                    const canEdit =
                      r.status === 'pending' || r.status === 'pending_manager';
                    const canCancel =
                      canEdit ||
                      (r.status === 'approved' && r.fromDate >= todayYmd);
                    const canDownloadReport =
                      r.status === 'pending' ||
                      r.status === 'pending_manager' ||
                      r.status === 'approved';
                    return (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium">
                              {r.leaveTypeName}
                            </p>
                            <LeaveStatusBadge status={r.status} />
                            {r.reasonKind === 'unplanned' ? (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                Unplanned
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {r.fromDate}
                            {r.toDate !== r.fromDate ? ` → ${r.toDate}` : ''} ·{' '}
                            {r.days}d
                            {r.dayPart && r.dayPart !== 'full'
                              ? ` · ${r.dayPart.toUpperCase()}`
                              : ''}
                            {leaveChargeSuffix(r.days, r.withoutPayDays)}
                            <InfoHint
                              className="ml-0.5 inline-flex"
                              label="LWP details"
                              content={LEAVE_INFO.lwpGeneral}
                            />
                          </p>
                          {r.status === 'approved' ||
                          (r.withoutPayDays != null && r.withoutPayDays > 0) ? (
                            <LeaveChargeTable
                              className="mt-2"
                              leaveTypeName={r.leaveTypeName}
                              totalDays={r.days}
                              withoutPayDays={r.withoutPayDays}
                            />
                          ) : null}
                          <LeaveReasonText text={r.reason} />
                          {r.handoverName ? (
                            <p className="text-[11px] text-muted-foreground">
                              Handover: {r.handoverName}
                              {r.handoverMobile ? ` · ${r.handoverMobile}` : ''}
                            </p>
                          ) : null}
                          <p className="text-[11px] text-muted-foreground">
                            Signature: {r.employeeName}
                            {r.employeeCode ? ` · ID ${r.employeeCode}` : ''}
                          </p>
                          {r.reviewedByUserId ? (
                            <p className="text-[11px] text-muted-foreground">
                              Reviewed by: {r.reviewedByName || 'Reviewer'}
                              {r.reviewedByEmployeeCode
                                ? ` · ID ${r.reviewedByEmployeeCode}`
                                : ''}
                            </p>
                          ) : null}
                        </div>
                        {canDownloadReport || canEdit || canCancel ? (
                          <div className="flex flex-wrap gap-2">
                            {canDownloadReport ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  try {
                                    printLeaveApplication(r, printOrg, balances);
                                  } catch (e) {
                                    toast.error(
                                      e instanceof Error
                                        ? e.message
                                        : 'Could not open report',
                                    );
                                  }
                                }}
                              >
                                Download
                              </Button>
                            ) : null}
                            {canEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingRequestId(r.id);
                                  setEditingRequest(r);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                              >
                                Edit
                              </Button>
                            ) : null}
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
                                          : 'Application cancelled',
                                      );
                                      if (editingRequestId === r.id) {
                                        resetRequestForm();
                                      }
                                      return refresh();
                                    })
                                    .catch((e) =>
                                      toast.error(
                                        e instanceof Error
                                          ? e.message
                                          : 'Cancel failed',
                                      ),
                                    )
                                }
                              >
                                Cancel
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
                {requestsTotal > requestPageSize ? (
                  <div className="flex items-center justify-between gap-2 pt-2">
                    <p className="text-xs text-muted-foreground">
                      Page {requestPage} · {requestsTotal} applications
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={requestPage <= 1}
                        onClick={() =>
                          setRequestPage((p) => Math.max(1, p - 1))
                        }
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          requestPage * requestPageSize >= requestsTotal
                        }
                        onClick={() => setRequestPage((p) => p + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}
