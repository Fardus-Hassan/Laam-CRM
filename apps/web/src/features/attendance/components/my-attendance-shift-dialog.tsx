'use client';

import * as React from 'react';
import type { AttendanceDailyRow, RosterAssignment, ShiftTemplate } from '@laam/types';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import {
  formatHmAmPm,
  formatScheduleLabel,
  todayInTimeZone,
  ATTENDANCE_TIMEZONE,
} from '@/features/attendance/components/attendance-shared';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { rosterApi } from '@/features/roster/api/roster-api';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { formatDate } from '@/lib/format';

function isPreferenceRow(assignment: RosterAssignment | null): boolean {
  return Boolean(assignment?.id.startsWith('pref:'));
}

function isHrPainted(assignment: RosterAssignment | null): boolean {
  return Boolean(
    assignment && !isPreferenceRow(assignment) && assignment.source !== 'employee',
  );
}

function hasSavedDay(assignment: RosterAssignment | null): boolean {
  return Boolean(assignment && !isPreferenceRow(assignment));
}

export function MyAttendanceShiftDialog({
  row,
  employeeId,
  open,
  onOpenChange,
  onSaved,
}: {
  row: AttendanceDailyRow | null;
  employeeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const { can } = usePermissions();
  const { confirm, confirmDialog } = useConfirmDialog();
  const canManage = can(['attendance.manage', 'settings.manage']);
  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);

  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [templates, setTemplates] = React.useState<ShiftTemplate[]>([]);
  const [assignment, setAssignment] = React.useState<RosterAssignment | null>(
    null,
  );
  const [pick, setPick] = React.useState('');
  const [lockReason, setLockReason] = React.useState<string | null>(null);
  const [useHrWrite, setUseHrWrite] = React.useState(false);
  const [payrollNote, setPayrollNote] = React.useState<string | null>(null);

  const date = row?.date ?? '';
  const past = Boolean(date && date < today);
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  React.useEffect(() => {
    if (!open || !row) return;
    let cancelled = false;
    setLoading(true);
    setLockReason(null);
    setPayrollNote(null);
    setPick('');
    void (async () => {
      try {
        const [assignments, me] = await Promise.all([
          rosterApi.myAssignments(row.date, row.date),
          selfServiceApi.me().catch(() => null),
        ]);
        if (cancelled) return;
        const day = assignments.find((item) => item.date === row.date) ?? null;
        setAssignment(day);
        setPick(day && !day.isOff ? day.shiftTemplateId || '' : '');

        const selfOpen = Boolean(me?.settings.isOpenNow);
        const boardUnlocked = me?.settings.fieldModes.rosterBoard === 'direct';
        const hrPainted = isHrPainted(day);
        const pastDay = row.date < today;
        const selfCanEdit =
          selfOpen && boardUnlocked && !pastDay && !hrPainted;
        const hrCanEdit = canManage;

        if (!selfCanEdit && !hrCanEdit) {
          if (pastDay) {
            setLockReason(
              'Past days are locked — attendance has already been recorded. Ask HR to change this shift.',
            );
          } else if (hrPainted) {
            setLockReason(
              'HR set this day on the roster board — ask HR to change it.',
            );
          } else if (!selfOpen) {
            setLockReason(
              'Self-service is closed right now, so this shift cannot be changed here.',
            );
          } else {
            setLockReason(
              'Day-by-day roster edit is locked. Ask HR to change this shift.',
            );
          }
          setUseHrWrite(false);
          setTemplates([]);
          return;
        }

        const writeAsHr = hrCanEdit && !selfCanEdit;
        setUseHrWrite(writeAsHr);
        const list = writeAsHr
          ? (await rosterApi.listTemplates()).filter((item) => item.isActive)
          : await rosterApi.myActiveTemplates();
        if (cancelled) return;
        setTemplates(list);

        if (canManage) {
          try {
            const periods = await payrollApi.listPeriods();
            if (cancelled) return;
            const month = row.date.slice(0, 7);
            const period = periods.find((item) => item.yearMonth === month);
            if (period?.status === 'approved' || period?.status === 'paid') {
              setPayrollNote(
                `${month} payroll is already ${period.status}, so salary amounts stay locked. Attendance on this page will still recalculate.`,
              );
            } else if (period?.status === 'draft') {
              setPayrollNote(
                `${month} payroll is still a draft. Regenerate it after this change so salary uses the new attendance.`,
              );
            }
          } catch {
            setPayrollNote(
              'Attendance recalculates now. A draft payroll must be regenerated to pick this up. Approved or paid payroll stays locked.',
            );
          }
        } else {
          setPayrollNote(
            'Attendance recalculates now. Payroll uses this roster on the next draft. Approved or paid payroll stays locked.',
          );
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error ? error.message : 'Could not load this shift',
          );
          onOpenChangeRef.current(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, row, canManage, today]);

  async function confirmPastChange(): Promise<boolean> {
    if (!past) return true;
    return confirm({
      title: 'Change a past shift?',
      description:
        'Attendance for this day will be recalculated from the new shift and the punches already recorded. Late, early leave, worked hours, and status will update.',
      confirmLabel: 'Change and recalculate',
    });
  }

  async function save(mode: 'shift' | 'off' | 'clear') {
    if (!row || lockReason) return;
    if (mode === 'shift' && !pick) {
      toast.error('Pick a shift');
      return;
    }
    if (!(await confirmPastChange())) return;
    setSaving(true);
    try {
      if (mode === 'clear') {
        if (useHrWrite) {
          await rosterApi.deleteAssignment(employeeId, row.date);
        } else {
          await rosterApi.deleteMyDay(row.date);
        }
        toast.success('Shift cleared — attendance recalculated');
      } else if (mode === 'off') {
        if (useHrWrite) {
          await rosterApi.upsertAssignment({
            employeeId,
            date: row.date,
            isOff: true,
          });
        } else {
          await rosterApi.upsertMyDay({ date: row.date, isOff: true });
        }
        toast.success('Marked off — attendance recalculated');
      } else if (useHrWrite) {
        await rosterApi.upsertAssignment({
          employeeId,
          date: row.date,
          shiftTemplateId: pick,
          isOff: false,
        });
        toast.success('Shift saved — attendance recalculated');
      } else {
        await rosterApi.upsertMyDay({
          date: row.date,
          shiftTemplateId: pick,
          isOff: false,
        });
        toast.success('Shift saved — attendance recalculated');
      }
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  const currentLabel = row ? formatScheduleLabel(row.scheduleLabel) : '';
  const sourceNote = assignment
    ? isPreferenceRow(assignment)
      ? 'This day currently follows your profile pick.'
      : assignment.source === 'employee'
        ? 'This day was picked by you.'
        : 'This day was set by HR.'
    : 'This day currently uses office hours.';

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Change shift · {date ? formatDate(date) : ''}
            </DialogTitle>
            <DialogDescription>
              Saving updates this day’s roster. Attendance then recalculates
              status, late, early leave, and worked hours from the punches
              already recorded.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading shift…</p>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">Current schedule</p>
                <p className="mt-1 text-sm font-medium">{currentLabel}</p>
                <p className="mt-1 text-xs text-muted-foreground">{sourceNote}</p>
              </div>

              {lockReason ? (
                <p className="text-sm text-muted-foreground">{lockReason}</p>
              ) : (
                <>
                  {past ? (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      This is a past day. Changing the shift recalculates
                      attendance that was already recorded.
                    </p>
                  ) : null}
                  {payrollNote ? (
                    <p className="text-xs text-muted-foreground">{payrollNote}</p>
                  ) : null}
                  <FormField label="Shift">
                    <FormSearchSelect
                      value={pick}
                      onChange={setPick}
                      options={templates.map((item) => ({
                        value: item.id,
                        label: `${item.name} (${formatHmAmPm(item.startTime)} – ${formatHmAmPm(item.endTime)})`,
                      }))}
                      placeholder={
                        templates.length ? 'Select shift' : 'No active shifts'
                      }
                      searchPlaceholder="Search shift…"
                      searchable
                      portal
                    />
                  </FormField>
                </>
              )}
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            {lockReason ? (
              <Button type="button" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={loading || saving || !pick}
                  onClick={() => void save('shift')}
                >
                  Save shift
                </Button>
                <div className="flex w-full flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="flex-1"
                    disabled={loading || saving}
                    onClick={() => void save('off')}
                  >
                    Mark off
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    disabled={loading || saving || !hasSavedDay(assignment)}
                    onClick={() => void save('clear')}
                  >
                    Use default
                  </Button>
                </div>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  );
}
