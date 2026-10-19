'use client';

import * as React from 'react';
import type { AttendanceCorrectionRequest } from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormTextarea } from '@/components/form/form-textarea';
import {
  CrmDataTablePagination,
  useClientPagedRows,
} from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  ATTENDANCE_TIMEZONE,
  formatHmAmPm,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function statusBadge(status: AttendanceCorrectionRequest['status']) {
  if (status === 'approved') {
    return (
      <Badge variant="success" className="text-[10px]">
        Approved
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="destructive" className="text-[10px]">
        Rejected
      </Badge>
    );
  }
  if (status === 'cancelled') {
    return (
      <Badge variant="secondary" className="text-[10px]">
        Withdrawn
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="text-[10px]">
      Pending
    </Badge>
  );
}

export function CorrectionRequestDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing?: AttendanceCorrectionRequest | null;
  onSaved?: () => void | Promise<void>;
}) {
  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
  const [date, setDate] = React.useState(today);
  const [checkInTime, setCheckInTime] = React.useState('10:00');
  const [checkOutTime, setCheckOutTime] = React.useState('19:00');
  const [includeIn, setIncludeIn] = React.useState(true);
  const [includeOut, setIncludeOut] = React.useState(true);
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setDate(editing.date);
      setCheckInTime(editing.checkInTime || '10:00');
      setCheckOutTime(editing.checkOutTime || '19:00');
      setIncludeIn(Boolean(editing.checkInTime));
      setIncludeOut(Boolean(editing.checkOutTime));
      setReason(editing.reason);
      return;
    }
    setDate(today);
    setCheckInTime('10:00');
    setCheckOutTime('19:00');
    setIncludeIn(true);
    setIncludeOut(true);
    setReason('');
  }, [open, today, editing]);

  async function handleSave() {
    if (!includeIn && !includeOut) {
      toast.error('Select check-in and/or check-out');
      return;
    }
    if (reason.trim().length < 3) {
      toast.error('Add a short reason');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date,
        checkInTime: includeIn ? checkInTime : null,
        checkOutTime: includeOut ? checkOutTime : null,
        reason: reason.trim(),
      };
      if (editing) {
        await attendanceApi.updateCorrectionRequest(editing.id, payload);
        toast.success('Correction request updated');
      } else {
        await attendanceApi.createCorrectionRequest(payload);
        toast.success('Correction request submitted');
      }
      onOpenChange(false);
      await onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Edit correction request' : 'Request correction'}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <p className="text-xs text-muted-foreground">
            Ask HR to add a missing punch. Times use Bangladesh ({ATTENDANCE_TIMEZONE}).
          </p>
          <FormField label="Date" required>
            <FormInput
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
            />
          </FormField>
          <div className="space-y-2 rounded-md border p-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeIn}
                onChange={(e) => setIncludeIn(e.target.checked)}
              />
              Check-in
            </label>
            {includeIn ? (
              <FormField label="Check-in time">
                <FormInput
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  {formatHmAmPm(checkInTime)}
                </p>
              </FormField>
            ) : null}
          </div>
          <div className="space-y-2 rounded-md border p-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeOut}
                onChange={(e) => setIncludeOut(e.target.checked)}
              />
              Check-out
            </label>
            {includeOut ? (
              <FormField label="Check-out time">
                <FormInput
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  {formatHmAmPm(checkOutTime)}
                </p>
              </FormField>
            ) : null}
          </div>
          <FormField label="Reason" required>
            <FormTextarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Device missed my check-out"
              rows={3}
            />
          </FormField>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" disabled={saving} onClick={() => void handleSave()}>
            {saving
              ? 'Saving…'
              : editing
                ? 'Save changes'
                : 'Submit request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MyCorrectionRequestsCard({
  requests,
  onRequest,
  onEdit,
  onCancel,
  busyId,
}: {
  requests: AttendanceCorrectionRequest[];
  onRequest: () => void;
  onEdit: (req: AttendanceCorrectionRequest) => void;
  onCancel: (id: string) => void | Promise<void>;
  busyId?: string | null;
}) {
  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row items-center justify-between gap-3',
        )}
      >
        <CardTitle className="text-sm">My correction requests</CardTitle>
        <Button type="button" size="sm" variant="outline" onClick={onRequest}>
          Request correction
        </Button>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
        {!requests.length ? (
          <p className="text-sm text-muted-foreground">
            No requests yet. Use this if a device missed your punch.
          </p>
        ) : (
          <div className="space-y-2">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{req.date}</span>
                    {statusBadge(req.status)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {req.checkInTime
                      ? `In ${formatHmAmPm(req.checkInTime)}`
                      : null}
                    {req.checkInTime && req.checkOutTime ? ' · ' : null}
                    {req.checkOutTime
                      ? `Out ${formatHmAmPm(req.checkOutTime)}`
                      : null}
                  </p>
                  <p className="text-xs">{req.reason}</p>
                  {req.reviewNote ? (
                    <p className="text-[11px] text-muted-foreground">
                      HR: {req.reviewNote}
                    </p>
                  ) : null}
                </div>
                {req.status === 'pending' ? (
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === req.id}
                      onClick={() => onEdit(req)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId === req.id}
                      onClick={() => void onCancel(req.id)}
                    >
                      Withdraw
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HrCorrectionRequestsCard({
  requests,
  reviewingId,
  canReview = true,
  onApprove,
  onReject,
  className,
}: {
  requests: AttendanceCorrectionRequest[];
  reviewingId: string | null;
  /** When false, list is visible but approve/reject are hidden. */
  canReview?: boolean;
  onApprove: (id: string) => void | Promise<void>;
  onReject: (id: string) => void | Promise<void>;
  className?: string;
}) {
  const pending = requests.filter((r) => r.status === 'pending');
  const {
    page,
    pageSize,
    pageRows,
    total,
    pageSizeOptions,
    setPage,
    setPageSize,
    showPagination,
  } = useClientPagedRows(requests, {
    initialPageSize: 5,
    pageSizeOptions: [5, 10, 25],
    resetKey: requests.length,
  });

  return (
    <Card
      id="correction-requests"
      className={cn(ORDER_CARD_CLASS, 'flex min-h-0 min-w-0 flex-col', className)}
    >
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">
          Correction requests
          {pending.length ? ` (${pending.length} pending)` : ''}
        </CardTitle>
      </CardHeader>
      <CardContent
        className={cn(ORDER_SECTION_BODY_CLASS, 'flex min-h-0 flex-1 flex-col gap-2')}
      >
        {!requests.length ? (
          <p className="text-sm text-muted-foreground">
            No employee correction requests.
          </p>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-2 overflow-auto">
              {pageRows.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {req.employeeName}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        PIN {req.devicePin}
                      </span>
                      {statusBadge(req.status)}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {req.date}
                      {req.checkInTime
                        ? ` · In ${formatHmAmPm(req.checkInTime)}`
                        : ''}
                      {req.checkOutTime
                        ? ` · Out ${formatHmAmPm(req.checkOutTime)}`
                        : ''}
                    </p>
                    <p className="line-clamp-2 text-xs">{req.reason}</p>
                  </div>
                  {canReview && req.status === 'pending' ? (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={reviewingId === req.id}
                        onClick={() => void onReject(req.id)}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={reviewingId === req.id}
                        onClick={() => void onApprove(req.id)}
                      >
                        Approve
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            {showPagination ? (
              <CrmDataTablePagination
                page={page}
                pageSize={pageSize}
                total={total}
                pageSizeOptions={pageSizeOptions}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                className="rounded-md border border-border/70 px-2"
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
