'use client';

import * as React from 'react';
import Link from 'next/link';
import { Link2, Settings2, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';

import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  CrmDataTablePagination,
} from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  bizmationImportApi,
  type BizmationCatalogOption,
  type BizmationCustomerSyncJob,
  type BizmationDiscoveredProduct,
  type BizmationImportConfig,
  type BizmationImportJob,
  type BizmationProductMapEntry,
  type BizmationStagedFilter,
  type BizmationStagedItem,
} from '@/features/data-import/api/bizmation-import-api';
import { orderStatusConfigApi } from '@/features/orders/api/order-status-config-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';
import type { OrderStatusConfig } from '@laam/types';

/** Matches the API pace: stay under Bizmation's 120/min cap. */
const PULL_IDS_PER_MINUTE = 110;
/** 110 calls/min × 50 phones. */
const CUSTOMER_SYNC_PER_MINUTE = 110 * 50;

function formatPullEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Almost done';
  if (seconds < 10) return 'Almost done';
  if (seconds < 60) {
    const rounded = Math.max(10, Math.round(seconds / 5) * 5);
    return `~${rounded} sec left`;
  }
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `~${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `~${hours} hr ${rest} min left` : `~${hours} hr left`;
}

function estimatePullSecondsLeft(
  job: BizmationImportJob,
  now: number,
  pace: { processed: number; at: number } | null,
): number | null {
  if (job.status !== 'queued' && job.status !== 'running') return null;
  const remaining = Math.max(0, job.total - job.processed);
  if (remaining <= 0) return 0;
  const pacedPerSec = PULL_IDS_PER_MINUTE / 60;
  let perSec = pacedPerSec;
  if (pace && job.processed > pace.processed) {
    const elapsedSec = (now - pace.at) / 1000;
    if (elapsedSec >= 6) {
      perSec = (job.processed - pace.processed) / elapsedSec;
    }
  } else if (job.createdAt && job.processed >= 8) {
    const elapsedSec = (now - Date.parse(job.createdAt)) / 1000;
    if (elapsedSec >= 8) perSec = job.processed / elapsedSec;
  }
  if (!Number.isFinite(perSec) || perSec < 0.2) perSec = pacedPerSec;
  return remaining / perSec;
}

const FIELD_LABELS: Record<string, string> = {
  customerName: 'Customer name',
  customerPhone: 'Phone',
  customerEmail: 'Email',
  altMobile: 'Alt mobile',
  address: 'Address',
  area: 'Area',
  district: 'District',
  note: 'Customer note',
  cancelReturnReason: 'Cancel/return → Notes',
  trackingLink: 'Tracking link → Courier note',
  source: 'Source',
  status: 'Status',
  deliveryCharge: 'Delivery charge',
  discount: 'Discount',
  grandTotal: 'Grand total',
  paidAmount: 'Paid amount',
  createdAt: 'Created at',
};

function jobBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'outline' {
  if (status === 'completed') return 'success';
  if (status === 'running' || status === 'queued') return 'warning';
  if (status === 'paused') return 'outline';
  if (status === 'failed') return 'danger';
  return 'secondary';
}

function stagedBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'outline' {
  if (status === 'imported') return 'success';
  if (status === 'staged') return 'warning';
  if (status === 'failed') return 'danger';
  if (status === 'skipped') return 'secondary';
  if (status === 'missing') return 'warning';
  return 'outline';
}

function crmOrderHref(row: BizmationStagedItem): string | null {
  if (!row.crmOrderNumber) return null;
  if (row.crmOrderDeleted) {
    return `/dashboard/recycle-bin?type=order&q=${encodeURIComponent(row.crmOrderNumber)}`;
  }
  return `/dashboard/orders/${encodeURIComponent(row.crmOrderNumber)}`;
}

function StagedCrmLink({ row }: { row: BizmationStagedItem }) {
  const href = crmOrderHref(row);
  if (!href || !row.crmOrderNumber) return null;
  return (
    <Link
      href={href}
      className="font-medium text-foreground underline-offset-2 hover:underline"
    >
      {row.crmOrderNumber}
    </Link>
  );
}

function HeaderSelectCheckbox({
  checked,
  indeterminate,
  disabled,
  onChange,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label="Select all rows in this table"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

function StatChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'default' | 'ok' | 'warn' | 'bad';
}) {
  return (
    <div
      className={cn(
        'min-w-[4.5rem] flex-1 rounded-md border px-2.5 py-1.5',
        tone === 'ok' && 'border-primary/30 bg-primary/5',
        tone === 'warn' && 'border-amber-500/30 bg-amber-500/5',
        tone === 'bad' && 'border-destructive/30 bg-destructive/5',
      )}
    >
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value.toLocaleString()}</p>
    </div>
  );
}

export function BizmationImportPanel() {
  const [config, setConfig] = React.useState<BizmationImportConfig | null>(null);
  const [accessToken, setAccessToken] = React.useState('');
  const [apiToken, setApiToken] = React.useState('');
  const [mode, setMode] = React.useState<'auto' | 'manual'>('manual');
  const [fromId, setFromId] = React.useState('');
  const [toId, setToId] = React.useState('');
  const [jobs, setJobs] = React.useState<BizmationImportJob[]>([]);
  const [activeJob, setActiveJob] = React.useState<BizmationImportJob | null>(null);
  const [customerSync, setCustomerSync] = React.useState<BizmationCustomerSyncJob | null>(null);
  const [syncConfirmOpen, setSyncConfirmOpen] = React.useState(false);
  const [syncBusy, setSyncBusy] = React.useState(false);
  const [staged, setStaged] = React.useState<BizmationStagedItem[]>([]);
  const [stagedPage, setStagedPage] = React.useState(1);
  const [stagedTotal, setStagedTotal] = React.useState(0);
  const [stagedFilteredTotal, setStagedFilteredTotal] = React.useState(0);
  const [stagedPageSize, setStagedPageSize] = React.useState(() =>
    clampCrmPageSize(50, 50),
  );
  const [stagedFilter, setStagedFilter] =
    React.useState<BizmationStagedFilter>('all');
  const [singleOrderId, setSingleOrderId] = React.useState('');
  const [selected, setSelected] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [discovering, setDiscovering] = React.useState(false);
  const [savingProducts, setSavingProducts] = React.useState(false);
  const [bizProducts, setBizProducts] = React.useState<BizmationDiscoveredProduct[]>([]);
  const [catalog, setCatalog] = React.useState<BizmationCatalogOption[]>([]);
  const [draftMap, setDraftMap] = React.useState<Record<string, BizmationProductMapEntry>>(
    {},
  );
  const [connectOpen, setConnectOpen] = React.useState(false);
  const [mapsOpen, setMapsOpen] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [stopping, setStopping] = React.useState(false);
  const [merging, setMerging] = React.useState(false);
  const [clearOpen, setClearOpen] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const [mergeProgress, setMergeProgress] = React.useState<{
    done: number;
    total: number;
  } | null>(null);
  const [laamStatuses, setLaamStatuses] = React.useState<OrderStatusConfig[]>([]);

  const reviewInbox = mode === 'auto' ? 'leftovers' : 'all';

  const loadStaged = React.useCallback(
    async (page: number) => {
      const result = await bizmationImportApi.listStaged(
        page,
        stagedPageSize,
        stagedFilter,
        reviewInbox,
      );
      setStaged(result.items);
      setStagedTotal(result.unfilteredTotal ?? result.total);
      setStagedFilteredTotal(result.total);
      setStagedPage(result.page);
      return result;
    },
    [stagedPageSize, stagedFilter, reviewInbox],
  );

  const refresh = React.useCallback(async () => {
    const [cfg, jobRows, statuses, syncJob] = await Promise.all([
      bizmationImportApi.getConfig(),
      bizmationImportApi.listJobs(),
      orderStatusConfigApi.list().catch(() => [] as OrderStatusConfig[]),
      bizmationImportApi.getCustomerSync().catch(() => null),
    ]);
    setConfig(cfg);
    setMode(cfg.mode);
    setJobs(jobRows);
    setCustomerSync(syncJob);
    setLaamStatuses(
      [...statuses].sort(
        (a, b) =>
          (a.sidebarOrder ?? 0) - (b.sidebarOrder ?? 0) ||
          a.label.localeCompare(b.label),
      ),
    );
    const running = jobRows.find((j) => j.status === 'queued' || j.status === 'running');
    const latest = running ?? jobRows[0] ?? null;
    setActiveJob(latest);
  }, []);

  React.useEffect(() => {
    void refresh().catch((e) =>
      toast.error(e instanceof Error ? e.message : 'Could not load Bizmation import'),
    );
  }, [refresh]);

  React.useEffect(() => {
    void loadStaged(stagedPage).catch((e) =>
      toast.error(e instanceof Error ? e.message : 'Could not load staged orders'),
    );
  }, [loadStaged, stagedPage]);

  const syncRunning =
    customerSync?.status === 'queued' || customerSync?.status === 'running';

  React.useEffect(() => {
    if (!syncRunning || !customerSync) return;
    const t = setInterval(() => {
      void bizmationImportApi.getCustomerSync().then((job) => {
        if (job) setCustomerSync(job);
      });
    }, 2000);
    return () => clearInterval(t);
  }, [syncRunning, customerSync?.id]);

  async function startCustomerSync() {
    setSyncBusy(true);
    try {
      const job = await bizmationImportApi.startCustomerSync();
      setCustomerSync(job);
      setSyncConfirmOpen(false);
      toast.success('Customer sync started');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start customer sync');
    } finally {
      setSyncBusy(false);
    }
  }

  async function pauseCustomerSync() {
    if (!customerSync) return;
    setSyncBusy(true);
    try {
      setCustomerSync(await bizmationImportApi.pauseCustomerSync(customerSync.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not pause customer sync');
    } finally {
      setSyncBusy(false);
    }
  }

  const laamStatusSlugs = new Set(laamStatuses.map((s) => s.slug));
  const statusMapExtras = [
    ...new Set(
      Object.values(config?.statusMap ?? {}).filter(
        (slug) => slug && !laamStatusSlugs.has(slug),
      ),
    ),
  ];

  React.useEffect(() => {
    if (!activeJob || (activeJob.status !== 'queued' && activeJob.status !== 'running')) {
      return;
    }
    const t = setInterval(() => {
      void bizmationImportApi.getJob(activeJob.id).then(async (job) => {
        setActiveJob(job);
        await loadStaged(stagedPage);
        if (job.status !== 'queued' && job.status !== 'running') {
          setJobs(await bizmationImportApi.listJobs());
        }
      });
    }, 2000);
    return () => clearInterval(t);
  }, [activeJob, loadStaged, stagedPage]);

  const progressPct =
    activeJob && activeJob.total > 0
      ? Math.min(100, Math.round((activeJob.processed / activeJob.total) * 100))
      : 0;
  const jobRunning =
    activeJob?.status === 'queued' || activeJob?.status === 'running';
  const syncPct =
    customerSync && customerSync.total > 0
      ? Math.min(100, Math.round((customerSync.processed / customerSync.total) * 100))
      : 0;
  const syncEta =
    syncRunning && customerSync
      ? formatPullEta(
          ((customerSync.total - customerSync.processed) / CUSTOMER_SYNC_PER_MINUTE) * 60,
        )
      : null;
  const [etaNow, setEtaNow] = React.useState(() => Date.now());
  const paceRef = React.useRef<{
    jobId: string;
    processed: number;
    at: number;
  } | null>(null);
  React.useEffect(() => {
    if (!jobRunning) return;
    const t = setInterval(() => setEtaNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [jobRunning]);
  React.useEffect(() => {
    if (!activeJob) {
      paceRef.current = null;
      return;
    }
    const pace = paceRef.current;
    if (!pace || pace.jobId !== activeJob.id) {
      paceRef.current = {
        jobId: activeJob.id,
        processed: activeJob.processed,
        at: Date.now(),
      };
      return;
    }
    if (activeJob.processed > pace.processed && Date.now() - pace.at >= 20_000) {
      paceRef.current = {
        jobId: activeJob.id,
        processed: activeJob.processed,
        at: Date.now(),
      };
    }
  }, [activeJob]);
  const etaSeconds =
    activeJob && jobRunning
      ? estimatePullSecondsLeft(activeJob, etaNow, paceRef.current)
      : null;
  const etaLabel =
    activeJob?.status === 'paused'
      ? 'Paused'
      : etaSeconds == null
        ? null
        : formatPullEta(etaSeconds);
  const mappedDraftCount = Object.values(draftMap).filter((e) => e?.productId).length;
  const mergeable = staged.filter(
    (r) =>
      (r.status === 'staged' ||
        r.status === 'failed' ||
        r.status === 'imported' ||
        r.status === 'skipped') &&
      Boolean(r.preview),
  );
  const canMerge = mode === 'manual' || stagedTotal > 0;
  const connected = Boolean(config?.hasCredentials);

  React.useEffect(() => {
    if (mode !== 'auto') return;
    if (stagedFilter === 'imported' || stagedFilter === 'staged') {
      setStagedFilter('all');
      setStagedPage(1);
      setSelected([]);
    }
  }, [mode, stagedFilter]);

  async function clearReview() {
    setClearing(true);
    try {
      const result = await bizmationImportApi.clearReview();
      setSelected([]);
      setStagedPage(1);
      setClearOpen(false);
      await loadStaged(1);
      toast.success(
        result.deleted
          ? `Cleared ${result.deleted} Review rows`
          : 'Review is already empty',
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not clear Review');
    } finally {
      setClearing(false);
    }
  }

  async function saveConfig() {
    setSaving(true);
    try {
      const next = await bizmationImportApi.saveConfig({
        mode,
        fieldMap: config?.fieldMap,
        statusMap: config?.statusMap,
        productMap: config?.productMap,
        accessToken: accessToken.trim() || undefined,
        apiToken: apiToken.trim() || undefined,
      });
      setConfig(next);
      setAccessToken('');
      setApiToken('');
      toast.success('Connection & settings saved');
      setConnectOpen(false);
      setMapsOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function scanProducts() {
    setDiscovering(true);
    try {
      const page = await bizmationImportApi.discoverProducts();
      setBizProducts(page.items);
      setCatalog(page.catalog);
      const next: Record<string, BizmationProductMapEntry> = {
        ...(config?.productMap ?? {}),
      };
      for (const row of page.items) {
        const pick = row.mapped ?? row.suggested;
        if (pick?.productId) next[row.key] = pick;
      }
      setDraftMap(next);
      toast.success(
        page.total
          ? `Found ${page.total} products (${page.mappedCount} already mapped)`
          : 'No products yet — pull a range first',
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not scan products');
    } finally {
      setDiscovering(false);
    }
  }

  async function saveProductMap() {
    setSavingProducts(true);
    try {
      const cleaned: Record<string, BizmationProductMapEntry> = {};
      for (const [key, entry] of Object.entries(draftMap)) {
        if (!entry?.productId) continue;
        cleaned[key] = {
          productId: entry.productId,
          variantId: entry.variantId || null,
        };
      }
      const next = await bizmationImportApi.saveConfig({ productMap: cleaned });
      setConfig(next);
      setDraftMap(next.productMap);
      toast.success(`Saved ${Object.keys(cleaned).length} product maps`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save product map');
    } finally {
      setSavingProducts(false);
    }
  }

  function setRowMap(key: string, patch: Partial<BizmationProductMapEntry> | null) {
    setDraftMap((prev) => {
      if (patch === null) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      const current = prev[key] ?? { productId: '', variantId: null };
      return {
        ...prev,
        [key]: {
          productId: patch.productId ?? current.productId,
          variantId:
            patch.variantId !== undefined ? patch.variantId : current.variantId,
        },
      };
    });
  }

  function applySuggestions() {
    setDraftMap((prev) => {
      const next = { ...prev };
      for (const row of bizProducts) {
        if (next[row.key]?.productId) continue;
        if (row.suggested?.productId) next[row.key] = row.suggested;
      }
      return next;
    });
  }

  async function startRange() {
    const from = Number(fromId);
    const to = Number(toId);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < from) {
      toast.error('Enter a valid From / To order_id range');
      return;
    }
    setStarting(true);
    try {
      const job = await bizmationImportApi.startJob({
        fromId: from,
        toId: to,
        mode,
      });
      setActiveJob(job);
      setSelected([]);
      setStagedPage(1);
      toast.success(`Started ${job.fromId}–${job.toId} (${job.mode})`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start range');
    } finally {
      setStarting(false);
    }
  }

  async function startSingleOrder() {
    const orderId = Number(singleOrderId);
    if (!Number.isFinite(orderId) || orderId < 1) {
      toast.error('Enter a valid Bizmation order_id');
      return;
    }
    setStarting(true);
    try {
      const job = await bizmationImportApi.startJob({
        fromId: orderId,
        toId: orderId,
        mode,
      });
      setActiveJob(job);
      setSelected([]);
      setStagedPage(1);
      setStagedFilter('all');
      toast.success(`Importing order ${orderId} (${job.mode})`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not import that order');
    } finally {
      setStarting(false);
    }
  }

  async function stopRange() {
    if (!activeJob) return;
    setStopping(true);
    try {
      const job = await bizmationImportApi.stopJob(activeJob.id);
      setActiveJob(job);
      toast.success(`Stopped ${job.fromId}–${job.toId}`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not stop pull');
    } finally {
      setStopping(false);
    }
  }

  async function mergeSelected() {
    const ids = [...selected];
    if (!ids.length || merging) return;
    const batchSize = 200;
    setMerging(true);
    setMergeProgress({ done: 0, total: ids.length });
    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    try {
      for (let i = 0; i < ids.length; i += batchSize) {
        const chunk = ids.slice(i, i + batchSize);
        const result = await bizmationImportApi.merge(chunk);
        imported += result.imported;
        updated += result.updated ?? 0;
        skipped += result.skipped;
        failed += result.failed;
        setMergeProgress({
          done: Math.min(ids.length, i + chunk.length),
          total: ids.length,
        });
      }
      toast.success(
        `Merged ${imported} · updated ${updated} · skipped ${skipped} · failed ${failed}`,
      );
      setSelected([]);
      await loadStaged(stagedPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Merge failed');
      await loadStaged(stagedPage).catch(() => undefined);
    } finally {
      setMerging(false);
      setMergeProgress(null);
    }
  }

  const mergeableIds = mergeable.map((r) => r.id);
  const selectedMergeableCount = mergeableIds.filter((id) =>
    selected.includes(id),
  ).length;
  const allMergeableSelected =
    mergeableIds.length > 0 && selectedMergeableCount === mergeableIds.length;

  function toggleSelectAll(checked: boolean) {
    setSelected(checked ? mergeableIds : []);
  }

  return (
    <div className="space-y-3">
      {/* Compact toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <p className="text-sm font-medium">Bizmation → Laam</p>
          <p className="text-[11px] text-muted-foreground">
            ~110 ids/min · pull → map products →{' '}
            {mode === 'manual' ? 'merge' : 'auto write mapped orders'}
          </p>
        </div>
        <Badge variant={connected ? 'success' : 'warning'}>
          {connected ? 'Connected' : 'Connect needed'}
        </Badge>
        <Badge variant="outline" className="capitalize">
          {mode}
        </Badge>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5"
          onClick={() => setConnectOpen(true)}
        >
          <Link2 className="size-3.5" />
          <span className="hidden sm:inline">Connect</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1.5"
          onClick={() => setMapsOpen(true)}
        >
          <SlidersHorizontal className="size-3.5" />
          <span className="hidden sm:inline">Field maps</span>
        </Button>
      </div>

      <Card className={ORDER_CARD_CLASS}>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">Sync customer tags & status</p>
              <p className="text-[11px] text-muted-foreground">
                Looks up every customer phone, 50 at a time. Missing tags and
                statuses are created, then applied. About 1 hr 40 min for 5.5 lakh.
              </p>
            </div>
            {customerSync ? (
              <Badge variant={jobBadgeVariant(customerSync.status)}>
                {customerSync.status}
              </Badge>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="h-8"
              disabled={!connected || syncBusy || syncRunning || jobRunning}
              onClick={() => setSyncConfirmOpen(true)}
            >
              {customerSync?.status === 'paused' ? 'Resume sync' : 'Sync tags & status'}
            </Button>
            {syncRunning ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={syncBusy}
                onClick={() => void pauseCustomerSync()}
              >
                Pause
              </Button>
            ) : null}
          </div>
          {customerSync ? (
            <div className="space-y-2 rounded-md border bg-muted/15 p-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <p className="tabular-nums text-muted-foreground">
                  {customerSync.processed.toLocaleString()}/
                  {customerSync.total.toLocaleString()} · {syncPct}%
                </p>
                {syncEta ? (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium tabular-nums text-primary">
                    {syncEta}
                  </span>
                ) : null}
              </div>
              <Progress value={syncPct} className="h-1.5" />
              <div className="flex flex-wrap gap-1.5">
                <StatChip label="Updated" value={customerSync.updatedCount} tone="ok" />
                <StatChip label="Unchanged" value={customerSync.unchangedCount} />
                <StatChip label="Not found" value={customerSync.notFoundCount} tone="warn" />
                <StatChip label="Failed" value={customerSync.failedCount} tone="bad" />
                <StatChip label="Skipped" value={customerSync.skippedCount} />
              </div>
              {customerSync.lastError ? (
                <p className="text-[11px] text-destructive">{customerSync.lastError}</p>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              No customer sync yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Pull + progress — primary surface */}
      <Card className={ORDER_CARD_CLASS}>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">Pull order_id range</p>
              <p className="text-[11px] text-muted-foreground">
                No size limit. Example test 1–40 · full history up to ~700k.
              </p>
            </div>
            {activeJob ? (
              <Badge variant={jobBadgeVariant(activeJob.status)}>
                {activeJob.status === 'paused' ? 'stopped' : activeJob.status}
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] text-muted-foreground">
              From
              <Input
                className="mt-1 h-8 w-24"
                name="biz-from-order-id"
                inputMode="numeric"
                autoComplete="nope"
                placeholder="e.g. 1"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              />
            </label>
            <label className="text-[11px] text-muted-foreground">
              To
              <Input
                className="mt-1 h-8 w-24"
                name="biz-to-order-id"
                inputMode="numeric"
                autoComplete="nope"
                placeholder="e.g. 40"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              />
            </label>
            <FormField label="Mode" className="min-w-[9rem] flex-1 sm:flex-none">
              <FormSearchSelect
                value={mode}
                onChange={(v) => setMode(v === 'auto' ? 'auto' : 'manual')}
                searchable={false}
                options={[
                  { value: 'manual', label: 'Manual' },
                  { value: 'auto', label: 'Auto' },
                ]}
              />
            </FormField>
            <Button
              type="button"
              size="sm"
              className="h-8"
              disabled={!connected || starting || jobRunning || syncRunning}
              onClick={() => void startRange()}
            >
              {starting ? 'Starting…' : jobRunning ? 'Running…' : `Start ${mode}`}
            </Button>
            {jobRunning ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="h-8"
                disabled={stopping}
                onClick={() => void stopRange()}
              >
                {stopping ? 'Stopping…' : 'Stop'}
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] text-muted-foreground">
              One order_id
              <Input
                className="mt-1 h-8 w-28"
                name="biz-single-order-id"
                inputMode="numeric"
                autoComplete="nope"
                placeholder="e.g. 12045"
                value={singleOrderId}
                onChange={(e) => setSingleOrderId(e.target.value)}
              />
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={!connected || starting || jobRunning || syncRunning}
              onClick={() => void startSingleOrder()}
            >
              Import one
            </Button>
          </div>

          {!connected ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Open Connect to save Bizmation tokens first.
            </p>
          ) : null}

          {activeJob ? (
            <div className="space-y-2 rounded-md border bg-muted/15 p-2.5">
              <div className="flex items-center justify-between gap-2 pr-12 text-xs">
                <p className="min-w-0 truncate font-medium">
                  {activeJob.fromId}–{activeJob.toId}
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    · {activeJob.mode}
                  </span>
                </p>
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  {etaLabel ? (
                    <span
                      className={cn(
                        'shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
                        activeJob.status === 'paused'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-primary/10 text-primary',
                      )}
                    >
                      {etaLabel}
                    </span>
                  ) : null}
                  <p className="tabular-nums text-muted-foreground">
                    {activeJob.processed.toLocaleString()}/
                    {activeJob.total.toLocaleString()} · {progressPct}%
                  </p>
                </div>
              </div>
              <Progress value={progressPct} className="h-1.5" />
              <div className="flex flex-wrap gap-1.5">
                <StatChip label="Fetched" value={activeJob.fetchedCount} tone="ok" />
                <StatChip label="Missing" value={activeJob.missingCount} tone="warn" />
                <StatChip label="Imported" value={activeJob.importedCount} tone="ok" />
                <StatChip label="Skipped" value={activeJob.skippedCount} />
                <StatChip label="Failed" value={activeJob.failedCount} tone="bad" />
                <StatChip label="Review" value={stagedTotal} />
              </div>
              {activeJob.lastError ? (
                <p className="text-[11px] text-destructive">{activeJob.lastError}</p>
              ) : null}
              {activeJob.missingIds.length ? (
                <p className="break-words text-[11px] text-muted-foreground">
                  Missing sample: {activeJob.missingIds.slice(0, 24).join(', ')}
                  {activeJob.missingIds.length > 24 ? '…' : ''}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              No job yet — set a range and start.
            </p>
          )}

          {jobs.length > 1 ? (
            <p className="text-[11px] text-muted-foreground">
              Recent: {jobs.slice(0, 4).map((j) => `${j.fromId}-${j.toId}`).join(' · ')}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* Product map — compact */}
      <Card className={ORDER_CARD_CLASS}>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2.5')}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium">Map products & variants</p>
              <p className="text-[11px] text-muted-foreground">
                Main catalog only (RM/PM hidden). Auto holds unmapped orders for
                Review & merge; manual merge can still import unmapped lines as text.
              </p>
            </div>
            {bizProducts.length ? (
              <Badge variant={mappedDraftCount ? 'success' : 'warning'}>
                {mappedDraftCount}/{bizProducts.length}
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={discovering || !stagedTotal}
              onClick={() => void scanProducts()}
            >
              {discovering ? 'Scanning…' : 'Scan'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={!bizProducts.length}
              onClick={applySuggestions}
            >
              Suggestions
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8"
              disabled={savingProducts || !bizProducts.length}
              onClick={() => void saveProductMap()}
            >
              {savingProducts ? 'Saving…' : 'Save map'}
            </Button>
          </div>

          {!stagedTotal ? (
            <p className="text-[11px] text-muted-foreground">Pull a range first, then Scan.</p>
          ) : null}

          {bizProducts.length ? (
            <>
              {/* Mobile cards */}
              <div className="space-y-2 md:hidden">
                {bizProducts.map((row) => {
                  const mapped = draftMap[row.key];
                  const product = catalog.find((p) => p.id === mapped?.productId);
                  const variants = product?.variants ?? [];
                  const linked = Boolean(mapped?.productId);
                  return (
                    <div
                      key={row.key}
                      className="space-y-2 rounded-md border p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium leading-snug">{row.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            id {row.bizProductId ?? '—'}
                            {row.variation ? ` · ${row.variation}` : ''}
                            {' · '}seen {row.seenCount}
                          </p>
                        </div>
                        <Badge variant={linked ? 'success' : 'outline'}>
                          {linked ? 'Linked' : 'Text'}
                        </Badge>
                      </div>
                      <FormSearchSelect
                        value={mapped?.productId ?? ''}
                        placeholder="Laam product"
                        searchPlaceholder="Search products…"
                        portal
                        options={[
                          { value: '', label: 'Unmapped' },
                          ...catalog.map((p) => ({
                            value: p.id,
                            label: p.name,
                            description: p.sku || undefined,
                          })),
                        ]}
                        onChange={(productId) => {
                          if (!productId) {
                            setRowMap(row.key, null);
                            return;
                          }
                          const p = catalog.find((c) => c.id === productId);
                          setRowMap(row.key, {
                            productId,
                            variantId:
                              p?.variants.length === 1 ? p.variants[0]!.id : null,
                          });
                        }}
                      />
                      <FormSearchSelect
                        value={mapped?.variantId ?? ''}
                        placeholder="Variant"
                        searchPlaceholder="Search variants…"
                        portal
                        disabled={!mapped?.productId || variants.length === 0}
                        options={[
                          { value: '', label: 'No variant' },
                          ...variants.map((v) => ({
                            value: v.id,
                            label: v.label,
                            description: v.sku || undefined,
                          })),
                        ]}
                        onChange={(variantId) =>
                          setRowMap(row.key, {
                            productId: mapped?.productId ?? '',
                            variantId: variantId || null,
                          })
                        }
                      />
                      {!mapped?.productId && row.suggested?.productId ? (
                        <button
                          type="button"
                          className="text-[11px] text-primary underline"
                          onClick={() => setRowMap(row.key, row.suggested!)}
                        >
                          Use suggestion
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Desktop dense table */}
              <div className="hidden max-h-[28rem] overflow-auto rounded-md border md:block">
                <table className="w-full min-w-[720px] text-xs">
                  <thead>
                    <tr className="sticky top-0 z-[1] border-b bg-muted/70 text-left backdrop-blur">
                      <th className="px-2 py-1.5 font-medium">Bizmation</th>
                      <th className="px-2 py-1.5 font-medium">Seen</th>
                      <th className="px-2 py-1.5 font-medium">Laam product</th>
                      <th className="px-2 py-1.5 font-medium">Variant</th>
                      <th className="px-2 py-1.5 font-medium"> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {bizProducts.map((row) => {
                      const mapped = draftMap[row.key];
                      const product = catalog.find((p) => p.id === mapped?.productId);
                      const variants = product?.variants ?? [];
                      const linked = Boolean(mapped?.productId);
                      return (
                        <tr
                          key={row.key}
                          className="border-b border-border/50 align-top"
                        >
                          <td className="px-2 py-1.5">
                            <p className="font-medium leading-snug">{row.title}</p>
                            <p className="text-muted-foreground">
                              {row.bizProductId ?? '—'}
                              {row.variation ? ` · ${row.variation}` : ''}
                              {row.sku ? ` · ${row.sku}` : ''}
                            </p>
                          </td>
                          <td className="px-2 py-1.5 tabular-nums">{row.seenCount}</td>
                          <td className="px-2 py-1.5 min-w-[220px]">
                            <FormSearchSelect
                              value={mapped?.productId ?? ''}
                              placeholder="Unmapped"
                              searchPlaceholder="Search…"
                              portal
                              options={[
                                { value: '', label: 'Unmapped' },
                                ...catalog.map((p) => ({
                                  value: p.id,
                                  label: p.name,
                                  description: p.sku || undefined,
                                })),
                              ]}
                              onChange={(productId) => {
                                if (!productId) {
                                  setRowMap(row.key, null);
                                  return;
                                }
                                const p = catalog.find((c) => c.id === productId);
                                setRowMap(row.key, {
                                  productId,
                                  variantId:
                                    p?.variants.length === 1
                                      ? p.variants[0]!.id
                                      : null,
                                });
                              }}
                            />
                            {!mapped?.productId && row.suggested?.productId ? (
                              <button
                                type="button"
                                className="mt-1 text-[11px] text-primary underline"
                                onClick={() => setRowMap(row.key, row.suggested!)}
                              >
                                Suggestion
                              </button>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5 min-w-[160px]">
                            <FormSearchSelect
                              value={mapped?.variantId ?? ''}
                              placeholder="No variant"
                              searchPlaceholder="Search…"
                              portal
                              disabled={!mapped?.productId || variants.length === 0}
                              options={[
                                { value: '', label: 'No variant' },
                                ...variants.map((v) => ({
                                  value: v.id,
                                  label: v.label,
                                  description: v.sku || undefined,
                                })),
                              ]}
                              onChange={(variantId) =>
                                setRowMap(row.key, {
                                  productId: mapped?.productId ?? '',
                                  variantId: variantId || null,
                                })
                              }
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <Badge variant={linked ? 'success' : 'outline'}>
                              {linked ? 'OK' : 'Text'}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : stagedTotal ? (
            <p className="text-[11px] text-muted-foreground">
              {stagedTotal.toLocaleString()} staged — click Scan to list products.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* Review / merge */}
      <Card className={ORDER_CARD_CLASS}>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2.5')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">
                {canMerge ? 'Review & merge' : 'Import progress'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {stagedFilter === 'skipped'
                  ? 'Skipped means this Bizmation order is already in Laam. Open the Laam order to check it. The existing order was not changed.'
                  : mode === 'auto'
                    ? 'Auto keeps Missing, Skipped, Failed, and orders that still need mapping. Pulling an order again updates the Laam order with the latest Bizmation data.'
                    : 'Manual keeps every pulled order. Pull again, then merge, to update an order that is already in Laam.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FormSearchSelect
                className="h-8 min-w-[10.5rem]"
                value={stagedFilter}
                onChange={(v) => {
                  setStagedFilter(
                    v === 'unmapped' ||
                      v === 'imported' ||
                      v === 'skipped' ||
                      v === 'failed' ||
                      v === 'missing' ||
                      v === 'staged'
                      ? v
                      : 'all',
                  );
                  setStagedPage(1);
                  setSelected([]);
                }}
                searchable={false}
                options={
                  mode === 'auto'
                    ? [
                        { value: 'all', label: 'Needs attention' },
                        { value: 'unmapped', label: 'Needs mapping' },
                        { value: 'skipped', label: 'Skipped' },
                        { value: 'failed', label: 'Failed' },
                        { value: 'missing', label: 'Missing' },
                      ]
                    : [
                        { value: 'all', label: 'All orders' },
                        { value: 'unmapped', label: 'Needs mapping' },
                        { value: 'skipped', label: 'Skipped' },
                        { value: 'failed', label: 'Failed' },
                        { value: 'missing', label: 'Missing' },
                        { value: 'imported', label: 'Imported' },
                        { value: 'staged', label: 'Waiting' },
                      ]
                }
              />
              {stagedTotal ? (
                <Badge variant="secondary">
                  {stagedFilteredTotal.toLocaleString()}
                  {stagedFilter === 'all'
                    ? mode === 'auto'
                      ? ' leftover'
                      : ' staged'
                    : ` ${stagedFilter}`}
                </Badge>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={clearing || jobRunning}
                onClick={() => setClearOpen(true)}
              >
                Clear Review
              </Button>
            </div>
          </div>

          {!stagedTotal && !staged.length ? (
            <p className="text-[11px] text-muted-foreground">
              {mode === 'auto'
                ? 'Nothing needs attention.'
                : 'Nothing staged yet.'}
            </p>
          ) : !staged.length ? (
            <p className="text-[11px] text-muted-foreground">
              No orders match this filter.
            </p>
          ) : (
            <>
              {canMerge ? (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8"
                    disabled={!selected.length || merging}
                    onClick={() => void mergeSelected()}
                  >
                    {merging && mergeProgress
                      ? `Merging ${mergeProgress.done}/${mergeProgress.total}`
                      : `Merge (${selected.length})`}
                  </Button>
                </div>
              ) : null}

              <div className="max-h-[min(70vh,36rem)] overflow-auto rounded-md border text-xs">
                <table className="w-full min-w-[640px]">
                  <thead>
                    <tr className="sticky top-0 border-b bg-muted/70 text-left backdrop-blur">
                      {canMerge ? (
                        <th className="w-8 px-2 py-1.5">
                          <HeaderSelectCheckbox
                            checked={allMergeableSelected}
                            indeterminate={
                              selectedMergeableCount > 0 && !allMergeableSelected
                            }
                            disabled={!mergeable.length || merging}
                            onChange={toggleSelectAll}
                          />
                        </th>
                      ) : null}
                      <th className="px-2 py-1.5">ID</th>
                      <th className="px-2 py-1.5">Customer</th>
                      <th className="px-2 py-1.5">Status</th>
                      <th className="px-2 py-1.5">Laam order</th>
                      <th className="px-2 py-1.5">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staged.map((row) => (
                      <tr key={row.id} className="border-b border-border/50">
                        {canMerge ? (
                          <td className="w-8 px-2 py-1">
                            <input
                              type="checkbox"
                              aria-label={`Select order ${row.bizOrderId}`}
                              checked={selected.includes(row.id)}
                              disabled={
                                merging ||
                                !row.preview ||
                                (row.status !== 'staged' &&
                                  row.status !== 'failed' &&
                                  row.status !== 'imported' &&
                                  row.status !== 'skipped')
                              }
                              onChange={(e) =>
                                setSelected((prev) =>
                                  e.target.checked
                                    ? [...prev, row.id]
                                    : prev.filter((id) => id !== row.id),
                                )
                              }
                            />
                          </td>
                        ) : null}
                        <td className="px-2 py-1 tabular-nums">{row.bizOrderId}</td>
                        <td className="px-2 py-1">
                          <span className="font-medium">
                            {row.preview?.customerName || '—'}
                          </span>
                          <div className="text-muted-foreground">
                            {row.preview?.customerPhone || '—'}
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <span className="text-muted-foreground">
                            {row.preview?.statusFrom || '—'}
                          </span>
                          {' → '}
                          <span className="font-medium">
                            {row.preview?.statusTo || '—'}
                          </span>
                        </td>
                        <td className="px-2 py-1">
                          {row.crmOrderNumber ? (
                            <div className="space-y-0.5">
                              <StagedCrmLink row={row} />
                              {row.crmOrderDeleted ? (
                                <p className="text-[11px] text-muted-foreground">
                                  Recycle bin
                                </p>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-2 py-1">
                          <Badge variant={stagedBadgeVariant(row.status)}>
                            {row.status}
                          </Badge>
                          {row.status === 'skipped' ? (
                            <p className="mt-0.5 max-w-[16rem] text-[11px] text-muted-foreground">
                              {row.skipReason === 'already_in_recycle_bin'
                                ? 'Already in Laam, now in the recycle bin. Restore it, then import again to update.'
                                : row.skipReason === 'already_in_laam_unresolved'
                                  ? 'Already in Laam, but the matching order could not be found.'
                                  : 'Already in Laam. Import this order again to update it.'}
                            </p>
                          ) : null}
                          {row.error ? (
                            <p className="mt-0.5 text-[11px] text-destructive">
                              {row.error}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <CrmDataTablePagination
                page={stagedPage}
                pageSize={stagedPageSize}
                total={stagedFilteredTotal}
                pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                onPageChange={(page) => setStagedPage(Math.max(1, page))}
                onPageSizeChange={(size) => {
                  setStagedPageSize(clampCrmPageSize(size, 50));
                  setStagedPage(1);
                }}
                showRangeSummary
                className="border-0 bg-transparent px-1 py-0 shadow-none"
              />
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={syncConfirmOpen}
        onOpenChange={(open) => !open && !syncBusy && setSyncConfirmOpen(false)}
        title="Sync tags and status from Bizmation?"
        description="This checks every customer phone in this organization, 50 numbers at a time. Tags and statuses that are not in Laam yet will be created, then applied. Existing tags stay. Name, phone, and address are not changed. For about 5.5 lakh customers this takes around 1 hour 40 minutes."
        confirmLabel={customerSync?.status === 'paused' ? 'Resume sync' : 'Start sync'}
        loading={syncBusy}
        onConfirm={() => startCustomerSync()}
      />

      <ConfirmDialog
        open={clearOpen}
        onOpenChange={(open) => !open && !clearing && setClearOpen(false)}
        title="Clear Review & merge?"
        description="This deletes Review rows from the database. Orders already in Laam stay. Missing ids from earlier pulls will also leave this list. This cannot be undone."
        confirmLabel="Clear Review"
        destructive
        loading={clearing}
        onConfirm={() => clearReview()}
      />

      {/* Connect sidebar */}
      <Sheet open={connectOpen} onOpenChange={setConnectOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col overflow-hidden sm:max-w-md"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Settings2 className="size-4" />
              Connect Bizmation
            </SheetTitle>
            <SheetDescription>
              Tokens stay encrypted. Leave blank to keep saved ones.
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="custom-scrollbar flex-1 space-y-3 overflow-y-auto">
            <Badge variant={connected ? 'success' : 'warning'}>
              {connected ? 'Connected' : 'Tokens needed'}
            </Badge>
            {connected ? (
              <p className="text-xs text-muted-foreground">
                Saved: {config?.accessTokenMasked} / {config?.apiTokenMasked}
              </p>
            ) : null}
            <FormField label="API Access Token">
              <Input
                type="password"
                name="biz-access-token"
                autoComplete="new-password"
                placeholder={connected ? '•••• keep saved' : 'Paste access token'}
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
              />
            </FormField>
            <FormField label="API Token">
              <Input
                type="password"
                name="biz-api-token"
                autoComplete="new-password"
                placeholder={connected ? '•••• keep saved' : 'Paste API token'}
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
              />
            </FormField>
            <FormField
              label="Default import mode"
              hint="Used when starting a new range job."
            >
              <FormSearchSelect
                value={mode}
                onChange={(v) => setMode(v === 'auto' ? 'auto' : 'manual')}
                searchable={false}
                options={[
                  {
                    value: 'manual',
                    label: 'Manual',
                    description: 'Stage first, then merge',
                  },
                  {
                    value: 'auto',
                    label: 'Auto',
                    description: 'Write as each id is fetched',
                  },
                ]}
              />
            </FormField>
          </SheetBody>
          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConnectOpen(false)}
            >
              Close
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveConfig()}>
              {saving ? 'Saving…' : 'Save connection'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Field & status maps sidebar */}
      <Sheet open={mapsOpen} onOpenChange={setMapsOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col overflow-hidden sm:max-w-lg"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Field & status maps</SheetTitle>
            <SheetDescription>
              Defaults match Bizmation&apos;s API. Change only if paths differ.
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="custom-scrollbar flex-1 space-y-4 overflow-y-auto">
            {config ? (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-medium">Field map</p>
                  <div className="space-y-2">
                    {Object.entries(config.fieldMap).map(([key, value]) => (
                      <FormField key={key} label={FIELD_LABELS[key] ?? key}>
                        <Input
                          className="font-mono text-[11px]"
                          name={`biz-field-${key}`}
                          autoComplete="off"
                          value={value}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              fieldMap: {
                                ...config.fieldMap,
                                [key]: e.target.value,
                              },
                            })
                          }
                        />
                      </FormField>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-medium">Status map</p>
                  <div className="space-y-2">
                    {Object.entries(config.statusMap).map(([key, value]) => (
                      <FormField key={key} label={key}>
                        <FormSearchSelect
                          value={value}
                          onChange={(next) =>
                            setConfig({
                              ...config,
                              statusMap: {
                                ...config.statusMap,
                                [key]: next,
                              },
                            })
                          }
                          placeholder={
                            laamStatuses.length ? 'Select Laam status' : 'No statuses'
                          }
                          searchPlaceholder="Search statuses…"
                          portal
                          options={[
                            ...laamStatuses.map((s) => ({
                              value: s.slug,
                              label: s.labelBn
                                ? `${s.label} (${s.labelBn})`
                                : s.label,
                              description: s.slug,
                            })),
                            ...(statusMapExtras.includes(value)
                              ? [
                                  {
                                    value,
                                    label: `Current: ${value}`,
                                    description: 'Not in status list',
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </FormField>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Loading maps…</p>
            )}
          </SheetBody>
          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => setMapsOpen(false)}>
              Close
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveConfig()}>
              {saving ? 'Saving…' : 'Save maps'}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
