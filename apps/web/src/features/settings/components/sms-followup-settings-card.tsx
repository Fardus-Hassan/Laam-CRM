'use client';

import * as React from 'react';
import type { SmsFollowupRule } from '@laam/types';
import { Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSelect } from '@/components/form/form-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { orderStatusConfigApi } from '@/features/orders/api/order-status-config-api';
import { smsSettingsApi } from '@/features/settings/api/sms-settings-api';
import { cn } from '@/lib/utils';

type DraftRule = {
  key: string;
  id?: string;
  statusSlug: string;
  daysAfter: string;
  message: string;
  enabled: boolean;
};

function hourLabel(hour: number): string {
  const suffix = hour < 12 ? 'AM' : 'PM';
  const clock = hour % 12 === 0 ? 12 : hour % 12;
  return `${clock}:00 ${suffix}`;
}

const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  value: String(hour),
  label: hourLabel(hour),
}));

function draftFromRule(rule: SmsFollowupRule): DraftRule {
  return {
    key: rule.id,
    id: rule.id,
    statusSlug: rule.statusSlug,
    daysAfter: String(rule.daysAfter),
    message: rule.message,
    enabled: rule.enabled,
  };
}

export function SmsFollowupSettingsCard({
  gatewayEnabled,
}: {
  gatewayEnabled: boolean;
}) {
  const [enabled, setEnabled] = React.useState(false);
  const [sendHour, setSendHour] = React.useState('10');
  const [rules, setRules] = React.useState<DraftRule[]>([]);
  const [statuses, setStatuses] = React.useState<Array<{ value: string; label: string }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([smsSettingsApi.getFollowups(), orderStatusConfigApi.list()])
      .then(([settings, statusRows]) => {
        if (cancelled) return;
        setEnabled(settings.enabled);
        setSendHour(String(settings.sendHour));
        setRules(settings.rules.map(draftFromRule));
        setStatuses(
          statusRows.map((status) => ({
            value: status.slug,
            label: status.label,
          })),
        );
      })
      .catch((error) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : 'Failed to load delayed SMS');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateRule(key: string, patch: Partial<DraftRule>) {
    setRules((prev) => prev.map((rule) => (rule.key === key ? { ...rule, ...patch } : rule)));
  }

  function addRule() {
    if (rules.length >= 30) {
      toast.error('You can save up to 30 delayed SMS rules.');
      return;
    }
    const statusSlug = statuses.find((status) => status.value === 'delivered')?.value
      ?? statuses[0]?.value
      ?? 'delivered';
    setRules((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}`,
        statusSlug,
        daysAfter: '15',
        message: '',
        enabled: true,
      },
    ]);
  }

  async function handleSave() {
    const parsed = rules.map((rule) => ({
      id: rule.id,
      statusSlug: rule.statusSlug,
      daysAfter: Number(rule.daysAfter),
      message: rule.message.trim(),
      enabled: rule.enabled,
    }));
    if (parsed.some((rule) => !rule.statusSlug || !Number.isInteger(rule.daysAfter))) {
      toast.error('Each rule needs a status and a whole number of days.');
      return;
    }
    if (parsed.some((rule) => rule.daysAfter < 0 || rule.daysAfter > 365)) {
      toast.error('Days after must be between 0 and 365.');
      return;
    }
    if (parsed.some((rule) => !rule.message || rule.message.length > 1000)) {
      toast.error('Each message must be between 1 and 1000 characters.');
      return;
    }
    if (parsed.length > 30) {
      toast.error('You can save up to 30 delayed SMS rules.');
      return;
    }
    const seen = new Set<string>();
    for (const rule of parsed) {
      const key = `${rule.statusSlug}:${rule.daysAfter}`;
      if (seen.has(key)) {
        toast.error('Two rules cannot use the same status and day count.');
        return;
      }
      seen.add(key);
    }
    setSaving(true);
    try {
      const saved = await smsSettingsApi.saveFollowups({
        enabled,
        sendHour: Number(sendHour),
        rules: parsed,
      });
      setEnabled(saved.enabled);
      setSendHour(String(saved.sendHour));
      setRules(saved.rules.map(draftFromRule));
      toast.success('Delayed SMS saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save delayed SMS');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Delayed SMS</CardTitle>
      </CardHeader>
      <CardContent className={cn('space-y-3', ORDER_SECTION_BODY_CLASS)}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
              />
              Enable delayed SMS
            </label>
            <FormField
              label="Send time"
              hint="Bangladesh time. If the server is off at that hour, the text still goes out the next day, once."
            >
              <FormSelect
                value={sendHour}
                onChange={setSendHour}
                options={HOURS}
                className="w-40"
              />
            </FormField>
            {!gatewayEnabled ? (
              <p className="text-sm text-destructive">
                Turn on the SMS gateway above and save it, or these rules will not send.
              </p>
            ) : null}
            <div className="space-y-3">
              {rules.map((rule) => (
                <div
                  key={rule.key}
                  className="grid gap-2 rounded-md border border-border/70 p-2 md:grid-cols-[11rem_6rem_1fr_auto_auto] md:items-start"
                >
                  <FormField label="After status">
                    <FormSelect
                      value={rule.statusSlug}
                      onChange={(statusSlug) => updateRule(rule.key, { statusSlug })}
                      options={
                        statuses.some((status) => status.value === rule.statusSlug)
                          ? statuses
                          : [{ value: rule.statusSlug, label: rule.statusSlug }, ...statuses]
                      }
                    />
                  </FormField>
                  <FormField label="Days after">
                    <FormInput
                      type="number"
                      min={0}
                      max={365}
                      value={rule.daysAfter}
                      onChange={(event) => updateRule(rule.key, { daysAfter: event.target.value })}
                    />
                  </FormField>
                  <FormField
                    label="Message"
                    hint={`${rule.message.trim().length}/1000 · {customer_name} {invoice_id} {business_name} {courier_tracking}`}
                  >
                    <FormTextarea
                      rows={3}
                      maxLength={1000}
                      value={rule.message}
                      onChange={(event) => updateRule(rule.key, { message: event.target.value })}
                    />
                  </FormField>
                  <FormField label="Status">
                    <FormSelect
                      value={rule.enabled ? 'enabled' : 'disabled'}
                      onChange={(value) => updateRule(rule.key, { enabled: value === 'enabled' })}
                      options={[
                        { value: 'enabled', label: 'Enabled' },
                        { value: 'disabled', label: 'Disabled' },
                      ]}
                      className="w-32"
                    />
                  </FormField>
                  <div className="pt-6">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove rule"
                      onClick={() => setRules((prev) => prev.filter((item) => item.key !== rule.key))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              An order Delivered on 11 Aug with a 30-day rule is texted on 10 Sep, around the send
              time. The customer gets each rule once for that status change. Leaving the status
              cancels a text that has not gone out yet.
            </p>
            <Can permission="settings.manage">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={addRule}>
                  <Plus className="size-4" />
                  Add rule
                </Button>
                <Button type="button" disabled={saving} onClick={() => void handleSave()}>
                  <Save className="size-4" />
                  {saving ? 'Saving…' : 'Save delayed SMS'}
                </Button>
              </div>
            </Can>
          </>
        )}
      </CardContent>
    </Card>
  );
}
