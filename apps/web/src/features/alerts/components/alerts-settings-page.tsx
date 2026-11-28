'use client';

import * as React from 'react';
import type {
  GlobalAlertAttachment,
  GlobalAlertAudienceOptions,
  GlobalAlertDismissMode,
  GlobalAlertKind,
  GlobalAlertLive,
  GlobalAlertTemplate,
  UserRole,
} from '@laam/types';
import { Bell, Megaphone } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { alertsApi } from '@/features/alerts/api/alerts-api';
import { AlertAudiencePicker } from '@/features/alerts/components/alert-audience-picker';
import { AlertCountdown, AlertTimerPicker } from '@/features/alerts/components/alert-clock';
import { AlertMessageEditor } from '@/features/alerts/components/alert-message-editor';
import { SavedAlertList } from '@/features/alerts/components/saved-alert-list';
import { cn } from '@/lib/utils';

const DISMISS_OPTIONS: { value: GlobalAlertDismissMode; label: string; hint: string }[] = [
  {
    value: 'self',
    label: 'Each person can close their own',
    hint: 'Closing it only hides it on that screen.',
  },
  {
    value: 'locked',
    label: 'Nobody can close it',
    hint: 'It stays until the timer ends, or you end it here.',
  },
  {
    value: 'publisher',
    label: 'Closing it removes it for everyone',
    hint: 'Only you can close it, and then it leaves every screen.',
  },
];

export function AlertsSettingsPage() {
  const [kind, setKind] = React.useState<GlobalAlertKind>('alert');
  const [title, setTitle] = React.useState('');
  const [bodyHtml, setBodyHtml] = React.useState('');
  const [textLength, setTextLength] = React.useState(0);
  const [dismissMode, setDismissMode] = React.useState<GlobalAlertDismissMode>('self');
  const [minutes, setMinutes] = React.useState(15);
  const [now, setNow] = React.useState(() => Date.now());
  const [attachments, setAttachments] = React.useState<GlobalAlertAttachment[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [openAlerts, setOpenAlerts] = React.useState<GlobalAlertLive[]>([]);
  const [templates, setTemplates] = React.useState<GlobalAlertTemplate[]>([]);
  const [saveName, setSaveName] = React.useState('');
  const [savingTemplate, setSavingTemplate] = React.useState(false);
  const [draftKey, setDraftKey] = React.useState(0);
  const [draftHtml, setDraftHtml] = React.useState('');
  const [options, setOptions] = React.useState<GlobalAlertAudienceOptions | null>(null);
  const [everyone, setEveryone] = React.useState(true);
  const [teamIds, setTeamIds] = React.useState<string[]>([]);
  const [roleIds, setRoleIds] = React.useState<string[]>([]);
  const [systemRoleIds, setSystemRoleIds] = React.useState<UserRole[]>([]);
  const [userIds, setUserIds] = React.useState<string[]>([]);

  const refreshOpen = React.useCallback(() => {
    void alertsApi.open().then(setOpenAlerts).catch(() => setOpenAlerts([]));
  }, []);

  const refreshTemplates = React.useCallback(() => {
    void alertsApi.templates().then(setTemplates).catch(() => setTemplates([]));
  }, []);

  React.useEffect(() => {
    refreshOpen();
    refreshTemplates();
    void alertsApi.audience().then(setOptions).catch(() => setOptions(null));
  }, [refreshOpen, refreshTemplates]);

  const ticking = openAlerts.some((alert) => alert.endsAt);
  React.useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  function audiencePayload() {
    return {
      everyone,
      teamIds: everyone ? [] : teamIds,
      roleIds: everyone ? [] : roleIds,
      systemRoles: everyone ? [] : systemRoleIds,
      userIds: everyone ? [] : userIds,
    };
  }

  function loadTemplate(template: GlobalAlertTemplate) {
    setKind(template.kind);
    setTitle(template.title);
    setBodyHtml(template.bodyHtml);
    setTextLength(template.bodyHtml.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().length);
    setDismissMode(template.dismissMode);
    setAttachments(template.attachments);
    setEveryone(template.audience.everyone);
    setTeamIds(template.audience.teamIds);
    setRoleIds(template.audience.roleIds);
    setSystemRoleIds(template.audience.systemRoles);
    setUserIds(template.audience.userIds);
    setSaveName(template.name);
    setDraftHtml(template.bodyHtml);
    setDraftKey((current) => current + 1);
  }

  function toggleAudience(group: 'team' | 'role' | 'system' | 'user', id: string) {
    const update = (current: string[]) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    if (group === 'team') setTeamIds(update);
    if (group === 'role') setRoleIds(update);
    if (group === 'system') setSystemRoleIds((current) => update(current) as UserRole[]);
    if (group === 'user') setUserIds(update);
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    if (attachments.length + list.length > 12) {
      toast.error('You can attach up to 12 files');
      return;
    }
    try {
      const uploaded = await Promise.all([...list].map((file) => alertsApi.upload(file)));
      setAttachments((current) => [...current, ...uploaded]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    }
  }

  async function publish() {
    if (!title.trim() || textLength < 1) {
      toast.error('Add a title and a message');
      return;
    }
    if (textLength > 5000) {
      toast.error('Message must be 5,000 characters or less');
      return;
    }
    const duration = Math.trunc(minutes);
    if (!Number.isFinite(duration) || duration < 0 || duration > 1440) {
      toast.error('Set the timer up to 24 hours');
      return;
    }
    if (!everyone && !teamIds.length && !roleIds.length && !systemRoleIds.length && !userIds.length) {
      toast.error('Pick at least one team, role, or person');
      return;
    }
    setSaving(true);
    try {
      await alertsApi.create({
        kind,
        title: title.trim(),
        bodyHtml,
        dismissMode,
        durationMinutes: duration,
        attachments,
        audience: audiencePayload(),
      });
      refreshOpen();
      toast.success(kind === 'notice' ? 'Notice is live' : 'Alert is live');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not publish');
    } finally {
      setSaving(false);
    }
  }

  async function saveForLater() {
    if (!saveName.trim()) {
      toast.error('Give this saved message a name');
      return;
    }
    if (!title.trim() || textLength < 1) {
      toast.error('Add a title and a message');
      return;
    }
    if (textLength > 5000) {
      toast.error('Message must be 5,000 characters or less');
      return;
    }
    if (!everyone && !teamIds.length && !roleIds.length && !systemRoleIds.length && !userIds.length) {
      toast.error('Pick at least one team, role, or person');
      return;
    }
    setSavingTemplate(true);
    try {
      await alertsApi.saveTemplate({
        name: saveName.trim(),
        kind,
        title: title.trim(),
        bodyHtml,
        dismissMode,
        attachments,
        audience: audiencePayload(),
      });
      setSaveName('');
      refreshTemplates();
      toast.success('Saved. Set a timer and run it whenever you need it.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save');
    } finally {
      setSavingTemplate(false);
    }
  }

  return (
    <PageShell
      title="Alerts"
      description="Send a maintenance update or an urgent message to the whole company, or only to chosen teams, roles, and people."
    >
      {openAlerts.length ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">On screen now</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {openAlerts.map((alert) => (
              <div key={alert.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                {alert.endsAt ? (
                  <AlertCountdown endsAt={alert.endsAt} now={now} size={88} />
                ) : (
                  <div className="flex size-[88px] shrink-0 items-center justify-center rounded-full border border-dashed text-[11px] text-muted-foreground">
                    No timer
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{alert.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {alert.kind === 'notice' ? 'Notice' : 'Alert'} · {alert.audienceLabel}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => {
                      void alertsApi
                        .end(alert.id)
                        .then(() => {
                          refreshOpen();
                          toast.success('Closed for everyone who could see it');
                        })
                        .catch((error: unknown) => {
                          toast.error(error instanceof Error ? error.message : 'Could not close it');
                        });
                    }}
                  >
                    End
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <SavedAlertList
        templates={templates}
        onChanged={() => {
          refreshOpen();
          refreshTemplates();
        }}
        onLoad={loadTemplate}
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">New message</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {([
              ['alert', 'Alert', Megaphone],
              ['notice', 'Notice', Bell],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm',
                  kind === value ? 'border-primary bg-primary/10 font-medium' : 'border-border hover:bg-muted/50',
                )}
                onClick={() => setKind(value)}
              >
                <Icon className="size-4" />
                {label}
              </button>
            ))}
          </div>

          <AlertAudiencePicker
            everyone={everyone}
            onEveryoneChange={setEveryone}
            teams={options?.teams ?? []}
            roles={options?.roles ?? []}
            systemRoles={options?.systemRoles ?? []}
            members={options?.members ?? []}
            teamIds={teamIds}
            roleIds={roleIds}
            systemRoleIds={systemRoleIds}
            userIds={userIds}
            onToggle={toggleAudience}
          />

          <FormField label="Title">
            <FormInput value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Maintenance break" />
          </FormField>

          <FormField label="Your message">
            <AlertMessageEditor
              key={draftKey}
              initialHtml={draftHtml}
              onChange={(html, length) => {
                setBodyHtml(html);
                setTextLength(length);
              }}
            />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Images">
              <FormInput
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => {
                  void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
            </FormField>
            <FormField label="Attachments">
              <FormInput
                type="file"
                multiple
                onChange={(event) => {
                  void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
            </FormField>
          </div>
          {attachments.length ? (
            <ul className="flex flex-wrap gap-2">
              {attachments.map((item) => (
                <li key={item.url} className="rounded-md border px-2 py-1 text-xs">
                  {item.name}
                  <button
                    type="button"
                    className="ml-2 text-destructive"
                    onClick={() => setAttachments((current) => current.filter((row) => row.url !== item.url))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Who can close it</legend>
            <div className="grid gap-2 md:grid-cols-3">
              {DISMISS_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'flex cursor-pointer flex-col gap-1 rounded-lg border px-3 py-2',
                    dismissMode === option.value ? 'border-primary bg-primary/5' : 'border-border/70',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="dismiss"
                      checked={dismissMode === option.value}
                      onChange={() => setDismissMode(option.value)}
                    />
                    <span className="text-sm font-medium">{option.label}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card className="xl:sticky xl:top-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Timer</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AlertTimerPicker minutes={minutes} onChange={setMinutes} />
          <FormField label="Save as">
            <FormInput
              value={saveName}
              placeholder="Maintenance break"
              onChange={(event) => setSaveName(event.target.value)}
            />
          </FormField>
          <div className="grid gap-2">
            <Button type="button" disabled={saving} onClick={() => void publish()}>
              {saving ? 'Publishing…' : 'Show now'}
            </Button>
            <Button type="button" variant="outline" disabled={savingTemplate} onClick={() => void saveForLater()}>
              {savingTemplate ? 'Saving…' : 'Save for later'}
            </Button>
          </div>
          <p className="text-center text-[11px] text-muted-foreground">
            {minutes > 0 ? 'The clock starts when you show it.' : 'It stays up until you end it.'}
          </p>
        </CardContent>
      </Card>
      </div>
    </PageShell>
  );
}
