'use client';

import * as React from 'react';
import type { MetaAdsSyncDepth, MetaAdsSyncStatus } from '@laam/types';
import { formatDistanceToNowStrict } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUSES: Array<{ value: MetaAdsSyncStatus; label: string }> = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const MAX_DAYS = 90;

type Preset = 'today' | 'yesterday' | '3' | '7' | 'custom';

const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '3', label: '3 days' },
  { id: '7', label: '7 days' },
  { id: 'custom', label: 'Custom' },
];

function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function shift(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + days);
  return ymd(date);
}

function presetRange(preset: Exclude<Preset, 'custom'>): { from: string; to: string } {
  const today = ymd(new Date());
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') {
    const day = shift(today, -1);
    return { from: day, to: day };
  }
  const length = preset === '3' ? 3 : 7;
  return { from: shift(today, -(length - 1)), to: today };
}

function lastSyncLabel(iso: string | null | undefined): string {
  if (!iso) return 'Not synced yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Not synced yet';
  const ageMs = Date.now() - date.getTime();
  if (ageMs >= 0 && ageMs < 45_000) return 'Synced just now';
  return `Last sync ${formatDistanceToNowStrict(date, { addSuffix: true })}`;
}

export function MetaAdsSyncButton({
  disabled,
  accounts,
  lastSyncAt,
  onSynced,
}: {
  disabled?: boolean;
  accounts: Array<{ id: string; name: string }>;
  lastSyncAt?: string | null;
  onSynced: () => Promise<void> | void;
}) {
  const [open, setOpen] = React.useState(false);
  const [, setTick] = React.useState(0);
  React.useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const syncedLabel = lastSyncLabel(lastSyncAt);
  const [syncing, setSyncing] = React.useState(false);
  const [selectedAccounts, setSelectedAccounts] = React.useState<string[]>([]);
  const [statuses, setStatuses] = React.useState<string[]>(STATUSES.map((status) => status.value));
  const [depth, setDepth] = React.useState<MetaAdsSyncDepth>('full');
  const [preset, setPreset] = React.useState<Preset>('7');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');

  function openDialog() {
    const dates = presetRange('7');
    setPreset('7');
    setFrom(dates.from);
    setTo(dates.to);
    setSelectedAccounts([]);
    setStatuses(STATUSES.map((status) => status.value));
    setDepth('full');
    setOpen(true);
  }

  function applyPreset(next: Preset) {
    setPreset(next);
    if (next === 'custom') return;
    const dates = presetRange(next);
    setFrom(dates.from);
    setTo(dates.to);
  }

  async function sync() {
    if (!from || !to || from > to) {
      toast.error('Pick a valid date range.');
      return;
    }
    const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
    if (span > MAX_DAYS) {
      toast.error(`Sync up to ${MAX_DAYS} days at a time.`);
      return;
    }
    if (statuses.length === 0) {
      toast.error('Pick at least one status.');
      return;
    }
    setSyncing(true);
    try {
      const result = await metaAdsApi.sync({
        adAccountIds: selectedAccounts.length ? selectedAccounts : undefined,
        from,
        to,
        depth,
        statuses:
          statuses.length === STATUSES.length ? undefined : (statuses as MetaAdsSyncStatus[]),
      });
      const skipped = result.failed?.length ?? 0;
      toast.success(
        skipped
          ? `Synced ${result.rows} rows. Meta skipped ${skipped} account${skipped === 1 ? '' : 's'}.`
          : `Synced ${result.rows} rows from ${result.accounts} account${result.accounts === 1 ? '' : 's'}.`,
      );
      setOpen(false);
      await onSynced();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <span
          className="text-xs text-muted-foreground"
          title={lastSyncAt ? formatDateTime(lastSyncAt) : undefined}
        >
          {syncedLabel}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || syncing}
          onClick={openDialog}
        >
          <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
          {syncing ? 'Syncing…' : 'Sync now'}
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!syncing) setOpen(next);
        }}
      >
        <DialogContent
          className="max-w-md"
          onInteractOutside={(event) => {
            const target = event.target;
            if (target instanceof Element && target.closest('[data-slot="popover-content"]')) {
              event.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Sync Meta</DialogTitle>
            <DialogDescription>
              Choose what to pull. Anything you leave out keeps its last saved numbers.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <FormField label="Ad accounts" hint="Leave empty to sync every connected account.">
              <FormMultiSelect
                value={selectedAccounts}
                onChange={setSelectedAccounts}
                options={accounts.map((account) => ({
                  value: account.id,
                  label: account.name || account.id,
                  description: account.name && account.name !== account.id ? account.id : undefined,
                }))}
                placeholder="All accounts"
                searchPlaceholder="Search accounts…"
                portal
              />
            </FormField>
            <FormField label="Date">
              <div className="flex flex-wrap gap-1">
                {PRESETS.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="sm"
                    variant={preset === item.id ? 'default' : 'outline'}
                    onClick={() => applyPreset(item.id)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              {preset === 'custom' ? (
                <DateRangePicker
                  align="start"
                  allowAllTime={false}
                  fullWidth
                  numberOfMonths={1}
                  contentClassName="z-[80]"
                  value={{ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) }}
                  onChange={(range) => {
                    if (!range?.from || !range.to) return;
                    setFrom(ymd(range.from));
                    setTo(ymd(range.to));
                  }}
                />
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  {from} → {to}
                </p>
              )}
            </FormField>
            <FormField
              label="What to pull"
              hint="Campaigns only is faster. Ad sets, ads, and location stay as they were."
            >
              <FormSelect
                value={depth}
                onChange={(value) => setDepth(value as MetaAdsSyncDepth)}
                options={[
                  { value: 'full', label: 'Campaigns, ad sets, ads, and location' },
                  { value: 'campaign', label: 'Campaigns only' },
                ]}
              />
            </FormField>
            <FormField
              label="Status"
              hint="Paused also includes ads Meta stopped because the campaign or ad set is paused."
            >
              <FormMultiSelect
                value={statuses}
                onChange={setStatuses}
                options={STATUSES}
                placeholder="Pick a status"
                portal
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={syncing} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={syncing} onClick={() => void sync()}>
              <RefreshCw className={cn('size-3.5', syncing && 'animate-spin')} />
              {syncing ? 'Syncing…' : 'Sync'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
