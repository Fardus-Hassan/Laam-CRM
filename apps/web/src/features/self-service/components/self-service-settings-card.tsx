'use client';

import * as React from 'react';
import type {
  EmployeeSelfServiceSettings,
  SelfServiceFieldMode,
  SelfServiceFieldModes,
} from '@laam/types';
import {
  SELF_SERVICE_ALWAYS_LOCKED_LABELS,
  SELF_SERVICE_FIELD_LABELS,
  SELF_SERVICE_PROFILE_FIELDS,
} from '@laam/types';
import { Lock } from 'lucide-react';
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
  const [enabled, setEnabled] = React.useState(false);
  const [openFrom, setOpenFrom] = React.useState('');
  const [openUntil, setOpenUntil] = React.useState('');
  const [modes, setModes] = React.useState<SelfServiceFieldModes | null>(null);
  const [saving, setSaving] = React.useState(false);

  const apply = React.useCallback((next: EmployeeSelfServiceSettings) => {
    setSettings(next);
    setEnabled(next.enabled);
    setOpenFrom(next.openFrom ?? '');
    setOpenUntil(next.openUntil ?? '');
    setModes(next.fieldModes);
  }, []);

  React.useEffect(() => {
    selfServiceApi
      .getSettings()
      .then(apply)
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : 'Failed to load'),
      );
  }, [apply]);

  async function handleSave() {
    if (!modes) return;
    if (openFrom && openUntil && openUntil < openFrom) {
      toast.error('Open until must be on or after open from');
      return;
    }
    setSaving(true);
    try {
      const saved = await selfServiceApi.saveSettings({
        enabled,
        openFrom: openFrom || null,
        openUntil: openUntil || null,
        fieldModes: modes,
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
              {SELF_SERVICE_PROFILE_FIELDS.map((field) => (
                <div
                  key={field}
                  className="grid grid-cols-[1fr_minmax(0,14rem)] items-center gap-2 border-b px-3 py-1.5 last:border-b-0"
                >
                  <span className="text-sm">{SELF_SERVICE_FIELD_LABELS[field]}</span>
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
              ))}
            </div>

            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3" />
                Always HR only (employees can never edit):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SELF_SERVICE_ALWAYS_LOCKED_LABELS.map((label) => (
                  <Badge key={label} variant="outline" className="text-[10px] font-normal">
                    {label}
                  </Badge>
                ))}
              </div>
            </div>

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
