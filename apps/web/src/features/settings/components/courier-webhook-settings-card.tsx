'use client';

import * as React from 'react';
import type { CourierWebhookLog } from '@laam/types';
import { Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type CourierWebhookSettingsCardProps = {
  providerLabel: 'Pathao' | 'Carrybee';
  webhookUrl: string | null;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string | null;
  revealedSecret: string | null;
  lastWebhookAt: string | null;
  lastWebhookError: string | null;
  recentWebhookLogs?: CourierWebhookLog[];
  handshakeValue?: string;
  onHandshakeValueChange?: (value: string) => void;
  handshakeSet?: boolean;
  rotating: boolean;
  onRotate: () => void;
  onRevealSecret: () => Promise<string>;
};

async function copy(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  } catch {
    toast.error(`Could not copy ${label}`);
  }
}

function resultLabel(result: string): string {
  if (result === 'handshake') return 'Handshake';
  if (result === 'updated') return 'Updated';
  if (result === 'unchanged') return 'Already current';
  if (result === 'skipped') return 'Skipped';
  if (result === 'failed') return 'Failed';
  if (result === 'rejected') return 'Rejected';
  return result;
}

export function CourierWebhookSettingsCard({
  providerLabel,
  webhookUrl,
  hasWebhookSecret,
  webhookSecretMasked,
  revealedSecret,
  lastWebhookAt,
  lastWebhookError,
  recentWebhookLogs = [],
  handshakeValue,
  onHandshakeValueChange,
  handshakeSet,
  rotating,
  onRotate,
  onRevealSecret,
}: CourierWebhookSettingsCardProps) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [copyingSecret, setCopyingSecret] = React.useState(false);
  const localOnly = Boolean(webhookUrl && /localhost|127\.0\.0\.1/i.test(webhookUrl));

  async function handleRotate() {
    if (webhookUrl) {
      const ok = await confirm({
        title: `Rotate ${providerLabel} webhook?`,
        description: `The current callback URL and secret will stop working. Paste the new URL and secret into ${providerLabel} or live parcel updates will fail.`,
        confirmLabel: 'Rotate webhook',
        destructive: true,
      });
      if (!ok) return;
    }
    onRotate();
  }

  async function handleCopySecret() {
    if (revealedSecret) {
      await copy(revealedSecret, 'Webhook secret');
      return;
    }
    setCopyingSecret(true);
    try {
      const secret = await onRevealSecret();
      await copy(secret, 'Webhook secret');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not copy webhook secret');
    } finally {
      setCopyingSecret(false);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">Webhook — live parcel status</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        <p className="text-xs text-muted-foreground">
          Paste the callback URL and secret into {providerLabel} → Developer / Webhook
          Integration, then tick all events. {providerLabel} will push pickup, delivery,
          return, and payment updates. Open order pages refresh without a reload.
        </p>

        {revealedSecret ? (
          <div className="space-y-2 rounded-lg border border-amber-500/40 px-3 py-2">
            <p className="text-sm font-medium">Webhook secret</p>
            <p className="text-xs text-muted-foreground">
              Copy this into {providerLabel} webhook Secret. You can copy it again later
              from this page.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full break-all rounded-md bg-muted px-2 py-1 text-xs">
                {revealedSecret}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copy(revealedSecret, 'Webhook secret')}
              >
                <Copy className="size-3.5" />
                Copy
              </Button>
            </div>
          </div>
        ) : null}

        {webhookUrl ? (
          <FormField label="Callback URL">
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full flex-1 break-all rounded-md bg-muted px-2 py-1.5 text-xs">
                {webhookUrl}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void copy(webhookUrl, 'Callback URL')}
              >
                <Copy className="size-3.5" />
                Copy
              </Button>
            </div>
          </FormField>
        ) : (
          <p className="text-sm text-muted-foreground">
            Create a callback URL and secret, then paste them into {providerLabel}.
            Save {providerLabel} credentials first if they are not saved yet.
          </p>
        )}

        {hasWebhookSecret && !revealedSecret ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              Secret saved: {webhookSecretMasked ?? '••••'}.
            </p>
            <Can permission="settings.manage">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={copyingSecret}
                onClick={() => void handleCopySecret()}
              >
                <Copy className="size-3.5" />
                {copyingSecret ? 'Copying…' : 'Copy secret'}
              </Button>
            </Can>
          </div>
        ) : null}

        {localOnly ? (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            This URL is local. {providerLabel} can only reach a public HTTPS API.
          </p>
        ) : null}

        {lastWebhookError ? (
          <p className="text-sm text-muted-foreground">
            Last webhook note:{' '}
            <span className="text-destructive">{lastWebhookError}</span>
          </p>
        ) : null}
        {lastWebhookAt ? (
          <p className="text-xs text-muted-foreground">
            Last webhook: {formatDateTime(lastWebhookAt)}
          </p>
        ) : webhookUrl ? (
          <p className="text-xs text-muted-foreground">No webhook received yet.</p>
        ) : null}

        {recentWebhookLogs.length ? (
          <div className="space-y-2">
            <p className="text-xs font-medium">Recent webhook events</p>
            <ul className="space-y-1.5">
              {recentWebhookLogs.map((row) => (
                <li
                  key={row.id}
                  className="rounded-md border px-2 py-1.5 text-xs text-muted-foreground"
                >
                  <span className="font-medium text-foreground">{resultLabel(row.result)}</span>
                  {row.orderNumber ? ` · ${row.orderNumber}` : ''}
                  {row.consignmentId ? ` · ${row.consignmentId}` : ''}
                  {row.event ? ` · ${row.event}` : ''}
                  {' · '}
                  {formatDateTime(row.createdAt)}
                  {row.message ? (
                    <span className="mt-0.5 block">{row.message}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {providerLabel === 'Carrybee' && onHandshakeValueChange ? (
          <FormField
            label="Handshake value (optional)"
            hint={
              handshakeSet
                ? 'A handshake value is saved. Leave blank on Save to keep it, or type a new one.'
                : 'Only if Carrybee says the reply “value should be exactly …”. Otherwise leave empty.'
            }
          >
            <FormInput
              value={handshakeValue ?? ''}
              onChange={(e) => onHandshakeValueChange(e.target.value)}
              placeholder={handshakeSet ? 'Leave blank to keep' : 'Paste only if Carrybee shows a code'}
            />
          </FormField>
        ) : null}

        <Can permission="settings.manage">
          <Button
            type="button"
            variant="outline"
            disabled={rotating}
            onClick={() => void handleRotate()}
          >
            <RefreshCw className="size-3.5" />
            {rotating
              ? 'Working…'
              : webhookUrl
                ? 'Rotate webhook URL and secret'
                : 'Create webhook URL'}
          </Button>
        </Can>
      </CardContent>
      {confirmDialog}
    </Card>
  );
}
