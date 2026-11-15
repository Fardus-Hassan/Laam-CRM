'use client';

import * as React from 'react';
import type {
  EmployeeSelfServiceSettings,
  SelfServiceFieldMode,
  SelfServiceFieldModes,
} from '@laam/types';
import {
  SELF_SERVICE_BANK_FIELDS,
  SELF_SERVICE_FIELD_LABELS,
  SELF_SERVICE_FIELD_RISKS,
  SELF_SERVICE_JOB_FIELDS,
  SELF_SERVICE_PERSONAL_FIELDS,
  SELF_SERVICE_ROSTER_FIELDS,
  WEEKDAY_SHORT_LABELS,
} from '@laam/types';
import { AlertTriangle, Lock } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { FIELD_MODE_LABELS } from '@/features/self-service/components/profile-change-shared';
import { cn } from '@/lib/utils';

const MODE_OPTIONS: Array<{ value: SelfServiceFieldMode; label: string }> = (
  Object.entries(FIELD_MODE_LABELS) as Array<[SelfServiceFieldMode, string]>
).map(([value, label]) => ({ value, label }));

export function SelfServiceSettingsCard({ canEdit }: { canEdit: boolean }) {
  const [settings, setSettings] = React.useState<EmployeeSelfServiceSettings | null>(
    null,
  );
  const [enabled, setEnabled] = React.useState(true);
  const [openFrom, setOpenFrom] = React.useState('');
  const [openUntil, setOpenUntil] = React.useState('');
  const [modes, setModes] = React.useState<SelfServiceFieldModes | null>(null);
  const [maxOffDays, setMaxOffDays] = React.useState('2');
  const [maxOffPerDay, setMaxOffPerDay] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const apply = React.useCallback((next: EmployeeSelfServiceSettings) => {
    setSettings(next);
    setEnabled(next.enabled);
    setOpenFrom(next.openFrom ?? '');
    setOpenUntil(next.openUntil ?? '');
    setModes(next.fieldModes);
    setMaxOffDays(String(next.maxOffDaysPerWeek));
    setMaxOffPerDay(next.maxOffPerDay == null ? '' : String(next.maxOffPerDay));
  }, []);

  React.useEffect(() => {
    selfServiceApi
      .getSettings()
      .then(apply)
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : 'Failed to load'),
      );
  }, [apply]);

  const usage = settings?.rosterUsage;
  const weeklyN = Number(maxOffDays);
  const perDayLimit = maxOffPerDay.trim() ? Number(maxOffPerDay) : null;
  const limitWarning = (() => {
    if (!usage) return null;
    const notes: string[] = [];
    if (Number.isInteger(weeklyN) && usage.mostOffDaysPicked > weeklyN) {
      notes.push(`someone already picked ${usage.mostOffDaysPicked} off days a week`);
    }
    if (
      perDayLimit != null &&
      Number.isInteger(perDayLimit) &&
      usage.busiestOffDay &&
      usage.busiestOffDay.count > perDayLimit
    ) {
      notes.push(
        `${usage.busiestOffDay.count} people are already off on ${WEEKDAY_SHORT_LABELS[usage.busiestOffDay.day]}`,
      );
    }
    if (!notes.length) return null;
    return `Below current picks: ${notes.join('; ')}. Existing picks stay; the new limit applies when they next change their off days.`;
  })();

  async function handleSave() {
    if (!modes) return;
    if (openFrom && openUntil && openUntil < openFrom) {
      toast.error('Open until must be on or after open from');
      return;
    }
    const offDaysN = Number(maxOffDays);
    if (!Number.isInteger(offDaysN) || offDaysN < 1 || offDaysN > 6) {
      toast.error('Off days per week must be 1 to 6');
      return;
    }
    const perDayN = maxOffPerDay.trim() ? Number(maxOffPerDay) : null;
    if (perDayN !== null && (!Number.isInteger(perDayN) || perDayN < 1)) {
      toast.error('People off per day must be 1 or more (or empty for no limit)');
      return;
    }
    setSaving(true);
    try {
      const saved = await selfServiceApi.saveSettings({
        enabled,
        openFrom: openFrom || null,
        openUntil: openUntil || null,
        fieldModes: modes,
        maxOffDaysPerWeek: offDaysN,
        maxOffPerDay: perDayN,
      });
      apply(saved);
      toast.success(
        saved.isOpenNow
          ? 'Saved — employees can edit their profile now'
          : 'Saved — profile editing is closed for employees',
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader
        className={cn(
          ORDER_SECTION_HEADER_CLASS,
          'flex-row flex-wrap items-center justify-between gap-2',
        )}
      >
        <div>
          <CardTitle className="text-sm">Employee profile self-service</CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Let employees update their own details from My profile. Fields you allow save
            immediately — no approval needed. Every change is kept in history, and employees
            are notified when you open editing.
          </p>
        </div>
        {settings ? (
          settings.isOpenNow ? (
            <Badge variant="success">Open now</Badge>
          ) : (
            <Badge variant="secondary">Closed</Badge>
          )
        ) : null}
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        {!modes ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <FormField label="Editing for all employees">
                <div className="inline-flex rounded-md border p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={enabled ? 'default' : 'ghost'}
                    disabled={!canEdit}
                    onClick={() => setEnabled(true)}
                  >
                    Open
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={!enabled ? 'default' : 'ghost'}
                    disabled={!canEdit}
                    onClick={() => setEnabled(false)}
                  >
                    Closed
                  </Button>
                </div>
              </FormField>
              <FormField label="Open from" hint="Optional">
                <Input
                  type="date"
                  value={openFrom}
                  disabled={!canEdit || !enabled}
                  onChange={(e) => setOpenFrom(e.target.value)}
                />
              </FormField>
              <FormField label="Open until" hint="Optional — closes automatically after">
                <Input
                  type="date"
                  value={openUntil}
                  min={openFrom || undefined}
                  disabled={!canEdit || !enabled}
                  onChange={(e) => setOpenUntil(e.target.value)}
                />
              </FormField>
              {openFrom || openUntil ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!canEdit}
                  onClick={() => {
                    setOpenFrom('');
                    setOpenUntil('');
                  }}
                >
                  Clear dates
                </Button>
              ) : null}
            </div>

            <div className="overflow-hidden rounded-md border">
              <div className="grid grid-cols-[1fr_minmax(0,14rem)] gap-2 border-b bg-muted/40 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <span>Field</span>
                <span>Employee access</span>
              </div>
              {(
                [
                  ['Personal details', SELF_SERVICE_PERSONAL_FIELDS],
                  ['Job & payroll — sensitive, locked until you open them', SELF_SERVICE_JOB_FIELDS],
                  [
                    'Bank / payment — salary sheet uses account number only',
                    SELF_SERVICE_BANK_FIELDS,
                  ],
                  [
                    'Roster — shift preference, weekly offs, and day-by-day board paint',
                    SELF_SERVICE_ROSTER_FIELDS,
                  ],
                ] as const
              ).map(([heading, fields]) => (
                <React.Fragment key={heading}>
                  <div className="flex items-center gap-1.5 border-b bg-muted/20 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
                    {fields === SELF_SERVICE_JOB_FIELDS ||
                    fields === SELF_SERVICE_BANK_FIELDS ? (
                      <Lock className="size-3" />
                    ) : null}
                    {heading}
                  </div>
                  {fields.map((field) => {
                    const risk = SELF_SERVICE_FIELD_RISKS[field];
                    const opened =
                      modes[field] !== 'locked' &&
                      (fields === SELF_SERVICE_JOB_FIELDS ||
                        fields === SELF_SERVICE_BANK_FIELDS);
                    return (
                      <div
                        key={field}
                        className="grid grid-cols-[1fr_minmax(0,14rem)] items-center gap-2 border-b px-3 py-1.5 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">{SELF_SERVICE_FIELD_LABELS[field]}</span>
                            {risk && opened ? (
                              <Badge
                                variant="secondary"
                                className="bg-amber-500/15 text-[10px] text-amber-800 dark:text-amber-200"
                              >
                                <AlertTriangle className="mr-1 size-3" />
                                Employee can change
                              </Badge>
                            ) : null}
                          </div>
                          {risk ? (
                            <p className="text-[11px] text-muted-foreground">{risk}</p>
                          ) : null}
                        </div>
                        {canEdit ? (
                          <FormSelect
                            value={modes[field]}
                            onChange={(v) =>
                              setModes((m) =>
                                m ? { ...m, [field]: v as SelfServiceFieldMode } : m,
                              )
                            }
                            options={MODE_OPTIONS}
                            placeholder="Select"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {FIELD_MODE_LABELS[modes[field]]}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <FormField label="Off days an employee can pick" hint="Per week, 1 to 6">
                <Input
                  type="number"
                  min={1}
                  max={6}
                  className="w-28"
                  value={maxOffDays}
                  disabled={!canEdit}
                  onChange={(e) => setMaxOffDays(e.target.value)}
                />
              </FormField>
              <FormField
                label="Max people off on the same day"
                hint="Empty = no limit. Full days can't be picked."
              >
                <Input
                  type="number"
                  min={1}
                  className="w-28"
                  placeholder="No limit"
                  value={maxOffPerDay}
                  disabled={!canEdit}
                  onChange={(e) => setMaxOffPerDay(e.target.value)}
                />
              </FormField>
            </div>
            {limitWarning ? (
              <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {limitWarning}
              </p>
            ) : null}

            {canEdit ? (
              <div className="flex justify-end">
                <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
                  {saving ? 'Saving…' : 'Save self-service settings'}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
