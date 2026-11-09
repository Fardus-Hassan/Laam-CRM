'use client';

import * as React from 'react';
import type { ClickToCallSettings } from '@laam/types';
import { Phone, RefreshCw, Save } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { clickToCallApi } from '@/features/orders/api/click-to-call-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

const DEFAULT_CLICK =
  'https://s33.ihelpbd.com/laam_call_api/click_to_call.php';
const DEFAULT_HANGUP =
  'https://s33.ihelpbd.com/laam_call_api/call_hangup.php';

export function ClickToCallSettingsPage() {
  const [settings, setSettings] = React.useState<ClickToCallSettings | null>(
    null,
  );
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [savingMine, setSavingMine] = React.useState(false);

  const [enabled, setEnabled] = React.useState(false);
  const [clickToCallUrl, setClickToCallUrl] = React.useState(DEFAULT_CLICK);
  const [hangupUrl, setHangupUrl] = React.useState(DEFAULT_HANGUP);
  const [agentEmail, setAgentEmail] = React.useState('');
  const [authorization, setAuthorization] = React.useState('');
  const [myDialerAgentEmail, setMyDialerAgentEmail] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;
    void clickToCallApi
      .getSettings()
      .then((s) => {
        if (cancelled) return;
        setSettings(s);
        setEnabled(s.enabled);
        if (s.clickToCallUrlMasked) setClickToCallUrl(s.clickToCallUrlMasked);
        if (s.hangupUrlMasked) setHangupUrl(s.hangupUrlMasked);
        if (s.agentEmailMasked) setAgentEmail(s.agentEmailMasked);
        setMyDialerAgentEmail(s.myDialerAgentEmail ?? '');
      })
      .catch((error) => {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Failed to load click-to-call settings',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSaveMine() {
    setSavingMine(true);
    try {
      const next = await clickToCallApi.updateMyAgentEmail({
        dialerAgentEmail: myDialerAgentEmail.trim(),
      });
      setSettings(next);
      setMyDialerAgentEmail(next.myDialerAgentEmail ?? '');
      toast.success('Your dialer agent email saved');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to save your agent email',
      );
    } finally {
      setSavingMine(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const urlMasked =
        clickToCallUrl.includes('…') || hangupUrl.includes('…');
      const emailMasked = agentEmail.includes('***');
      const payload: Parameters<typeof clickToCallApi.upsertSettings>[0] = {
        enabled,
      };
      if (!urlMasked) {
        payload.clickToCallUrl = clickToCallUrl.trim();
        payload.hangupUrl = hangupUrl.trim();
      }
      if (!emailMasked && agentEmail.trim()) {
        payload.agentEmail = agentEmail.trim();
      }
      if (authorization.trim()) {
        payload.authorization = authorization.trim();
      }
      if (!settings?.hasCredentials && !authorization.trim()) {
        toast.error('Authorization header is required for first save');
        return;
      }

      const next = await clickToCallApi.upsertSettings(payload);
      setSettings(next);
      setEnabled(next.enabled);
      setMyDialerAgentEmail(next.myDialerAgentEmail ?? '');
      setAuthorization('');
      toast.success('Click-to-call settings saved');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to save settings',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    setSaving(true);
    try {
      const next = await clickToCallApi.disconnect();
      setSettings(next);
      setEnabled(false);
      setAuthorization('');
      setAgentEmail('');
      setClickToCallUrl(DEFAULT_CLICK);
      setHangupUrl(DEFAULT_HANGUP);
      toast.success('Click-to-call disconnected');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to disconnect',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell
      title="Click to call"
      description="Each logged-in agent calls from their own dialer email. Softphone must be logged in as that agent."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Integrations', href: '/dashboard/settings/integrations' },
        { label: 'Click to call' },
      ]}
    >
      <div className={cn(ORDER_PAGE_GAP, 'max-w-2xl')}>
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Phone className="size-4" />
              My dialer agent
            </CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <>
                <FormField
                  label="My dialer agent email"
                  hint="When you click Call on an order, this email is sent to iHelpBD. Softphone login must match."
                >
                  <FormInput
                    type="email"
                    value={myDialerAgentEmail}
                    onChange={(e) => setMyDialerAgentEmail(e.target.value)}
                    placeholder="you@ihelpbd.com"
                  />
                </FormField>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingMine}
                  onClick={() => void handleSaveMine()}
                >
                  {savingMine ? (
                    <RefreshCw className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save my email
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Org dialer API</CardTitle>
          </CardHeader>
          <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={enabled}
                    onCheckedChange={(v) => setEnabled(v === true)}
                  />
                  Enable click-to-call
                </label>

                <FormField label="Click-to-call URL">
                  <FormInput
                    value={clickToCallUrl}
                    onChange={(e) => setClickToCallUrl(e.target.value)}
                    placeholder={DEFAULT_CLICK}
                  />
                </FormField>
                <FormField label="Hangup URL">
                  <FormInput
                    value={hangupUrl}
                    onChange={(e) => setHangupUrl(e.target.value)}
                    placeholder={DEFAULT_HANGUP}
                  />
                </FormField>
                <FormField
                  label="Fallback agent email (optional)"
                  hint="Used only if the logged-in user has no dialer email. Prefer setting each user."
                >
                  <FormInput
                    type="email"
                    value={agentEmail}
                    onChange={(e) => setAgentEmail(e.target.value)}
                    placeholder="fallback@example.com"
                  />
                </FormField>
                <FormField
                  label="Authorization header"
                  hint={
                    settings?.hasAuthorization
                      ? 'Leave blank to keep the saved key.'
                      : 'Required. Sent as Authorization on every dial/hangup.'
                  }
                >
                  <FormInput
                    type="password"
                    autoComplete="off"
                    value={authorization}
                    onChange={(e) => setAuthorization(e.target.value)}
                    placeholder={
                      settings?.hasAuthorization
                        ? '•••••••• (unchanged)'
                        : 'iHelpBD@Authorization@'
                    }
                  />
                </FormField>

                {settings?.lastError ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Last error: {settings.lastError}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSave()}
                  >
                    {saving ? (
                      <RefreshCw className="size-3.5 animate-spin" />
                    ) : (
                      <Save className="size-3.5" />
                    )}
                    Save org settings
                  </Button>
                  {settings?.hasCredentials ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void handleDisconnect()}
                    >
                      Disconnect
                    </Button>
                  ) : null}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
