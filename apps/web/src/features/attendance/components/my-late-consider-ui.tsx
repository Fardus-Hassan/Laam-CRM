'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendanceLateConsideration,
} from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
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
import { formatAttendanceDateTime } from '@/features/attendance/components/attendance-shared';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function statusBadge(status: AttendanceLateConsideration['status']) {
  if (status === 'approved') {
    return (
      <Badge
        variant="secondary"
        className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
      >
        Approved
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge
        variant="secondary"
        className="bg-rose-500/15 text-rose-800 dark:text-rose-300"
      >
        Rejected
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className="bg-amber-500/15 text-amber-900 dark:text-amber-300"
    >
      Pending
    </Badge>
  );
}

export function MyLateConsiderCard({
  requests,
  lateDays,
  busyId,
  onChanged,
  className,
}: {
  requests: AttendanceLateConsideration[];
  lateDays: AttendanceDailyRow[];
  busyId: string | null;
  onChanged: () => void | Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState('');
  const [remark, setRemark] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const pendingDates = React.useMemo(
    () =>
      new Set(
        requests.filter((r) => r.status === 'pending').map((r) => r.date),
      ),
    [requests],
  );

  const eligible = React.useMemo(
    () =>
      lateDays.filter(
        (r) => r.isLate && !r.lateConsidered && !pendingDates.has(r.date),
      ),
    [lateDays, pendingDates],
  );

  React.useEffect(() => {
    if (!open) return;
    setDate(eligible[0]?.date ?? '');
    setRemark('');
  }, [open, eligible]);

  async function handleSubmit() {
    if (!date) {
      toast.error('Pick a late day');
      return;
    }
    if (remark.trim().length < 3) {
      toast.error('Add a short reason (min 3 characters)');
      return;
    }
    setSaving(true);
    try {
      await attendanceApi.createMyLateConsideration({
        date,
        remark: remark.trim(),
      });
      toast.success('Late-consider request sent to HR');
      setOpen(false);
      await onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not submit request',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(id: string) {
    try {
      await attendanceApi.cancelMyLateConsideration(id);
      toast.success('Request withdrawn');
      await onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not withdraw',
      );
    }
  }

  return (
    <>
      <Card className={cn(ORDER_CARD_CLASS, className)}>
        <CardHeader
          className={cn(
            ORDER_SECTION_HEADER_CLASS,
            'flex-row flex-wrap items-center justify-between gap-2',
          )}
        >
          <div>
            <CardTitle className="text-sm">Late consider requests</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ask HR to waive salary late cut for a late day — check-in time
              stays as punched.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={!eligible.length}
            onClick={() => setOpen(true)}
          >
            Request late consider
          </Button>
        </CardHeader>
        <CardContent className={ORDER_SECTION_BODY_CLASS}>
          {!requests.length ? (
            <p className="text-sm text-muted-foreground">
              {eligible.length
                ? 'No requests yet — you can apply for a late day above.'
                : 'No late days to request in this month.'}
            </p>
          ) : (
            <div className="space-y-2">
              {requests.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{row.date}</p>
                      {statusBadge(row.status)}
                    </div>
                    <p className="text-xs text-muted-foreground">{row.remark}</p>
                    {row.reviewNote ? (
                      <p className="text-xs text-muted-foreground">
                        HR: {row.reviewNote}
                      </p>
                    ) : null}
                  </div>
                  {row.status === 'pending' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === row.id}
                      onClick={() => void handleCancel(row.id)}
                    >
                      Withdraw
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request late consider</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField label="Late day" required>
              <FormSelect
                value={date}
                onChange={setDate}
                searchable={false}
                options={eligible.map((r) => ({
                  value: r.date,
                  label: `${r.date} · ${formatAttendanceDateTime(r.checkInAt)} · ${r.lateMinutes}m late`,
                }))}
                portal
              />
            </FormField>
            <FormField label="Reason" required>
              <FormTextarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                rows={3}
                placeholder="e.g. Traffic / manager approved / clinic…"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving || !eligible.length}
              onClick={() => void handleSubmit()}
            >
              {saving ? 'Sending…' : 'Submit request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
