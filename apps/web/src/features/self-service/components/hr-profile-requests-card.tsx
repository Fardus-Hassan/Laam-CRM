'use client';

import * as React from 'react';
import type { EmployeeProfileChangeRequest } from '@laam/types';
import { PROFILE_REQUEST_BULK_MAX } from '@laam/types';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

import { BulkStopError, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { FormField } from '@/components/form/form-field';
import { FormTextarea } from '@/components/form/form-textarea';
import { CrmDataTablePagination } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { refreshNavBadges } from '@/features/navigation/lib/nav-meta-fetch';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import {
  formatRequestTime,
  ProfileChangeList,
  ProfileRequestStatusBadge,
  ProfileWarningList,
} from '@/features/self-service/components/profile-change-shared';
import { cn } from '@/lib/utils';

type View = 'pending' | 'all';

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function actorLine(req: EmployeeProfileChangeRequest): string | null {
  if (req.status === 'hr_updated') {
    return req.requestedByName ? `Edited by ${req.requestedByName}` : 'Edited by HR';
  }
  if (req.status === 'approved' || req.status === 'rejected') {
    const verb = req.status === 'approved' ? 'Approved' : 'Rejected';
    const who = req.reviewedByName ? ` by ${req.reviewedByName}` : '';
    const when = req.reviewedAt ? ` · ${formatRequestTime(req.reviewedAt)}` : '';
    return `${verb}${who}${when}`;
  }
  return null;
}

export function HrProfileRequestsCard({
  onReviewed,
  className,
}: {
  onReviewed?: () => void | Promise<void>;
  className?: string;
}) {
  const { can } = usePermissions();
  const { run } = useBulkProgress();
  const canReview = can('attendance.manage') || can('settings.manage');
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [view, setView] = React.useState<View>('all');
  const [requests, setRequests] = React.useState<EmployeeProfileChangeRequest[]>([]);
  const [pendingCount, setPendingCount] = React.useState(0);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set());
  const [rejecting, setRejecting] = React.useState<EmployeeProfileChangeRequest | null>(
    null,
  );
  const [rejectNote, setRejectNote] = React.useState('');
  const [confirming, setConfirming] = React.useState<EmployeeProfileChangeRequest | null>(
    null,
  );

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const result = await selfServiceApi.listRequests({
        status: view === 'pending' ? 'pending' : undefined,
        page,
        pageSize,
      });
      setRequests(result.items);
      setTotal(result.total);
      setPendingCount(result.pendingCount);
      setPage(result.page);
      setSelected((prev) => {
        const ids = new Set(
          result.items.filter((r) => r.status === 'pending').map((r) => r.id),
        );
        return new Set([...prev].filter((id) => ids.has(id)));
      });
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load profile changes'));
    } finally {
      setLoading(false);
    }
  }, [view, page, pageSize]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const hasPending = pendingCount > 0;
  React.useEffect(() => {
    if (!hasPending && view === 'pending') setView('all');
  }, [hasPending, view]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'profile-requests') {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const bulkEligible = React.useMemo(
    () =>
      view === 'pending' && canReview
        ? requests.filter((r) => r.status === 'pending' && !r.warnings.length)
        : [],
    [requests, view, canReview],
  );
  const allEligibleSelected =
    bulkEligible.length > 0 && bulkEligible.every((r) => selected.has(r.id));

  async function afterReview() {
    await load();
    void refreshNavBadges({ force: true });
    await onReviewed?.();
  }

  async function approve(req: EmployeeProfileChangeRequest, acknowledgeWarnings = false) {
    setBusyId(req.id);
    try {
      await selfServiceApi.approve(req.id, { acknowledgeWarnings });
      toast.success(`Approved — ${req.employeeName}'s profile updated`);
      setConfirming(null);
      await afterReview();
    } catch (error) {
      toast.error(errorMessage(error, 'Approve failed'));
      setConfirming(null);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  function startApprove(req: EmployeeProfileChangeRequest) {
    if (req.warnings.length) {
      setConfirming(req);
      return;
    }
    void approve(req);
  }

  async function confirmReject() {
    if (!rejecting) return;
    setBusyId(rejecting.id);
    try {
      await selfServiceApi.reject(rejecting.id, {
        reviewNote: rejectNote.trim() || null,
      });
      toast.success('Rejected — employee notified');
      setRejecting(null);
      setRejectNote('');
      await afterReview();
    } catch (error) {
      toast.error(errorMessage(error, 'Reject failed'));
      setRejecting(null);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function bulkApprove() {
    const ids = [...selected].slice(0, PROFILE_REQUEST_BULK_MAX);
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      if (ids.length > 1) {
        await run({
          title: 'Approving profile requests',
          items: ids,
          work: async (id) => {
            let res: Awaited<ReturnType<typeof selfServiceApi.bulkApprove>>;
            try {
              res = await selfServiceApi.bulkApprove([id]);
            } catch (error) {
              throw new BulkStopError(error instanceof Error ? error.message : 'Stopped');
            }
            if (res.approved.length < 1) {
              throw new Error(res.skipped[0]?.reason || 'Skipped');
            }
          },
        });
      } else {
        const res = await selfServiceApi.bulkApprove(ids);
        if (res.approved.length) {
          toast.success(`Approved ${res.approved.length} request(s)`);
        }
        if (res.skipped.length) {
          toast.warning(
            `${res.skipped.length} skipped — review individually. ${res.skipped[0].reason}`,
          );
        }
      }
      setSelected(new Set());
      await afterReview();
    } catch (error) {
      toast.error(errorMessage(error, 'Bulk approve failed'));
    } finally {
      setBulkBusy(false);
    }
  }

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAll(on: boolean) {
    setSelected(
      on
        ? new Set(bulkEligible.slice(0, PROFILE_REQUEST_BULK_MAX).map((r) => r.id))
        : new Set(),
    );
  }

  const anyBusy = Boolean(busyId) || bulkBusy;

  return (
    <Card
      ref={cardRef}
      className={cn(ORDER_CARD_CLASS, 'scroll-mt-20', className)}
      id="profile-requests"
    >
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-2',
        )}
      >
        <div>
          <CardTitle className="text-sm">Employee profile changes</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            What employees and HR changed, and when.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {bulkEligible.length > 1 ? (
            <>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Checkbox
                  checked={allEligibleSelected}
                  onCheckedChange={(v) => toggleAll(v === true)}
                  disabled={anyBusy}
                  aria-label="Select all without warnings"
                />
                Select all
              </label>
              <Button
                type="button"
                size="sm"
                disabled={!selected.size || anyBusy}
                onClick={() => void bulkApprove()}
              >
                {bulkBusy ? 'Approving…' : `Approve selected (${selected.size})`}
              </Button>
            </>
          ) : null}
          {hasPending ? (
            <div className="inline-flex rounded-md border p-0.5">
              <Button
                type="button"
                size="sm"
                variant={view === 'all' ? 'default' : 'ghost'}
                onClick={() => {
                  setPage(1);
                  setView('all');
                }}
              >
                All changes
              </Button>
              <Button
                type="button"
                size="sm"
                variant={view === 'pending' ? 'default' : 'ghost'}
                onClick={() => {
                  setPage(1);
                  setView('pending');
                }}
              >
                Older pending ({pendingCount})
              </Button>
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !requests.length ? (
          <p className="text-sm text-muted-foreground">
            No profile changes yet.
          </p>
        ) : (
          <>
            {requests.map((req) => {
              const reviewable = canReview && req.status === 'pending';
              const bulkable = reviewable && !req.warnings.length && bulkEligible.length > 1;
              const actor = actorLine(req);
              return (
                <div
                  key={req.id}
                  className={cn(
                    'flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2',
                    req.warnings.length && 'border-amber-500/40',
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    {bulkable ? (
                      <Checkbox
                        className="mt-0.5"
                        checked={selected.has(req.id)}
                        onCheckedChange={(v) => toggle(req.id, v === true)}
                        disabled={anyBusy}
                        aria-label={`Select ${req.employeeName}`}
                      />
                    ) : null}
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <EmployeeNameLink
                          employeeId={req.employeeId}
                          name={req.employeeName}
                          className="truncate text-sm"
                        />
                        <span className="text-[11px] text-muted-foreground">
                          PIN {req.devicePin}
                        </span>
                        <ProfileRequestStatusBadge status={req.status} />
                        <span className="text-[11px] text-muted-foreground">
                          {formatRequestTime(req.createdAt)}
                        </span>
                      </div>
                      <ProfileChangeList changes={req.changes} />
                      <ProfileWarningList warnings={req.warnings} />
                      {actor ? (
                        <p className="text-[11px] text-muted-foreground">{actor}</p>
                      ) : null}
                      {req.reviewNote ? (
                        <p className="text-[11px] text-muted-foreground">
                          Note: {req.reviewNote}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {reviewable ? (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={anyBusy}
                        onClick={() => {
                          setRejectNote('');
                          setRejecting(req);
                        }}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={anyBusy}
                        onClick={() => startApprove(req)}
                      >
                        {req.warnings.length ? 'Review & approve' : 'Approve'}
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {total > 0 ? (
              <CrmDataTablePagination
                page={page}
                pageSize={pageSize}
                total={total}
                pageSizeOptions={[5, 10, 25]}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
                className="rounded-md border border-border/70 px-2"
              />
            ) : null}
          </>
        )}
      </CardContent>

      <Dialog open={Boolean(confirming)} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-600" />
              Check before approving
            </DialogTitle>
          </DialogHeader>
          {confirming ? (
            <div className="space-y-3 py-1">
              <p className="text-xs text-muted-foreground">
                {confirming.employeeName}&apos;s profile changed after they asked, or a field is
                now locked. Approving will overwrite the current values below.
              </p>
              <ProfileChangeList changes={confirming.changes} />
              <ProfileWarningList warnings={confirming.warnings} />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={anyBusy}
              onClick={() => setConfirming(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={anyBusy}
              onClick={() => confirming && void approve(confirming, true)}
            >
              Approve anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejecting)} onOpenChange={(open) => !open && setRejecting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject profile change</DialogTitle>
          </DialogHeader>
          {rejecting ? (
            <div className="space-y-3 py-1">
              <p className="text-xs text-muted-foreground">
                {rejecting.employeeName} will be notified. Their profile stays unchanged.
              </p>
              <ProfileChangeList changes={rejecting.changes} />
              <FormField label="Reason (optional)">
                <FormTextarea
                  rows={3}
                  maxLength={500}
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="e.g. NID number doesn't match the document"
                />
              </FormField>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={anyBusy}
              onClick={() => setRejecting(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={anyBusy}
              onClick={() => void confirmReject()}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
