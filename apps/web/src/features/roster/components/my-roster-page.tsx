'use client';

import * as React from 'react';
import Link from 'next/link';
import type { RosterAssignment, ShiftTemplate } from '@laam/types';
import {
  CalendarDays,
  Lock,
  Moon,
  RefreshCw,
  Sunrise,
  Timer,
} from 'lucide-react';
import { toast } from 'sonner';

import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  formatHmAmPm,
  monthRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rosterApi } from '@/features/roster/api/roster-api';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Default BD weekend (Fri=5, Sat=6) — matches attendance/roster board. */
const WEEKEND_DAYS = new Set([5, 6]);

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function eachYmd(from: string, to: string): string[] {
  const out: string[] = [];
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const d = new Date(t);
    out.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    );
  }
  return out;
}

function utcWeekday(ymd: string): number {
  return new Date(`${ymd}T12:00:00.000Z`).getUTCDay();
}

function dayNum(ymd: string): string {
  return ymd.slice(8);
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function shiftLabel(a: RosterAssignment | undefined): string {
  if (!a) return 'Unassigned';
  if (a.isOff) return 'Off';
  return (
    a.shiftTemplateName ||
    a.shiftTemplateCode ||
    (a.source === 'employee' ? 'Office hours' : 'Custom')
  );
}

function hoursLabel(a: RosterAssignment | undefined): string | null {
  if (!a || a.isOff) return null;
  if (a.effectiveStartTime && a.effectiveEndTime) {
    return `${formatHmAmPm(a.effectiveStartTime)} – ${formatHmAmPm(a.effectiveEndTime)}`;
  }
  return null;
}

function isHrPainted(a: RosterAssignment | undefined): boolean {
  return Boolean(a && a.source !== 'employee' && !a.id.startsWith('pref:'));
}

type DayDialogState = {
  date: string;
  assignment?: RosterAssignment;
};

export function MyRosterPage() {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [rows, setRows] = React.useState<RosterAssignment[]>([]);
  const [templates, setTemplates] = React.useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selfOpen, setSelfOpen] = React.useState(false);
  const [boardUnlocked, setBoardUnlocked] = React.useState(false);
  const [dayDialog, setDayDialog] = React.useState<DayDialogState | null>(null);
  const [pick, setPick] = React.useState('');
  const [savingDay, setSavingDay] = React.useState(false);
  const { from, to } = monthRange(yearMonth);
  const today = todayInTimeZone();
  const monthDays = React.useMemo(() => eachYmd(from, to), [from, to]);
  const canEditBoard = selfOpen && boardUnlocked;

  const byDate = React.useMemo(() => {
    const map = new Map<string, RosterAssignment>();
    for (const r of rows) map.set(r.date, r);
    return map;
  }, [rows]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [data, me] = await Promise.all([
        rosterApi.myAssignments(from, to),
        selfServiceApi.me(),
      ]);
      setRows(data);
      setSelfOpen(me.settings.isOpenNow);
      setBoardUnlocked(me.settings.fieldModes.rosterBoard === 'direct');
      if (me.settings.isOpenNow && me.settings.fieldModes.rosterBoard === 'direct') {
        setTemplates(await rosterApi.myActiveTemplates());
      } else {
        setTemplates([]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load my roster');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const stats = React.useMemo(() => {
    let duty = 0;
    let off = 0;
    for (const r of rows) {
      if (r.isOff) off += 1;
      else duty += 1;
    }
    const unassigned = Math.max(0, monthDays.length - rows.length);
    return { duty, off, unassigned, total: monthDays.length };
  }, [rows, monthDays.length]);

  const todayAssignment = byDate.get(today);
  const upcoming = React.useMemo(() => {
    const out: Array<{ date: string; a?: RosterAssignment }> = [];
    for (let i = 0; i < 7; i += 1) {
      const d = addDays(today, i);
      if (d < from || d > to) continue;
      out.push({ date: d, a: byDate.get(d) });
    }
    return out;
  }, [today, from, to, byDate]);

  const leadingBlanks = utcWeekday(from);
  const calendarCells: Array<string | null> = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...monthDays,
  ];

  function openDay(date: string, assignment?: RosterAssignment) {
    if (!canEditBoard || date < today) return;
    if (isHrPainted(assignment)) {
      toast.message('HR set this day — ask HR to change it');
      return;
    }
    const current =
      assignment && !assignment.id.startsWith('pref:')
        ? assignment.isOff
          ? '__off__'
          : assignment.shiftTemplateId || ''
        : '';
    setPick(current);
    setDayDialog({ date, assignment });
  }

  async function applyDayChoice(mode: 'shift' | 'off' | 'clear') {
    if (!dayDialog) return;
    const { date } = dayDialog;
    setSavingDay(true);
    try {
      if (mode === 'clear') {
        await rosterApi.deleteMyDay(date);
        toast.success('Cleared — falls back to your profile pick or office hours');
      } else if (mode === 'off') {
        await rosterApi.upsertMyDay({ date, isOff: true });
        toast.success('Marked off');
      } else {
        if (!pick) {
          toast.error('Pick a shift');
          return;
        }
        await rosterApi.upsertMyDay({
          date,
          shiftTemplateId: pick,
          isOff: false,
        });
        toast.success('Shift saved');
      }
      setDayDialog(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSavingDay(false);
    }
  }

  return (
    <PageShell
      title="My roster"
      description={
        canEditBoard
          ? 'Your scheduled shifts for the month. Click a day (today or later) to paint a shift, mark off, or clear.'
          : 'Your scheduled shifts for the month. Pick your own shift and weekly off days from My profile — they fill in here from the next day.'
      }
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'My roster' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <Card className={ORDER_CARD_CLASS}>
          <CardContent
            className={cn(
              ORDER_SECTION_BODY_CLASS,
              'flex flex-wrap items-end justify-between gap-2 py-3',
            )}
          >
            <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
            <div className="flex flex-wrap items-center gap-2">
              {!canEditBoard ? (
                <Badge variant="outline" className="gap-1 text-[10px] font-normal">
                  <Lock className="size-3" />
                  {!selfOpen
                    ? 'Self-service closed'
                    : 'Day edit locked by HR'}
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px] font-normal">
                  Day edit open
                </Badge>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void refresh()}
                disabled={loading}
              >
                <RefreshCw
                  className={cn('size-3.5', loading && 'animate-spin')}
                />
                Refresh
              </Button>
              <Button type="button" variant="ghost" size="sm" asChild>
                <Link href="/dashboard/hr/roster">Team roster</Link>
              </Button>
              <Button type="button" variant="ghost" size="sm" asChild>
                <Link href="/dashboard/hr/my-profile">My profile</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                {
                  label: 'Duty days',
                  value: stats.duty,
                  hint: 'Shifts this month',
                  icon: Sunrise,
                  tone: 'text-emerald-700 dark:text-emerald-300',
                },
                {
                  label: 'Off days',
                  value: stats.off,
                  hint: 'Rostered off',
                  icon: Moon,
                  tone: 'text-slate-600 dark:text-slate-300',
                },
                {
                  label: 'Unassigned',
                  value: stats.unassigned,
                  hint: 'No roster cell yet',
                  icon: CalendarDays,
                  tone: 'text-amber-700 dark:text-amber-300',
                },
                {
                  label: 'Today',
                  value: todayAssignment
                    ? todayAssignment.isOff
                      ? 'Off'
                      : shiftLabel(todayAssignment)
                    : '—',
                  hint: hoursLabel(todayAssignment) || 'No shift painted',
                  icon: Timer,
                  tone: 'text-[var(--brand-primary,#127a3b)]',
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-border/80 bg-muted/20 px-3 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {m.label}
                    </p>
                    <m.icon className={cn('size-3.5 opacity-70', m.tone)} />
                  </div>
                  <p
                    className={cn(
                      'mt-1.5 truncate text-xl font-semibold tracking-tight tabular-nums',
                      m.tone,
                    )}
                  >
                    {m.value}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-muted-foreground">
                    {m.hint}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Month calendar</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {canEditBoard
                      ? 'Click today or a future day to edit · grey = off · dashed = unassigned'
                      : 'Color = shift · grey = off · dashed = unassigned'}
                  </p>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-muted-foreground">
                    {WEEKDAY_HEADERS.map((d) => (
                      <div key={d} className="py-1">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {calendarCells.map((ymd, idx) => {
                      if (!ymd) {
                        return (
                          <div
                            key={`pad-${idx}`}
                            className="min-h-[72px] rounded-lg"
                          />
                        );
                      }
                      const a = byDate.get(ymd);
                      const isToday = ymd === today;
                      const weekend = WEEKEND_DAYS.has(utcWeekday(ymd));
                      const hours = hoursLabel(a);
                      const past = ymd < today;
                      const hrLocked = isHrPainted(a);
                      const editable =
                        canEditBoard && !past && !hrLocked;
                      const cellTitle = a
                        ? `${formatDate(ymd)} · ${shiftLabel(a)}${hours ? ` · ${hours}` : ''}${a.note ? ` · ${a.note}` : ''}${hrLocked ? ' · HR' : ''}`
                        : `${formatDate(ymd)} · Unassigned`;
                      return (
                        <button
                          key={ymd}
                          type="button"
                          title={cellTitle}
                          disabled={!editable}
                          onClick={() => openDay(ymd, a)}
                          className={cn(
                            'flex min-h-[72px] flex-col rounded-lg border px-1.5 py-1.5 text-left transition-colors',
                            weekend && !a && 'bg-muted/30',
                            !a && 'border-dashed border-border/70',
                            a?.isOff &&
                              'border-slate-300/80 bg-slate-500/10 dark:border-slate-600',
                            a &&
                              !a.isOff &&
                              'border-transparent text-white shadow-sm',
                            isToday && 'ring-2 ring-[var(--brand-primary,#127a3b)]/50',
                            editable &&
                              'cursor-pointer hover:ring-2 hover:ring-primary/30',
                            !editable && 'cursor-default',
                            past && 'opacity-75',
                          )}
                          style={
                            a && !a.isOff
                              ? {
                                  backgroundColor: a.shiftColor || '#0F766E',
                                }
                              : undefined
                          }
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={cn(
                                'text-[11px] font-semibold tabular-nums',
                                a && !a.isOff
                                  ? 'text-white/95'
                                  : 'text-foreground',
                              )}
                            >
                              {dayNum(ymd)}
                            </span>
                            {hrLocked ? (
                              <span className="rounded bg-black/15 px-1 text-[8px] font-medium uppercase text-white/90">
                                HR
                              </span>
                            ) : isToday ? (
                              <span
                                className={cn(
                                  'rounded px-1 text-[9px] font-medium uppercase',
                                  a && !a.isOff
                                    ? 'bg-white/20 text-white'
                                    : 'bg-primary/15 text-primary',
                                )}
                              >
                                Now
                              </span>
                            ) : null}
                          </div>
                          <p
                            className={cn(
                              'mt-auto truncate text-[10px] font-medium leading-tight',
                              a && !a.isOff
                                ? 'text-white/95'
                                : a?.isOff
                                  ? 'text-muted-foreground'
                                  : 'text-muted-foreground/80',
                            )}
                          >
                            {a ? shiftLabel(a) : '—'}
                          </p>
                          {hours ? (
                            <p
                              className={cn(
                                'truncate text-[9px] leading-tight',
                                a && !a.isOff
                                  ? 'text-white/75'
                                  : 'text-muted-foreground',
                              )}
                            >
                              {hours}
                            </p>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">Next 7 days</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    From today within this month
                  </p>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS)}>
                  {upcoming.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No days left in this month from today.
                    </p>
                  ) : (
                    <ul className="divide-y rounded-xl border border-border/80">
                      {upcoming.map(({ date, a }) => (
                        <li
                          key={date}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2.5',
                            date === today && 'bg-primary/5',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium tabular-nums">
                              {formatDate(date)}
                              {date === today ? (
                                <span className="ml-1.5 text-[10px] font-normal text-primary">
                                  Today
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {a
                                ? `${shiftLabel(a)}${a.note ? ` · ${a.note}` : ''}`
                                : 'Not painted yet'}
                            </p>
                          </div>
                          {a?.isOff ? (
                            <Badge variant="secondary">Off</Badge>
                          ) : a ? (
                            <Badge
                              variant="secondary"
                              className="max-w-[140px] shrink-0 gap-1.5 truncate"
                            >
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: a.shiftColor || '#64748b',
                                }}
                              />
                              <span className="truncate">
                                {hoursLabel(a) || 'Duty'}
                              </span>
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              —
                            </Badge>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {rows.length === 0 ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      No roster assignments yet. Ask HR to paint your shifts, set
                      your weekly pick on My profile, or link your CRM user to an
                      attendance employee.
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>

      <Dialog
        open={dayDialog != null}
        onOpenChange={(open) => !open && setDayDialog(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Edit {dayDialog?.date ? formatDate(dayDialog.date) : ''}
            </DialogTitle>
            <DialogDescription>
              Pick a shift, mark off, or clear to use your profile / office
              default. Past days and HR-painted cells cannot be changed here.
            </DialogDescription>
          </DialogHeader>
          <FormSelect
            value={pick}
            onChange={setPick}
            options={[
              { value: '', label: '— Pick a shift —' },
              ...templates.map((t) => ({
                value: t.id,
                label: `${t.name} (${formatHmAmPm(t.startTime)} – ${formatHmAmPm(t.endTime)})`,
              })),
            ]}
          />
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button
              type="button"
              disabled={savingDay || !pick}
              onClick={() => void applyDayChoice('shift')}
            >
              Save shift
            </Button>
            <div className="flex w-full flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                disabled={savingDay}
                onClick={() => void applyDayChoice('off')}
              >
                Mark off
              </Button>
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={savingDay}
                onClick={() => void applyDayChoice('clear')}
              >
                Clear day
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}