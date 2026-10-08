'use client';

import * as React from 'react';
import Link from 'next/link';
import type { MetaAdsSettings, MetaSaleBasis } from '@laam/types';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { formatDateTime } from '@/lib/format';

const STEPS = [
  'Business settings → Accounts → Ad accounts: copy each numeric Ad Account ID.',
  'developers.facebook.com → Create App (type Business) and attach it to the Business Manager.',
  'Business settings → Users → System users → Generate token. Permission: ads_read. Expiry: Never.',
  'Paste the token here. It is stored encrypted and is never shown again.',
  'Optional, for the next step: Events Manager → Pixel ID and Conversions API token.',
];

export function MetaIntegrationSettingsPage() {
  const [settings, setSettings] = React.useState<MetaAdsSettings | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [adAccountIds, setAdAccountIds] = React.useState('');
  const [accessToken, setAccessToken] = React.useState('');
  const [pixelId, setPixelId] = React.useState('');
  const [capiToken, setCapiToken] = React.useState('');
  const [saleBasis, setSaleBasis] = React.useState<MetaSaleBasis>('delivered');

  const apply = React.useCallback((next: MetaAdsSettings) => {
    setSettings(next);
    setEnabled(next.enabled);
    setAdAccountIds(next.adAccountIds.join('\n'));
    setPixelId(next.pixelId ?? '');
    setSaleBasis(next.saleBasis);
    setAccessToken('');
    setCapiToken('');
  }, []);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      apply(await metaAdsApi.getSettings());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load Meta settings');
    } finally {
      setLoading(false);
    }
  }, [apply]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function payload() {
    return {
      enabled,
      adAccountIds: adAccountIds
        .split(/[\s,]+/)
        .map((id) => id.trim())
        .filter(Boolean),
      saleBasis,
      pixelId: pixelId.trim() || null,
      ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
      ...(capiToken.trim() ? { capiToken: capiToken.trim() } : {}),
    };
  }

  async function handleSave() {
    setSaving(true);
    try {
      apply(await metaAdsApi.saveSettings(payload()));
      toast.success('Meta settings saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save Meta settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    try {
      if (accessToken.trim() || capiToken.trim() || !settings?.hasAccessToken) {
        apply(await metaAdsApi.saveSettings(payload()));
      }
      const result = await metaAdsApi.test();
      const failed = result.accounts.filter((account) => account.error);
      if (result.ok) {
        const parts = [
          result.accounts.length
            ? result.accounts.map((account) => account.name).join(', ')
            : '',
          result.pixel?.name ? `Pixel ${result.pixel.name}` : '',
        ].filter(Boolean);
        toast.success(parts.length ? `Connected — ${parts.join(' · ')}` : 'Connected');
      } else {
        toast.error(
          [
            ...failed.map((account) => `${account.id}: ${account.error}`),
            result.pixel && !result.pixel.ok ? `Pixel: ${result.pixel.error}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        );
      }
      apply(await metaAdsApi.getSettings());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Connection test failed');
    } finally {
      setTesting(false);
    }
  }

  return (
    <PageShell
      title="Meta Ads"
      description="Connect an ad account so Growth → Meta Ads can show spend, clicks and results."
      breadcrumbs={[
        { label: 'Settings', href: '/dashboard/settings' },
        { label: 'Integrations', href: '/dashboard/settings/integrations' },
        { label: 'Meta Ads' },
      ]}
    >
      <div className={cnGrid}>
        <Button type="button" variant="outline" size="sm" className="w-fit" asChild>
          <Link href="/dashboard/settings/integrations">
            <ArrowLeft className="size-3.5" />
            Integrations
          </Link>
        </Button>
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">Where to get each value</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            <ol className="list-decimal space-y-1.5 pl-4 text-sm text-muted-foreground">
              {STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-base">Connection</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSave();
              }}
            >
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                />
                Turn on Meta sync
              </label>
              <FormField label="Ad Account IDs" hint="One per line. act_ prefix is optional.">
                <textarea
                  value={adAccountIds}
                  onChange={(event) => setAdAccountIds(event.target.value)}
                  rows={3}
                  placeholder="1234567890"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  disabled={loading}
                />
              </FormField>
              <FormField
                label="System User token"
                hint={
                  settings?.hasAccessToken
                    ? 'A token is saved. Leave blank to keep it.'
                    : 'ads_read, expiry Never. Never share this in chat.'
                }
              >
                <Input
                  type="password"
                  autoComplete="off"
                  value={accessToken}
                  onChange={(event) => setAccessToken(event.target.value)}
                  placeholder={settings?.hasAccessToken ? 'Saved — leave blank to keep' : 'Paste token'}
                  disabled={loading}
                />
              </FormField>
              <FormField
                label="Pixel ID"
                hint="Required for Conversions API. Events Manager → Data sources → your Pixel."
              >
                <Input
                  value={pixelId}
                  onChange={(event) => setPixelId(event.target.value)}
                  placeholder="Optional"
                  disabled={loading}
                />
              </FormField>
              <FormField
                label="Conversions API token"
                hint={
                  settings?.hasCapiToken
                    ? 'A token is saved. Leave blank to keep it.'
                    : 'Events Manager → Settings → Generate access token. Needs ads_management or the CAPI permission.'
                }
              >
                <Input
                  type="password"
                  autoComplete="off"
                  value={capiToken}
                  onChange={(event) => setCapiToken(event.target.value)}
                  placeholder={settings?.hasCapiToken ? 'Saved — leave blank to keep' : 'Optional'}
                  disabled={loading}
                />
              </FormField>
              <FormField
                label="Count a sale as"
                hint="CRM sends one Purchase to Meta when an order first reaches this status. Already-finished orders are not sent. A sale waits up to 6 days if the token is added later."
              >
                <FormSelect
                  value={saleBasis}
                  onChange={(value) => setSaleBasis(value as MetaSaleBasis)}
                  options={[
                    { value: 'delivered', label: 'Delivered (recommended)' },
                    { value: 'confirm', label: 'Confirmed' },
                  ]}
                />
              </FormField>
              {settings?.lastTestedAt ? (
                <p className="text-xs text-muted-foreground">
                  Last test {formatDateTime(settings.lastTestedAt)}
                  {settings.lastSyncAt ? ` · Last sync ${formatDateTime(settings.lastSyncAt)}` : ''}
                </p>
              ) : null}
              {settings?.lastError ? (
                <p className="text-xs text-destructive">{settings.lastError}</p>
              ) : null}
              {Object.keys(settings?.accountNames ?? {}).length ? (
                <p className="text-xs text-muted-foreground">
                  Accounts:{' '}
                  {Object.entries(settings?.accountNames ?? {})
                    .map(([id, name]) => `${name} (${id})`)
                    .join(', ')}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={saving || loading}>
                  <Save className="size-3.5" />
                  {saving ? 'Saving…' : 'Save'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={testing || loading}
                  onClick={() => void handleTest()}
                >
                  {testing ? 'Testing…' : 'Test connection'}
                </Button>
                <Button type="button" variant="outline" asChild>
                  <Link href="/dashboard/ads">Open Meta Ads</Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}

const cnGrid = `${ORDER_PAGE_GAP} grid gap-3`;
