'use client';

import * as React from 'react';
import type { LeaveType, OrgHoliday } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { leaveApi } from '@/features/leave/api/leave-api';
import {
  LeaveEmptyState,
  LeaveSegmentedControl,
} from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

type SetupTab = 'types' | 'holidays';

export function LeaveSetupPage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [tab, setTab] = React.useState<SetupTab>('types');
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [holidays, setHolidays] = React.useState<OrgHoliday[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [daysPerYear, setDaysPerYear] = React.useState('10');
  const [holidayDate, setHolidayDate] = React.useState('');
  const [holidayName, setHolidayName] = React.useState('');
  const [editDays, setEditDays] = React.useState<Record<string, string>>({});
  const [editCarry, setEditCarry] = React.useState<Record<string, string>>({});
  const [editNames, setEditNames] = React.useState<Record<string, string>>({});
  const [holidayNames, setHolidayNames] = React.useState<Record<string, string>>({});
  const [holidayDates, setHolidayDates] = React.useState<Record<string, string>>({});
  const [carryForward, setCarryForward] = React.useState('0');
  const [lwpBasis, setLwpBasis] = React.useState<'basic' | 'gross'>('basic');

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [t, h, lwp] = await Promise.all([
        leaveApi.listTypes(),
        leaveApi.listHolidays(),
        leaveApi.getLwpSettings().catch(() => ({ lwpDeductionBase: 'basic' as const })),
      ]);
      setTypes(t);
      setHolidays(h);
      setLwpBasis(lwp.lwpDeductionBase === 'gross' ? 'gross' : 'basic');
      const days: Record<string, string> = {};
      const names: Record<string, string> = {};
      const carry: Record<string, string> = {};
      for (const row of t) {
        days[row.id] = String(row.daysPerYear);
        names[row.id] = row.name;
        carry[row.id] = String(row.maxCarryForwardDays ?? 0);
      }
      setEditDays(days);
      setEditNames(names);
      setEditCarry(carry);
      const hNames: Record<string, string> = {};
      const hDates: Record<string, string> = {};
      for (const row of h) {
        hNames[row.id] = row.name;
        hDates[row.id] = row.date;
      }
      setHolidayNames(hNames);
      setHolidayDates(hDates);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function addType() {
    try {
      await leaveApi.createType({
        name: name.trim(),
        code: code.trim().toLowerCase(),
        daysPerYear: Number(daysPerYear) || 0,
        maxCarryForwardDays: Number(carryForward) || 0,
      });
      toast.success('Leave type added');
      setName('');
      setCode('');
      setCarryForward('0');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed');
    }
  }

  async function saveTypeName(t: LeaveType) {
    const next = (editNames[t.id] ?? '').trim();
    if (!next || next === t.name) return;
    setBusyId(t.id);
    try {
      await leaveApi.updateType(t.id, { name: next });
      toast.success(`${t.name} renamed`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Rename failed');
    } finally {
      setBusyId(null);
    }
  }

  async function saveTypeCarry(t: LeaveType) {
    const next = Number(editCarry[t.id] ?? 0);
    if (!Number.isFinite(next) || next < 0 || next === t.maxCarryForwardDays) {
      return;
    }
    setBusyId(t.id);
    try {
      await leaveApi.updateType(t.id, { maxCarryForwardDays: next });
      toast.success(`${t.name} carry-forward updated`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function saveTypeDays(t: LeaveType) {
    const next = Number(editDays[t.id]);
    if (!Number.isFinite(next) || next < 0) {
      toast.error('Enter a valid days/year value');
      return;
    }
    if (next === t.daysPerYear) return;
    setBusyId(t.id);
    try {
      await leaveApi.updateType(t.id, { daysPerYear: next });
      toast.success(`${t.name} entitlement updated — balances synced`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function saveLwpBasis(next: 'basic' | 'gross') {
    setBusyId('lwp-basis');
    try {
      const saved = await leaveApi.updateLwpSettings({ lwpDeductionBase: next });
      setLwpBasis(saved.lwpDeductionBase);
      toast.success(
        saved.lwpDeductionBase === 'gross'
          ? 'LWP cut uses gross (basic + allowances)'
          : 'LWP cut uses basic salary',
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function toggleType(
    t: LeaveType,
    patch: { isActive?: boolean; isPaid?: boolean; employeeVisible?: boolean },
  ) {
    setBusyId(t.id);
    try {
      await leaveApi.updateType(t.id, patch);
      toast.success('Leave type updated');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function deleteType(t: LeaveType) {
    const ok = await confirm({
      title: `Delete “${t.name}”?`,
      description:
        'This permanently removes the leave type and its balances. Existing leave requests block delete — deactivate those types instead.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setBusyId(t.id);
    try {
      await leaveApi.deleteType(t.id);
      toast.success(`${t.name} deleted`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  }

  async function saveHoliday(h: OrgHoliday) {
    const nextName = (holidayNames[h.id] ?? h.name).trim();
    const nextDate = holidayDates[h.id] ?? h.date;
    if (!nextName || !nextDate) {
      toast.error('Date and name are required');
      return;
    }
    if (nextName === h.name && nextDate === h.date) return;
    setBusyId(h.id);
    try {
      await leaveApi.updateHoliday(h.id, { name: nextName, date: nextDate });
      toast.success('Holiday updated');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
      setHolidayNames((prev) => ({ ...prev, [h.id]: h.name }));
      setHolidayDates((prev) => ({ ...prev, [h.id]: h.date }));
    } finally {
      setBusyId(null);
    }
  }

  async function addHoliday() {
    try {
      await leaveApi.createHoliday({
        date: holidayDate,
        name: holidayName.trim(),
      });
      toast.success('Holiday added');
      setHolidayDate('');
      setHolidayName('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed');
    }
  }

  const sortedHolidays = [...holidays].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  return (
    <>
    <PageShell
      title="Leave & holidays"
      description="Configure leave types and company holidays for attendance."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Leave & holidays' },
      ]}
    >
      <div className={cn(ORDER_PAGE_GAP)}>
        <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          Floor staff without CRM login can apply leave at{' '}
          <code className="rounded bg-muted px-1 py-0.5">
            /leave-kiosk/&lt;tenant-slug&gt;
          </code>{' '}
          using device PIN (e.g. <code className="rounded bg-muted px-1">/leave-kiosk/laam</code>
          ).
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LeaveSegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: 'types', label: 'Leave types', count: types.length },
              {
                value: 'holidays',
                label: 'Holidays',
                count: holidays.length,
              },
            ]}
          />
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : tab === 'types' ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Types</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {types.length === 0 ? (
                  <LeaveEmptyState title="No leave types yet" />
                ) : (
                  types.map((t) => (
                    <div
                      key={t.id}
                      className={cn(
                        'rounded-lg border px-3 py-3',
                        !t.isActive && 'opacity-60',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              className="h-8 max-w-[220px]"
                              value={editNames[t.id] ?? t.name}
                              disabled={busyId === t.id}
                              onChange={(e) =>
                                setEditNames((prev) => ({
                                  ...prev,
                                  [t.id]: e.target.value,
                                }))
                              }
                              onBlur={() => void saveTypeName(t)}
                            />
                            <Badge variant="secondary" className="text-[10px]">
                              {t.code}
                            </Badge>
                            {!t.isActive ? (
                              <Badge variant="secondary" className="text-[10px]">
                                Off
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Changing days/year syncs all employee balances.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Input
                            className="h-8 w-[4.5rem]"
                            type="number"
                            min={0}
                            title="Days / year"
                            value={editDays[t.id] ?? String(t.daysPerYear)}
                            disabled={busyId === t.id}
                            onChange={(e) =>
                              setEditDays((prev) => ({
                                ...prev,
                                [t.id]: e.target.value,
                              }))
                            }
                            onBlur={() => void saveTypeDays(t)}
                          />
                          <Input
                            className="h-8 w-[4.5rem]"
                            type="number"
                            min={0}
                            title="Max carry-forward"
                            value={
                              editCarry[t.id] ??
                              String(t.maxCarryForwardDays ?? 0)
                            }
                            disabled={busyId === t.id}
                            onChange={(e) =>
                              setEditCarry((prev) => ({
                                ...prev,
                                [t.id]: e.target.value,
                              }))
                            }
                            onBlur={() => void saveTypeCarry(t)}
                          />
                          <span className="text-[11px] text-muted-foreground">
                            days | carry
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === t.id}
                          onClick={() => void toggleType(t, { isPaid: !t.isPaid })}
                        >
                          {t.isPaid ? 'Paid' : 'Unpaid'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === t.id}
                          onClick={() =>
                            void toggleType(t, {
                              employeeVisible: !t.employeeVisible,
                            })
                          }
                        >
                          {t.employeeVisible ? 'Visible to staff' : 'HR only'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === t.id}
                          onClick={() =>
                            void toggleType(t, { isActive: !t.isActive })
                          }
                        >
                          {t.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={busyId === t.id}
                          onClick={() => void deleteType(t)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <div className="space-y-4">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">LWP salary cut</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  When leave is Leave Without Pay (or split includes LWP), payroll
                  deducts day-rate × unpaid days from:
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={lwpBasis === 'basic' ? 'default' : 'outline'}
                    disabled={busyId === 'lwp-basis'}
                    onClick={() => void saveLwpBasis('basic')}
                  >
                    Basic
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={lwpBasis === 'gross' ? 'default' : 'outline'}
                    disabled={busyId === 'lwp-basis'}
                    onClick={() => void saveLwpBasis('gross')}
                  >
                    Gross
                  </Button>
                </div>
              </CardContent>
            </Card>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Add leave type</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <FormField label="Name">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Casual"
                  />
                </FormField>
                <FormField label="Code">
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="casual"
                  />
                </FormField>
                <FormField label="Days per year">
                  <Input
                    type="number"
                    min={0}
                    value={daysPerYear}
                    onChange={(e) => setDaysPerYear(e.target.value)}
                  />
                </FormField>
                <FormField label="Max carry-forward">
                  <Input
                    type="number"
                    min={0}
                    value={carryForward}
                    onChange={(e) => setCarryForward(e.target.value)}
                  />
                </FormField>
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={!name.trim() || !code.trim()}
                  onClick={() => void addType()}
                >
                  Add type
                </Button>
              </CardContent>
            </Card>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">
                  Holidays ({sortedHolidays.length})
                </CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                {sortedHolidays.length === 0 ? (
                  <LeaveEmptyState
                    title="No holidays"
                    description="Add company holidays so attendance and leave skip those days."
                  />
                ) : (
                  sortedHolidays.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2.5"
                    >
                      <Input
                        type="date"
                        className="h-8 w-[10.5rem]"
                        value={holidayDates[h.id] ?? h.date}
                        disabled={busyId === h.id}
                        onChange={(e) =>
                          setHolidayDates((prev) => ({
                            ...prev,
                            [h.id]: e.target.value,
                          }))
                        }
                        onBlur={() => void saveHoliday(h)}
                      />
                      <Input
                        className="h-8 min-w-0 flex-1"
                        value={holidayNames[h.id] ?? h.name}
                        disabled={busyId === h.id}
                        onChange={(e) =>
                          setHolidayNames((prev) => ({
                            ...prev,
                            [h.id]: e.target.value,
                          }))
                        }
                        onBlur={() => void saveHoliday(h)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === h.id}
                        onClick={() => {
                          void (async () => {
                            const ok = await confirm({
                              title: `Remove “${h.name}”?`,
                              description:
                                'This holiday will be deleted from the calendar.',
                              confirmLabel: 'Remove',
                              destructive: true,
                            });
                            if (!ok) return;
                            try {
                              await leaveApi.deleteHoliday(h.id);
                              toast.success('Holiday removed');
                              await refresh();
                            } catch (e) {
                              toast.error(
                                e instanceof Error
                                  ? e.message
                                  : 'Delete failed',
                              );
                            }
                          })();
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <CardTitle className="text-sm">Add holiday</CardTitle>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <FormField label="Date">
                  <Input
                    type="date"
                    value={holidayDate}
                    onChange={(e) => setHolidayDate(e.target.value)}
                  />
                </FormField>
                <FormField label="Name">
                  <Input
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    placeholder="Eid, Victory Day…"
                  />
                </FormField>
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={!holidayDate || !holidayName.trim()}
                  onClick={() => void addHoliday()}
                >
                  Add holiday
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </PageShell>
    {confirmDialog}
    </>
  );
}
