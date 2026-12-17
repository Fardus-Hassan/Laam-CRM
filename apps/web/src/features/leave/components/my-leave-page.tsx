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
import { Eye, Pencil, Printer, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';

import { AttachmentPreviewList } from '@/components/attachments/attachment-preview';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { leaveApi } from '@/features/leave/api/leave-api';
import { LeaveApplicationForm } from '@/features/leave/components/leave-application-form';
import {
  LeaveBalanceCards,
  LeaveLwpNotice,
  LeavePolicyNotes,
  LeaveEmptyState,
  LeaveMonthCalendar,
  LeaveRecencyMeta,
  LeaveStatusBadge,
  formatLeaveDatesDisplay,
} from '@/features/leave/components/leave-ui';
import { useLeavePrintOrg } from '@/features/leave/hooks/use-leave-print-org';
import { printLeaveApplication } from '@/features/leave/lib/leave-application-print';
import { leaveChargeSuffix } from '@/features/leave/lib/leave-charge';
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
    return leaveApi.myRequestsPaged({
      status: 'awaiting',
      page,
      pageSize,
    });
  }
  return leaveApi.myRequestsPaged({
    status: 'history',
    page,
    pageSize,
  });
}

export function MyLeavePage() {
  const searchParams = useSearchParams();
  const printOrg = useLeavePrintOrg();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [context, setContext] = React.useState<LeaveApplicationContext | null>(
    null,
  );
  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [requestsTotal, setRequestsTotal] = React.useState(0);
  const [requestPage, setRequestPage] = React.useState(1);
  const requestPageSize = 5;
  const [reasonView, setReasonView] = React.useState<LeaveRequest | null>(null);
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
        leaveApi.listTypes({ audience: 'employee' }),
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
              <LeavePolicyNotes />
            </section>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] xl:items-start">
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

              <div className="space-y-4">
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

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-sm">My applications</CardTitle>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {requestsTotal} total · {requestPageSize}/page
                        </p>
                      </div>
                      <FormSelect
                        value={filter}
                        onChange={(v) => setFilter(v as RequestFilter)}
                        options={[
                          {
                            value: 'all',
                            label: `All (${filterCounts.all})`,
                          },
                          {
                            value: 'pending',
                            label: `Pending (${filterCounts.pending})`,
                          },
                          {
                            value: 'approved',
                            label: `Approved (${filterCounts.approved})`,
                          },
                          {
                            value: 'history',
                            label: `History (${filterCounts.history})`,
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
                      <div className="space-y-2">
                        {requests.map((r) => {
                          const canEdit =
                            r.status === 'pending' ||
                            r.status === 'pending_manager';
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
                              className="rounded-lg border px-2.5 py-2"
                            >
                              <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="truncate text-sm font-medium">
                                      {r.leaveTypeName}
                                    </p>
                                    <LeaveStatusBadge status={r.status} />
                                  </div>
                                  <p className="text-[11px] text-muted-foreground">
                                    {formatLeaveDatesDisplay(
                                      r.fromDate,
                                      r.toDate,
                                      r.selectedDates,
                                    )}{' '}
                                    · {r.days}d
                                    {r.dayPart && r.dayPart !== 'full'
                                      ? ` · ${r.dayPart.toUpperCase()}`
                                      : ''}
                                    {leaveChargeSuffix(
                                      r.days,
                                      r.withoutPayDays,
                                    )}
                                  </p>
                                  <LeaveRecencyMeta
                                    className="pt-0.5"
                                    lastLeaveTakenDate={r.lastLeaveTakenDate}
                                    appliedAt={r.createdAt}
                                    todayYmd={todayYmd}
                                  />
                                  {r.withoutPayDays != null &&
                                  r.withoutPayDays > 0 ? (
                                    <LeaveLwpNotice
                                      className="mt-1.5"
                                      withoutPayDays={r.withoutPayDays}
                                    />
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="size-8"
                                        aria-label="View reason"
                                        onClick={() => setReasonView(r)}
                                      >
                                        <Eye className="size-3.5" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>View reason</TooltipContent>
                                  </Tooltip>
                                  {canDownloadReport ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="size-8"
                                          aria-label="Download"
                                          onClick={() => {
                                            try {
                                              printLeaveApplication(
                                                r,
                                                printOrg,
                                                balances,
                                              );
                                            } catch (e) {
                                              toast.error(
                                                e instanceof Error
                                                  ? e.message
                                                  : 'Could not open report',
                                              );
                                            }
                                          }}
                                        >
                                          <Printer className="size-3.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Download</TooltipContent>
                                    </Tooltip>
                                  ) : null}
                                  {canEdit ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="size-8"
                                          aria-label="Edit"
                                          onClick={() => {
                                            setEditingRequestId(r.id);
                                            setEditingRequest(r);
                                            window.scrollTo({
                                              top: 0,
                                              behavior: 'smooth',
                                            });
                                          }}
                                        >
                                          <Pencil className="size-3.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Edit</TooltipContent>
                                    </Tooltip>
                                  ) : null}
                                  {canCancel ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="size-8 text-destructive hover:text-destructive"
                                          aria-label="Cancel"
                                          onClick={() => {
                                            void (async () => {
                                              const ok = await confirm({
                                                title: 'Cancel this leave?',
                                                description:
                                                  r.status === 'approved'
                                                    ? 'Approved leave will be cancelled and balance restored.'
                                                    : 'This application will be withdrawn. You can apply again later.',
                                                confirmLabel: 'Cancel leave',
                                                destructive: true,
                                              });
                                              if (!ok) return;
                                              try {
                                                await leaveApi.cancelMyRequest(
                                                  r.id,
                                                );
                                                toast.success(
                                                  r.status === 'approved'
                                                    ? 'Leave cancelled — balance restored'
                                                    : 'Application cancelled',
                                                );
                                                if (editingRequestId === r.id) {
                                                  resetRequestForm();
                                                }
                                                await refresh();
                                              } catch (e) {
                                                toast.error(
                                                  e instanceof Error
                                                    ? e.message
                                                    : 'Cancel failed',
                                                );
                                              }
                                            })();
                                          }}
                                        >
                                          <X className="size-3.5" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Cancel</TooltipContent>
                                    </Tooltip>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {requestsTotal > requestPageSize ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                        <p className="text-[11px] text-muted-foreground">
                          Page {requestPage} of{' '}
                          {Math.max(
                            1,
                            Math.ceil(requestsTotal / requestPageSize),
                          )}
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
              </div>
            </div>

            <Dialog
              open={Boolean(reasonView)}
              onOpenChange={(open) => {
                if (!open) setReasonView(null);
              }}
            >
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Leave reason</DialogTitle>
                </DialogHeader>
                {reasonView ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">
                        {reasonView.leaveTypeName}
                      </p>
                      <LeaveStatusBadge status={reasonView.status} />
                      {reasonView.reasonKind === 'unplanned' ? (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          Unplanned
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatLeaveDatesDisplay(
                        reasonView.fromDate,
                        reasonView.toDate,
                        reasonView.selectedDates,
                      )}{' '}
                      · {reasonView.days}d
                      {reasonView.dayPart && reasonView.dayPart !== 'full'
                        ? ` · ${reasonView.dayPart.toUpperCase()}`
                        : ''}
                    </p>
                    <LeaveRecencyMeta
                      lastLeaveTakenDate={reasonView.lastLeaveTakenDate}
                      appliedAt={reasonView.createdAt}
                      todayYmd={todayYmd}
                    />
                    <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        Reason
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                        {reasonView.reason?.trim() || 'No reason provided'}
                      </p>
                    </div>
                    {reasonView.attachmentUrls?.length ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Attachments
                        </p>
                        <AttachmentPreviewList
                          items={reasonView.attachmentUrls.map((url, index) => ({
                            url,
                            name:
                              reasonView.attachmentNames?.[index] ??
                              `File ${index + 1}`,
                          }))}
                        />
                      </div>
                    ) : null}
                    {reasonView.handoverName ? (
                      <p className="text-xs text-muted-foreground">
                        Handover: {reasonView.handoverName}
                        {reasonView.handoverMobile
                          ? ` · ${reasonView.handoverMobile}`
                          : ''}
                      </p>
                    ) : null}
                    {reasonView.reviewedByUserId ? (
                      <p className="text-xs text-muted-foreground">
                        Reviewed by: {reasonView.reviewedByName || 'Reviewer'}
                        {reasonView.reviewedByEmployeeCode
                          ? ` · ID ${reasonView.reviewedByEmployeeCode}`
                          : ''}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  );
}
