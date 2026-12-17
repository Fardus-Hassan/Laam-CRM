'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendanceLateConsideration,
} from '@laam/types';
import { toast } from 'sonner';

import {
  AttachmentPreviewList,
  type AttachmentItem,
} from '@/components/attachments/attachment-preview';
import { DatePicker } from '@/components/date-range/date-picker';
import { FormField } from '@/components/form/form-field';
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
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { formatDate, formatDateTime } from '@/lib/format';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

function lateConsiderAttachments(
  row: AttendanceLateConsideration,
): AttachmentItem[] {
  const urls = row.attachmentUrls ?? [];
  const names = row.attachmentNames ?? [];
  return urls.map((url, index) => ({
    url,
    name: names[index] ?? `File ${index + 1}`,
  }));
}

function ymdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseYmdLocal(ymd: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return undefined;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12, 0, 0, 0);
}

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
  if (status === 'pending_manager') {
    return (
      <Badge
        variant="secondary"
        className="bg-amber-500/15 text-amber-900 dark:text-amber-300"
      >
        Awaiting manager
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className="bg-amber-500/15 text-amber-900 dark:text-amber-300"
    >
      Awaiting HR
    </Badge>
  );
}

function isOpenLateStatus(status: AttendanceLateConsideration['status']) {
  return status === 'pending' || status === 'pending_manager';
}

export function MyLateConsiderCard({
  requests,
  lateDays,
  busyId,
  onChanged,
  className,
  applyOpen,
  onApplyOpenChange,
  hideApplyButton = false,
}: {
  requests: AttendanceLateConsideration[];
  lateDays: AttendanceDailyRow[];
  busyId: string | null;
  onChanged: () => void | Promise<void>;
  className?: string;
  /** Controlled apply dialog (e.g. top-bar shortcut). */
  applyOpen?: boolean;
  onApplyOpenChange?: (open: boolean) => void;
  /** Hide header apply button when opened from elsewhere. */
  hideApplyButton?: boolean;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const open = applyOpen ?? uncontrolledOpen;
  const setOpen = onApplyOpenChange ?? setUncontrolledOpen;
  const [date, setDate] = React.useState('');
  const [remark, setRemark] = React.useState('');
  const [attachments, setAttachments] = React.useState<AttachmentItem[]>([]);
  const [pendingPreview, setPendingPreview] =
    React.useState<AttachmentItem | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const pendingDates = React.useMemo(
    () =>
      new Set(
        requests.filter((r) => isOpenLateStatus(r.status)).map((r) => r.date),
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

  const eligibleDateSet = React.useMemo(
    () => new Set(eligible.map((r) => r.date)),
    [eligible],
  );

  const selectedLate = React.useMemo(
    () => eligible.find((r) => r.date === date) ?? null,
    [eligible, date],
  );

  const PAGE_SIZE = 5;
  const [page, setPage] = React.useState(1);
  const pageCount = Math.max(1, Math.ceil(requests.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const paged = React.useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return requests.slice(start, start + PAGE_SIZE);
  }, [requests, safePage]);

  React.useEffect(() => {
    setPage(1);
  }, [requests.length]);

  React.useEffect(() => {
    if (!open) return;
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
    }).format(new Date());
    const defaultDate = eligibleDateSet.has(today)
      ? today
      : [...eligibleDateSet].sort().at(-1) ?? '';
    setDate(defaultDate);
    setRemark('');
    setAttachments([]);
    setPendingPreview(null);
  }, [open, eligibleDateSet]);

  async function handleUpload(file: File) {
    if (attachments.length >= 5) {
      toast.error('Maximum 5 attachments');
      return;
    }
    const localUrl = URL.createObjectURL(file);
    setPendingPreview({ name: file.name, url: localUrl });
    setUploading(true);
    try {
      const uploaded = await attendanceApi.uploadLateConsiderationAttachment(file);
      setAttachments((prev) =>
        prev.some((a) => a.url === uploaded.url)
          ? prev
          : [...prev, { name: uploaded.name, url: uploaded.url }],
      );
      toast.success('Attachment uploaded');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Upload failed',
      );
    } finally {
      URL.revokeObjectURL(localUrl);
      setPendingPreview(null);
      setUploading(false);
    }
  }

  async function handleSubmit() {
    if (!date || !eligibleDateSet.has(date)) {
      toast.error('Pick a late day from the calendar');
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
        attachmentNames: attachments.map((a) => a.name),
        attachmentUrls: attachments.map((a) => a.url),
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
    const ok = await confirm({
      title: 'Withdraw late-consider request?',
      description:
        'This request will be cancelled. You can submit a new one later.',
      confirmLabel: 'Withdraw',
      destructive: true,
    });
    if (!ok) return;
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
            'flex-row flex-wrap items-start justify-between gap-2',
          )}
        >
          <div className="min-w-0 flex-1">
            <CardTitle className="text-sm">Late consider requests</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ask HR to waive salary late cut — check-in stays as punched.
            </p>
          </div>
          {!hideApplyButton ? (
            <Button
              type="button"
              size="sm"
              className="shrink-0"
              disabled={!eligible.length}
              onClick={() => setOpen(true)}
            >
              Request late consider
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          {!requests.length ? (
            <p className="text-sm text-muted-foreground">
              {eligible.length
                ? 'No requests yet — you can apply for a late day above.'
                : 'No late days to request in this month.'}
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {paged.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">
                          {formatDate(row.date)}
                        </p>
                        {statusBadge(row.status)}
                      </div>
                      <p className="text-xs text-muted-foreground">{row.remark}</p>
                      {row.reviewNote ? (
                        <p className="text-xs text-muted-foreground">
                          HR: {row.reviewNote}
                        </p>
                      ) : null}
                      {lateConsiderAttachments(row).length ? (
                        <AttachmentPreviewList
                          className="pt-1.5"
                          items={lateConsiderAttachments(row)}
                        />
                      ) : null}
                    </div>
                    {isOpenLateStatus(row.status) ? (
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
              {requests.length > PAGE_SIZE ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                  <p className="text-[11px] text-muted-foreground">
                    Page {safePage} of {pageCount} · {requests.length} total ·{' '}
                    {PAGE_SIZE}/page
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage >= pageCount}
                      onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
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
              <DatePicker
                value={parseYmdLocal(date)}
                onChange={(d) => {
                  if (!d) {
                    setDate('');
                    return;
                  }
                  const ymd = ymdLocal(d);
                  if (!eligibleDateSet.has(ymd)) {
                    toast.error('Pick a late day from this month’s late list');
                    return;
                  }
                  setDate(ymd);
                }}
                align="start"
                className="h-9 w-full"
                size="default"
                placeholder="Pick late day"
                disabled={(day) => !eligibleDateSet.has(ymdLocal(day))}
              />
              {selectedLate ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Check-in{' '}
                  {selectedLate.checkInAt
                    ? formatDateTime(selectedLate.checkInAt)
                    : '—'}{' '}
                  · {selectedLate.lateMinutes}m late
                </p>
              ) : eligible.length ? (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Only late days in this month are selectable (
                  {eligible.length} available).
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
                  No late days available to request this month.
                </p>
              )}
            </FormField>
            <FormField label="Reason" required>
              <FormTextarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                rows={3}
                placeholder="e.g. Traffic / manager approved / clinic…"
              />
            </FormField>
            <FormField label="Attachment (optional)">
              <div className="space-y-2">
                <Input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                  disabled={uploading || attachments.length >= 5}
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    if (file) void handleUpload(file);
                  }}
                />
                <AttachmentPreviewList
                  items={attachments}
                  pending={pendingPreview}
                  onRemove={(item) =>
                    setAttachments((prev) =>
                      prev.filter((a) => a.url !== item.url),
                    )
                  }
                  empty={
                    <p className="text-xs text-muted-foreground">
                      Optional proof — photo, PDF, or document (max 5).
                    </p>
                  }
                />
              </div>
            </FormField>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving || uploading}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving || uploading || !eligible.length}
              onClick={() => void handleSubmit()}
            >
              {saving ? 'Sending…' : 'Submit request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  );
}
