'use client';

import * as React from 'react';
import Link from 'next/link';
import type { TikTokAccountCurrency, TikTokAdsSettings } from '@laam/types';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { tiktokAdsApi } from '@/features/tiktok-ads/api/tiktok-ads-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { formatDateTime } from '@/lib/format';

const STEPS = [
  'TikTok Ads Manager → the account number under the advertiser name. That is the advertiser id.',
  'TikTok for Business → developer app → Marketing API. Permission: Reporting and Ads management read.',
  'Generate a long-lived access token for that advertiser.',
  'Paste the token here. It is stored encrypted and is never shown again.',
  'Set the account currency. USD uses the Marketing $1 rate. BDT is already taka.',
];

export function TikTokIntegrationSettingsPage() {
  const [settings, setSettings] = React.useState<TikTokAdsSettings | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [enabled, setEnabled] = React.useState(false);
  const [advertiserIds, setAdvertiserIds] = React.useState('');
  const [accessToken, setAccessToken] = React.useState('');
  const [currency, setCurrency] = React.useState<TikTokAccountCurrency>('USD');

  const apply = React.useCallback((next: TikTokAdsSettings) => {
    setSettings(next);
    setEnabled(next.enabled);
    setAdvertiserIds(next.advertiserIds.join('\n'));
    setCurrency(next.currency);
    setAccessToken('');
  }, []);

  React.useEffect(() => {
    void tiktokAdsApi
      .getSettings()
      .then(apply)
      .catch((error) => toast.error(error instanceof Error ? error.message : 'Failed to load TikTok settings'))
      .finally(() => setLoading(false));
  }, [apply]);

  async function save() {
    setSaving(true);
    try {
      apply(
        await tiktokAdsApi.saveSettings({
          enabled,
          advertiserIds: advertiserIds.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean),
          currency,
          ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
        }),
      );
      toast.success('TikTok settings saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save TikTok settings');
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    try {
      if (accessToken.trim() || advertiserIds.trim()) await save();
      const result = await tiktokAdsApi.test();
      toast.success(result.accounts.map((account) => account.name).join(', ') || 'TikTok connected');
      apply(await tiktokAdsApi.getSettings());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'TikTok test failed');
    } finally {
      setTesting(false);
    }
  }

  return (
    <PageShell
      title="TikTok Ads"
      description="Connect an advertiser so Growth → TikTok Ads can show spend, clicks and results."
      breadcrumbs={[{ label: 'Settings' }, { label: 'Integrations' }, { label: 'TikTok Ads' }]}
    >
      <div className={ORDER_PAGE_GAP}>
        <Button type="button" variant="ghost" size="sm" asChild>
          <Link href="/dashboard/settings/integrations">
            <ArrowLeft className="size-3.5" />
            Integrations
          </Link>
        </Button>
        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">How to connect</CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
              {STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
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
                onChange={(value) => setCurrency(value as TikTokAccountCurrency)}
                options={[
                  { value: 'USD', label: 'US dollar' },
                  { value: 'BDT', label: 'Taka' },
                ]}
              />
            </FormField>
            <FormField label="Advertiser ids" className="md:col-span-2">
              <textarea
                className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={advertiserIds}
                onChange={(event) => setAdvertiserIds(event.target.value)}
                placeholder="One numeric advertiser id per line"
              />
            </FormField>
            <FormField label="Access token" className="md:col-span-2">
              <Input
                type="password"
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder={settings?.hasAccessToken ? 'Saved. Paste a new token to replace it.' : 'Paste the token'}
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
                <Link href="/dashboard/ads/tiktok">Open TikTok Ads</Link>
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
