'use client';

import * as React from 'react';
import Link from 'next/link';
import type { MyRosterSelection, RosterPreference } from '@laam/types';
import { formatOffDays, WEEKDAY_SHORT_LABELS } from '@laam/types';
import { CalendarDays, Lock, Pencil } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatHmAmPm } from '@/features/attendance/components/attendance-shared';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { cn } from '@/lib/utils';

/** Sat → Fri, the usual BD work-week order. */
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

function hours(start: string, end: string) {
  return `${formatHmAmPm(start)} – ${formatHmAmPm(end)}`;
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-sm">{value}</p>
    </div>
  );
}

function describe(pref: RosterPreference | null, data: MyRosterSelection) {
  const shift =
    pref?.shiftName && pref.startTime && pref.endTime
      ? `${pref.shiftName} (${hours(pref.startTime, pref.endTime)})`
      : `Office hours (${hours(data.officeHours.startTime, data.officeHours.endTime)})`;
  const off = pref?.offDays.length
    ? formatOffDays(pref.offDays)
    : `Office weekend (${formatOffDays(data.officeWeekendDays)})`;
  return { shift, off };
}

export function MyRosterCard({
  canEditShift,
  canEditOffDays,
  canEditBoard,
  onSaved,
  employeeId,
}: {
  canEditShift: boolean;
  canEditOffDays: boolean;
  /** Day-by-day month calendar on My roster (self-service field). */
  canEditBoard?: boolean;
  onSaved: () => void;
  /** HR mode: edit this employee's pick; self-service limits don't apply. */
  employeeId?: string;
}) {
  const byHr = Boolean(employeeId);
  const [data, setData] = React.useState<MyRosterSelection | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [shiftId, setShiftId] = React.useState('');
  const [offDays, setOffDays] = React.useState<number[]>([]);

  const latest = data ? (data.upcoming ?? data.current) : null;

  const load = React.useCallback(async () => {
    try {
      setData(
        employeeId
          ? await selfServiceApi.employeeRoster(employeeId)
          : await selfServiceApi.myRoster(),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to load roster',
      );
    }
  }, [employeeId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function startEdit() {
    setShiftId(latest?.shiftTemplateId ?? '');
    setOffDays(latest?.offDays ?? []);
    setEditing(true);
  }

  function toggleDay(day: number) {
    setOffDays((cur) =>
      cur.includes(day) ? cur.filter((d) => d !== day) : [...cur, day],
    );
  }

  async function handleSave() {
    if (!data) return;
    const before = latest?.offDays ?? [];
    const offChanged =
      offDays.length !== before.length ||
      offDays.some((d) => !before.includes(d));
    if (!byHr && offChanged && offDays.length > data.maxOffDaysPerWeek) {
      toast.error(`Pick at most ${data.maxOffDaysPerWeek} off days`);
      return;
    }
    setSaving(true);
    try {
      const payload = { shiftTemplateId: shiftId || null, offDays };
      const next = employeeId
        ? await selfServiceApi.updateEmployeeRoster(employeeId, payload)
        : await selfServiceApi.updateMyRoster(payload);
      setData(next);
      setEditing(false);
      toast.success(
        next.upcoming
          ? `Saved — starts ${next.upcoming.effectiveFrom}`
          : 'Saved — no change from today',
      );
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (!data) return null;
  const canEdit = canEditShift || canEditOffDays;
  const now = describe(data.current, data);
  const next = data.upcoming ? describe(data.upcoming, data) : null;

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row items-center justify-between gap-2',
        )}
      >
        <CardTitle className="flex items-center gap-2 text-sm">
          {byHr ? 'Shift & off days' : 'My shift & off days'}
          {canEdit ? null : (
            <Badge variant="outline" className="text-[10px] font-normal">
              <Lock className="mr-1 size-3" />
              HR only
            </Badge>
          )}
        </CardTitle>
        <div className="flex gap-2">
          {byHr ? null : (
            <Button type="button" size="sm" variant="outline" asChild>
              <Link href="/dashboard/hr/my-roster" className="gap-1.5">
                <CalendarDays className="size-3.5" />
                {canEditBoard ? 'Paint my roster' : 'View my roster'}
              </Link>
            </Button>
          )}
          {editing ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </>
          ) : canEdit ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={startEdit}
            >
              <Pencil className="size-3.5" />
              Change
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        {editing ? (
          <>
            <FormField
              label="Shift"
              hint={
                byHr
                  ? 'Office hours = the employee’s normal work time'
                  : canEditShift
                    ? 'Leave as office hours if you have no preference'
                    : 'Locked by HR'
              }
            >
              <FormSelect
                value={shiftId}
                onChange={setShiftId}
                disabled={!canEditShift}
                options={[
                  {
                    value: '',
                    label: `Office hours (${hours(data.officeHours.startTime, data.officeHours.endTime)})`,
                  },
                  ...data.shifts.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${hours(s.startTime, s.endTime)})${s.isActive ? '' : ' — no longer offered'}`,
                  })),
                ]}
              />
            </FormField>
            <FormField
              label={
                byHr
                  ? `Weekly off days (staff limit ${data.maxOffDaysPerWeek})`
                  : `Weekly off days (up to ${data.maxOffDaysPerWeek})`
              }
              hint={
                canEditOffDays
                  ? `None selected = office weekend (${formatOffDays(data.officeWeekendDays)})`
                  : 'Locked by HR'
              }
            >
              <div className="flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((day) => {
                  const selected = offDays.includes(day);
                  const full =
                    data.fullOffDays.includes(day) &&
                    !latest?.offDays.includes(day);
                  const atLimit =
                    !selected && offDays.length >= data.maxOffDaysPerWeek;
                  return (
                    <Button
                      key={day}
                      type="button"
                      size="sm"
                      variant={selected ? 'default' : 'outline'}
                      disabled={
                        !canEditOffDays ||
                        (!byHr && !selected && (full || atLimit))
                      }
                      title={
                        full
                          ? byHr
                            ? 'Staff limit reached for this day — HR can still assign it'
                            : 'Full — too many people already off this day'
                          : undefined
                      }
                      aria-pressed={selected}
                      onClick={() => toggleDay(day)}
                    >
                      {WEEKDAY_SHORT_LABELS[day]}
                      {full ? ' · full' : ''}
                    </Button>
                  );
                })}
              </div>
            </FormField>
            <p className="text-xs text-muted-foreground">
              {byHr
                ? 'Changes start tomorrow and show in the employee’s change history. Use the Roster page to override a specific day.'
                : canEditBoard
                  ? 'Weekly pick starts tomorrow. For different shifts on different days, open My roster and paint the month calendar (today and future).'
                  : 'Changes start tomorrow. HR can unlock day-by-day editing on My roster, or set specific days on the team roster board.'}
            </p>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <InfoRow label="Shift now" value={now.shift} />
            <InfoRow label="Off days now" value={now.off} />
            {next && data.upcoming ? (
              <div className="rounded-md border border-dashed px-3 py-2 sm:col-span-2">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  From {data.upcoming.effectiveFrom}
                </p>
                <p className="text-sm">
                  {next.shift} · Off: {next.off}
                </p>
              </div>
            ) : null}
            {!byHr && canEditBoard ? (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                HR opened day-by-day painting — use{' '}
                <Link
                  href="/dashboard/hr/my-roster"
                  className="font-medium text-primary underline-offset-2 hover:underline"
                >
                  My roster
                </Link>{' '}
                to set shifts per day (today and future).
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
