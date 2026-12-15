'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  BdCourierIntegrationSettings,
  CarrybeeIntegrationSettings,
  ClickToCallSettings,
  GoogleAdsSettings,
  MetaAdsSettings,
  TikTokAdsSettings,
  PathaoIntegrationSettings,
  SmsIntegrationSettings,
} from '@laam/types';
import { CheckCircle2, Plug, Unplug, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { bdCourierSettingsApi } from '@/features/settings/api/bdcourier-settings-api';
import { carrybeeSettingsApi } from '@/features/settings/api/carrybee-settings-api';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { googleAdsApi } from '@/features/google-ads/api/google-ads-api';
import { tiktokAdsApi } from '@/features/tiktok-ads/api/tiktok-ads-api';
import { pathaoSettingsApi } from '@/features/settings/api/pathao-settings-api';
import { smsSettingsApi } from '@/features/settings/api/sms-settings-api';
import { websiteSettingsApi } from '@/features/settings/api/website-settings-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { clickToCallApi } from '@/features/orders/api/click-to-call-api';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

const COMING_SOON = [
  { id: 'bkash', label: 'bKash Payment', icon: '💳' },
  { id: 'smtp', label: 'Email (SMTP)', icon: '✉️' },
] as const;

function statusOf(cfg: { enabled?: boolean; hasCredentials?: boolean; lastError?: string | null } | null) {
  if (!cfg?.enabled || !cfg.hasCredentials) return 'disconnected' as const;
  // Sync warnings (stale consignments, etc.) are shown on the detail page — not as "Error".
  return 'connected' as const;
}

function websiteHubStatus(
  stores: Array<{ enabled: boolean; lastError: string | null }> | null,
): 'connected' | 'error' | 'disconnected' {
  if (!stores?.length) return 'disconnected';
  if (stores.some((s) => s.lastError)) return 'error';
  if (stores.some((s) => s.enabled)) return 'connected';
  return 'disconnected';
}

function StatusBadge({ status }: { status: 'connected' | 'error' | 'disconnected' }) {
  return (
    <Badge
      variant={
        status === 'connected' ? 'success' : status === 'error' ? 'destructive' : 'secondary'
      }
      className="gap-1 text-[10px]"
    >
      {status === 'connected' ? (
        <CheckCircle2 className="size-3" />
      ) : status === 'error' ? (
        <XCircle className="size-3" />
      ) : (
        <Unplug className="size-3" />
      )}
      {status === 'connected' ? 'Connected' : status === 'error' ? 'Error' : 'Not connected'}
    </Badge>
  );
}

export function IntegrationsSettingsPage() {
  const [pathao, setPathao] = React.useState<PathaoIntegrationSettings | null>(null);
  const [carrybee, setCarrybee] = React.useState<CarrybeeIntegrationSettings | null>(null);
  const [bdcourier, setBdCourier] = React.useState<BdCourierIntegrationSettings | null>(null);
  const [sms, setSms] = React.useState<SmsIntegrationSettings | null>(null);
  const [clickToCall, setClickToCall] =
    React.useState<ClickToCallSettings | null>(null);
  const [meta, setMeta] = React.useState<MetaAdsSettings | null>(null);
  const [tiktok, setTiktok] = React.useState<TikTokAdsSettings | null>(null);
  const [google, setGoogle] = React.useState<GoogleAdsSettings | null>(null);
  const [websitesConnected, setWebsitesConnected] = React.useState(0);
  const [websiteStatus, setWebsiteStatus] = React.useState<
    'connected' | 'error' | 'disconnected'
  >('disconnected');
  const [attendanceStatus, setAttendanceStatus] = React.useState<
    'connected' | 'error' | 'disconnected'
  >('disconnected');
  const [attendanceEnabled, setAttendanceEnabled] = React.useState(0);
  const [loading, setLoading] = React.useState(true);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [
        p,
        c,
        b,
        s,
        ctc,
        websites,
        attendance,
        metaSettings,
        tiktokSettings,
        googleSettings,
      ] = await Promise.all([
        pathaoSettingsApi.get().catch(() => null),
        carrybeeSettingsApi.get().catch(() => null),
        bdCourierSettingsApi.get().catch(() => null),
        smsSettingsApi.get().catch(() => null),
        clickToCallApi.getSettings().catch(() => null),
        websiteSettingsApi.list().catch(() => null),
        attendanceApi.connection().catch(() => null),
        metaAdsApi.getSettings().catch(() => null),
        tiktokAdsApi.getSettings().catch(() => null),
        googleAdsApi.getSettings().catch(() => null),
      ]);
      setPathao(p);
      setMeta(metaSettings);
      setTiktok(tiktokSettings);
      setGoogle(googleSettings);
      setCarrybee(c);
      setBdCourier(b);
      setSms(s);
      setClickToCall(ctc);
      setWebsitesConnected(websites?.filter((w) => w.enabled).length ?? 0);
      setWebsiteStatus(websiteHubStatus(websites));
      setAttendanceEnabled(attendance?.enabledDeviceCount ?? 0);
      setAttendanceStatus(
        attendance && attendance.enabledDeviceCount > 0
          ? 'connected'
          : attendance
            ? 'disconnected'
            : 'error',
      );
      if (!p && !c && !b && !s && !websites && !attendance) toast.error('Failed to load integrations');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const pathaoStatus = statusOf(pathao);
  const carrybeeStatus = statusOf(carrybee);
  const bdCourierStatus = statusOf(bdcourier);
  const smsStatus = statusOf(sms);
  const clickToCallStatus = statusOf(clickToCall);

  return (
    <PageShell
      title="Integrations"
      description="Connect couriers and other services. Credentials are stored per organization."
    >
      <div className={ORDER_PAGE_GAP}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Can permission="settings.manage">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📣</span>
                    <CardTitle className="text-sm">Meta Ads</CardTitle>
                  </div>
                  <StatusBadge
                    status={
                      meta?.lastError
                        ? 'error'
                        : meta?.enabled && meta.hasAccessToken
                          ? 'connected'
                          : 'disconnected'
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Pull campaign, ad set and ad results into Growth → Meta Ads.
                  {meta?.adAccountIds.length
                    ? ` ${meta.adAccountIds.length} ad account${meta.adAccountIds.length === 1 ? '' : 's'}.`
                    : ''}
                </p>
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/meta">
                    <Plug className="size-3.5" />
                    Configure Meta
                  </Link>
                </Button>
              </CardContent>
            </Card>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🎵</span>
                    <CardTitle className="text-sm">TikTok Ads</CardTitle>
                  </div>
                  <StatusBadge
                    status={
                      tiktok?.lastError
                        ? 'error'
                        : tiktok?.enabled && tiktok.hasAccessToken
                          ? 'connected'
                          : 'disconnected'
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Pull campaign, ad group and ad results into Growth → TikTok Ads.
                  {tiktok?.advertiserIds.length
                    ? ` ${tiktok.advertiserIds.length} advertiser${tiktok.advertiserIds.length === 1 ? '' : 's'}.`
                    : ''}
                </p>
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/tiktok">
                    <Plug className="size-3.5" />
                    Configure TikTok
                  </Link>
                </Button>
              </CardContent>
            </Card>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🔎</span>
                    <CardTitle className="text-sm">Google Ads</CardTitle>
                  </div>
                  <StatusBadge
                    status={
                      google?.lastError
                        ? 'error'
                        : google?.enabled && google.hasRefreshToken
                          ? 'connected'
                          : 'disconnected'
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Pull campaign, ad group and ad results into Growth → Google Ads.
                  {google?.customerIds.length
                    ? ` ${google.customerIds.length} customer${google.customerIds.length === 1 ? '' : 's'}.`
                    : ''}
                </p>
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/google">
                    <Plug className="size-3.5" />
                    Configure Google
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>
            <Can permission={['settings.manage', 'orders.view']} match="all">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🛡️</span>
                    <CardTitle className="text-sm">BD Courier (Fraud check)</CardTitle>
                  </div>
                  <StatusBadge status={bdCourierStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Phone success rate across Pathao, Steadfast, RedX, CarryBee &amp; Paperfly —
                  shown on create order, order table, and customer pages.
                </p>
                {bdcourier?.apiKeyMasked ? (
                  <p className="text-xs text-muted-foreground">
                    Key: <span className="font-medium">{bdcourier.apiKeyMasked}</span>
                  </p>
                ) : null}
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/bdcourier">
                    <Plug className="size-3.5" />
                    Configure BD Courier
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'orders.view']} match="all">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📦</span>
                    <CardTitle className="text-sm">Pathao Courier</CardTitle>
                  </div>
                  <StatusBadge status={pathaoStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Book parcels, sync courier status, and map Pathao → CRM status.
                </p>
                {pathao?.environment ? (
                  <p className="text-xs text-muted-foreground">
                    Environment: <span className="font-medium">{pathao.environment}</span>
                    {pathao.storeId ? ` · Store ${pathao.storeId}` : ''}
                  </p>
                ) : null}
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/pathao">
                    <Plug className="size-3.5" />
                    Configure Pathao
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'orders.view']} match="all">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📦</span>
                    <CardTitle className="text-sm">Carrybee Courier</CardTitle>
                  </div>
                  <StatusBadge status={carrybeeStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Book parcels, sync status, and map Carrybee → CRM (incl. RTS Carrybee).
                </p>
                {carrybee?.environment ? (
                  <p className="text-xs text-muted-foreground">
                    Environment: <span className="font-medium">{carrybee.environment}</span>
                    {carrybee.storeId ? ` · Store ${carrybee.storeId}` : ''}
                  </p>
                ) : null}
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/carrybee">
                    <Plug className="size-3.5" />
                    Configure Carrybee
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'orders.view']} match="all">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">💬</span>
                    <CardTitle className="text-sm">SMS Gateway</CardTitle>
                  </div>
                  <StatusBadge status={smsStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Custom HTTP SMS (Gennet / SSL / any). Send from order detail &amp; bulk actions.
                </p>
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/sms">
                    <Plug className="size-3.5" />
                    Configure SMS
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">📞</span>
                    <CardTitle className="text-sm">Click to call</CardTitle>
                  </div>
                  <StatusBadge status={clickToCallStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  iHelpBD dialer. Order phone buttons place a call through the agent extension.
                </p>
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/click-to-call">
                    <Plug className="size-3.5" />
                    Configure dialer
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'orders.view']} match="all">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🛒</span>
                    <CardTitle className="text-sm">Website / Online Store</CardTitle>
                  </div>
                  <StatusBadge status={websiteStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  WooCommerce + custom sites → CRM orders via secure ingest token (idempotent).
                </p>
                {websitesConnected > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {websitesConnected} enabled store{websitesConnected === 1 ? '' : 's'}
                  </p>
                ) : null}
                <Button type="button" size="sm" asChild>
                  <Link href="/dashboard/settings/integrations/websites">
                    <Plug className="size-3.5" />
                    Configure websites
                  </Link>
                </Button>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'attendance.manage']}>
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🕒</span>
                    <CardTitle className="text-sm">Attendance devices (ZKTeco)</CardTitle>
                  </div>
                  <StatusBadge status={attendanceStatus} />
                </div>
              </CardHeader>
              <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                <p className="text-xs text-muted-foreground">
                  Add devices in CRM, point ZKTeco ADMS to Laam, receive punches for payroll later.
                </p>
                {attendanceEnabled > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {attendanceEnabled} enabled device{attendanceEnabled === 1 ? '' : 's'}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" asChild>
                    <Link href="/dashboard/settings/integrations/attendance-devices">
                      <Plug className="size-3.5" />
                      Configure devices
                    </Link>
                  </Button>
                  <Button type="button" size="sm" variant="outline" asChild>
                    <Link href="/dashboard/settings/attendance">Shift policy</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
            </Can>

            <Can permission={['settings.manage', 'orders.view']} match="all">
            {COMING_SOON.map((item) => (
              <Card key={item.id} className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{item.icon}</span>
                      <CardTitle className="text-sm">{item.label}</CardTitle>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      Coming soon
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <p className="text-xs text-muted-foreground">Not configured yet.</p>
                </CardContent>
              </Card>
            ))}
            </Can>
          </div>
        )}
      </div>
    </PageShell>
  );
}
