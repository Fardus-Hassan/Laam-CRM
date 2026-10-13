'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { tiktokAdsApi } from '@/features/tiktok-ads/api/tiktok-ads-api';
import { presetRange, type MetaPeriodPreset } from '@/features/meta-ads/components/meta-ads-period';

const PRESETS: Array<{ id: Exclude<MetaPeriodPreset, 'custom'>; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '3', label: '3 days' },
  { id: '7', label: '7 days' },
];

export function TikTokAdsSyncButton({
  disabled,
  lastSyncAt,
  onSynced,
}: {
  disabled?: boolean;
  lastSyncAt?: string | null;
  onSynced: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [preset, setPreset] = React.useState<Exclude<MetaPeriodPreset, 'custom'>>('today');
  const [syncing, setSyncing] = React.useState(false);

  async function run() {
    const range = presetRange(preset);
    setSyncing(true);
    try {
      const result = await tiktokAdsApi.sync({ from: range.from, to: range.to });
      const failed = result.failed?.length ? ` ${result.failed.length} failed.` : '';
      toast.success(`Synced ${result.accounts} advertiser${result.accounts === 1 ? '' : 's'}.${failed}`);
      setOpen(false);
      onSynced();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'TikTok sync failed');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        {lastSyncAt ? (
          <span className="text-[11px] text-muted-foreground">
            Synced {formatDistanceToNowStrict(new Date(lastSyncAt), { addSuffix: true })}
          </span>
        ) : null}
        <Button type="button" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
          <RefreshCw className="size-3.5" />
          Sync
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sync TikTok</DialogTitle>
          </DialogHeader>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                variant={preset === item.id ? 'default' : 'outline'}
                onClick={() => setPreset(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {presetRange(preset).from} — {presetRange(preset).to}. Sample rows are not sent to TikTok.
          </p>
          <DialogFooter>
            <Button type="button" disabled={syncing} onClick={() => void run()}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
