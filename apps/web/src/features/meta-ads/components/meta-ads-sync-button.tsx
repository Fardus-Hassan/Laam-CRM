'use client';

import * as React from 'react';
import type { MetaAdsSyncDepth, MetaAdsSyncStatus } from '@laam/types';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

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
import { Input } from '@/components/ui/input';
import { metaAdsApi } from '@/features/meta-ads/api/meta-ads-api';
import { cn } from '@/lib/utils';

const STATUSES: Array<{ value: MetaAdsSyncStatus; label: string }> = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'ARCHIVED', label: 'Archived' },
];

const MAX_DAYS = 90;

function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function defaultDates(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return { from: ymd(from), to: ymd(to) };
}

export function MetaAdsSyncButton({
  disabled,
  accounts,
  onSynced,
}: {
  disabled?: boolean;
  accounts: Array<{ id: string; name: string }>;
  onSynced: () => Promise<void> | void;
}) {
  const [open, setOpen] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [selectedAccounts, setSelectedAccounts] = React.useState<string[]>([]);
  const [statuses, setStatuses] = React.useState<string[]>(STATUSES.map((status) => status.value));
  const [depth, setDepth] = React.useState<MetaAdsSyncDepth>('full');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');

  function openDialog() {
    const dates = defaultDates();
    setFrom(dates.from);
    setTo(dates.to);
    setSelectedAccounts([]);
    setStatuses(STATUSES.map((status) => status.value));
    setDepth('full');
    setOpen(true);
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
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!syncing) setOpen(next);
        }}
      >
        <DialogContent className="max-w-md">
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
            <div className="grid grid-cols-2 gap-3">
              <FormField label="From" htmlFor="meta-sync-from">
                <Input
                  id="meta-sync-from"
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </FormField>
              <FormField label="To" htmlFor="meta-sync-to">
                <Input
                  id="meta-sync-to"
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value)}
                />
              </FormField>
            </div>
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
