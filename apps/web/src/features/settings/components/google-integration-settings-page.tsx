'use client';

import * as React from 'react';
import Link from 'next/link';
import type { GoogleAccountCurrency, GoogleAdsSettings } from '@laam/types';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { googleAdsApi } from '@/features/google-ads/api/google-ads-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { AdsConnectGuide, GOOGLE_CONNECT_STEPS } from '@/features/settings/components/ads-connect-guide';
import { formatDateTime } from '@/lib/format';

export function GoogleIntegrationSettingsPage() {
  const [settings, setSettings] = React.useState<GoogleAdsSettings | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [customerIds, setCustomerIds] = React.useState('');
  const [loginCustomerId, setLoginCustomerId] = React.useState('');
  const [clientId, setClientId] = React.useState('');
  const [clientSecret, setClientSecret] = React.useState('');
  const [developerToken, setDeveloperToken] = React.useState('');
  const [refreshToken, setRefreshToken] = React.useState('');
  const [currency, setCurrency] = React.useState<GoogleAccountCurrency>('USD');

  const apply = React.useCallback((next: GoogleAdsSettings) => {
    setSettings(next);
    setEnabled(next.enabled);
    setCustomerIds(next.customerIds.join('\n'));
    setLoginCustomerId(next.loginCustomerId ?? '');
    setClientId(next.clientId ?? '');
    setCurrency(next.currency);
    setClientSecret('');
    setDeveloperToken('');
    setRefreshToken('');
  }, []);

  React.useEffect(() => {
    void googleAdsApi
      .getSettings()
      .then(apply)
      .catch((error) => toast.error(error instanceof Error ? error.message : 'Failed to load Google settings'))
      .finally(() => setLoading(false));
  }, [apply]);

  function payload() {
    return {
      enabled,
      customerIds: customerIds.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean),
      loginCustomerId: loginCustomerId.trim() || null,
      clientId: clientId.trim(),
      currency,
      ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
      ...(developerToken.trim() ? { developerToken: developerToken.trim() } : {}),
      ...(refreshToken.trim() ? { refreshToken: refreshToken.trim() } : {}),
    };
  }

  async function save() {
    setSaving(true);
    try {
      apply(await googleAdsApi.saveSettings(payload()));
      toast.success('Google settings saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save Google settings');
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    try {
      if (clientSecret.trim() || developerToken.trim() || refreshToken.trim() || customerIds.trim()) await save();
      const result = await googleAdsApi.test();
      toast.success(result.accounts.map((account) => account.name).join(', ') || 'Google connected');
      apply(await googleAdsApi.getSettings());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Google test failed');
    } finally {
      setTesting(false);
    }
  }

  return (
    <PageShell
      title="Google Ads"
      description="Connect a customer so Growth → Google Ads can show spend, clicks and results."
      breadcrumbs={[{ label: 'Settings' }, { label: 'Integrations' }, { label: 'Google Ads' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        <Button type="button" variant="ghost" size="sm" asChild>
          <Link href="/dashboard/settings/integrations">
            <ArrowLeft className="size-3.5" />
            Integrations
          </Link>
        </Button>
        <AdsConnectGuide steps={GOOGLE_CONNECT_STEPS} />
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Connection</CardTitle>
          </CardHeader>
          <CardContent className={`${ORDER_SECTION_BODY_CLASS} grid gap-3 md:grid-cols-2`}>
            {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
            <FormField label="On">
              <FormSelect
                value={enabled ? 'on' : 'off'}
                onChange={(value) => setEnabled(value === 'on')}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'on', label: 'On' },
                ]}
              />
            </FormField>
            <FormField label="Account currency">
              <FormSelect
                value={currency}
                onChange={(value) => setCurrency(value as GoogleAccountCurrency)}
                options={[
                  { value: 'USD', label: 'US dollar' },
                  { value: 'BDT', label: 'Taka' },
                ]}
              />
            </FormField>
            <FormField label="Customer ids" className="md:col-span-2">
              <textarea
                className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={customerIds}
                onChange={(event) => setCustomerIds(event.target.value)}
                placeholder="One customer id per line. Dashes are optional."
              />
            </FormField>
            <FormField label="Login customer id" hint="Manager account only. Leave empty otherwise.">
              <Input value={loginCustomerId} onChange={(event) => setLoginCustomerId(event.target.value)} placeholder="Optional" />
            </FormField>
            <FormField label="OAuth client id">
              <Input value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="Client id" />
            </FormField>
            <FormField label="OAuth client secret" className="md:col-span-2">
              <Input
                type="password"
                value={clientSecret}
                onChange={(event) => setClientSecret(event.target.value)}
                placeholder={settings?.hasClientSecret ? 'Saved. Paste a new secret to replace it.' : 'Paste the client secret'}
              />
            </FormField>
            <FormField label="Developer token" className="md:col-span-2">
              <Input
                type="password"
                value={developerToken}
                onChange={(event) => setDeveloperToken(event.target.value)}
                placeholder={settings?.hasDeveloperToken ? 'Saved. Paste a new token to replace it.' : 'Paste the developer token'}
              />
            </FormField>
            <FormField label="Refresh token" className="md:col-span-2">
              <Input
                type="password"
                value={refreshToken}
                onChange={(event) => setRefreshToken(event.target.value)}
                placeholder={settings?.hasRefreshToken ? 'Saved. Paste a new token to replace it.' : 'Paste the refresh token'}
              />
            </FormField>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <Button type="button" disabled={saving} onClick={() => void save()}>
                <Save className="size-3.5" />
                Save
              </Button>
              <Button type="button" variant="outline" disabled={testing} onClick={() => void test()}>
                Test connection
              </Button>
              <Button type="button" variant="outline" asChild>
                <Link href="/dashboard/ads/google">Open Google Ads</Link>
              </Button>
            </div>
            {settings?.lastTestedAt ? (
              <p className="text-xs text-muted-foreground md:col-span-2">
                Last tested {formatDateTime(settings.lastTestedAt)}
                {settings.lastError ? ` · ${settings.lastError}` : ''}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
