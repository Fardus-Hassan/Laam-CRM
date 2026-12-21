'use client';

import * as React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  CrmDataTablePagination,
} from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  bizmationImportApi,
  type BizmationCatalogOption,
  type BizmationDiscoveredProduct,
  type BizmationImportConfig,
  type BizmationImportJob,
  type BizmationProductMapEntry,
  type BizmationStagedItem,
} from '@/features/data-import/api/bizmation-import-api';
import { orderStatusConfigApi } from '@/features/orders/api/order-status-config-api';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';
import type { OrderStatusConfig } from '@laam/types';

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

function StepHeader({
  step,
  title,
  hint,
  badge,
}: {
  step: number;
  title: string;
  hint?: string;
  badge?: React.ReactNode;
}) {
  return (
    <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
              {step}
            </span>
            {title}
          </CardTitle>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {badge}
      </div>
    </CardHeader>
  );
}

function jobBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'outline' {
  if (status === 'completed') return 'success';
  if (status === 'running' || status === 'queued') return 'warning';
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
  return 'outline';
}

export function BizmationImportPanel() {
  const [config, setConfig] = React.useState<BizmationImportConfig | null>(null);
  const [accessToken, setAccessToken] = React.useState('');
  const [apiToken, setApiToken] = React.useState('');
  const [mode, setMode] = React.useState<'auto' | 'manual'>('manual');
  const [fromId, setFromId] = React.useState('1');
  const [toId, setToId] = React.useState('40');
  const [jobs, setJobs] = React.useState<BizmationImportJob[]>([]);
  const [activeJob, setActiveJob] = React.useState<BizmationImportJob | null>(null);
  const [staged, setStaged] = React.useState<BizmationStagedItem[]>([]);
  const [stagedPage, setStagedPage] = React.useState(1);
  const [stagedTotal, setStagedTotal] = React.useState(0);
  const [stagedPageSize, setStagedPageSize] = React.useState(() =>
    clampCrmPageSize(50, 50),
  );
  const [selected, setSelected] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [discovering, setDiscovering] = React.useState(false);
  const [savingProducts, setSavingProducts] = React.useState(false);
  const [bizProducts, setBizProducts] = React.useState<BizmationDiscoveredProduct[]>([]);
  const [catalog, setCatalog] = React.useState<BizmationCatalogOption[]>([]);
  const [draftMap, setDraftMap] = React.useState<Record<string, BizmationProductMapEntry>>(
    {},
  );
  const [mapsOpen, setMapsOpen] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [laamStatuses, setLaamStatuses] = React.useState<OrderStatusConfig[]>([]);

  const loadStaged = React.useCallback(
    async (jobId: string, page: number) => {
      const result = await bizmationImportApi.listStaged(
        jobId,
        page,
        stagedPageSize,
      );
      setStaged(result.items);
      setStagedTotal(result.total);
      setStagedPage(result.page);
      return result;
    },
    [stagedPageSize],
  );

  const refresh = React.useCallback(async () => {
    const [cfg, jobRows, statuses] = await Promise.all([
      bizmationImportApi.getConfig(),
      bizmationImportApi.listJobs(),
      orderStatusConfigApi.list().catch(() => [] as OrderStatusConfig[]),
    ]);
    setConfig(cfg);
    setMode(cfg.mode);
    setJobs(jobRows);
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
    if (!latest) {
      setStaged([]);
      setStagedTotal(0);
      setStagedPage(1);
    }
  }, []);

  React.useEffect(() => {
    void refresh().catch((e) =>
      toast.error(e instanceof Error ? e.message : 'Could not load Bizmation import'),
    );
  }, [refresh]);

  const activeJobId = activeJob?.id ?? null;

  React.useEffect(() => {
    if (!activeJobId) return;
    void loadStaged(activeJobId, stagedPage).catch((e) =>
      toast.error(e instanceof Error ? e.message : 'Could not load staged orders'),
    );
  }, [activeJobId, loadStaged, stagedPage]);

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
        await loadStaged(job.id, stagedPage);
        if (job.status !== 'queued' && job.status !== 'running') {
          setJobs(await bizmationImportApi.listJobs());
        }
      });
    }, 2000);
    return () => clearInterval(t);
  }, [activeJob, loadStaged, stagedPage]);

  function handleStagedPageChange(page: number) {
    setStagedPage(Math.max(1, page));
  }

  function handleStagedPageSizeChange(size: number) {
    setStagedPageSize(clampCrmPageSize(size, 50));
    setStagedPage(1);
  }

  const progressPct =
    activeJob && activeJob.total > 0
      ? Math.min(100, Math.round((activeJob.processed / activeJob.total) * 100))
      : 0;
  const mappedDraftCount = Object.values(draftMap).filter((e) => e?.productId).length;
  const mergeable = staged.filter((r) => r.status === 'staged' || r.status === 'failed');
  const connected = Boolean(config?.hasCredentials);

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
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function scanProducts() {
    setDiscovering(true);
    try {
      const page = await bizmationImportApi.discoverProducts(activeJob?.id);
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
          : 'No products yet — pull a range in step 3 first',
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
    setStarting(true);
    try {
      const job = await bizmationImportApi.startJob({
        fromId: Number(fromId),
        toId: Number(toId),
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

  async function mergeSelected() {
    try {
      const result = await bizmationImportApi.merge(selected);
      toast.success(
        `Merged ${result.imported} · skipped ${result.skipped} · failed ${result.failed}`,
      );
      setSelected([]);
      if (activeJob) {
        await loadStaged(activeJob.id, stagedPage);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Merge failed');
    }
  }

  function selectAllMergeable() {
    setSelected(mergeable.map((r) => r.id));
  }

  return (
    <div className="space-y-4">
      <Card className={ORDER_CARD_CLASS}>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
          <p className="text-sm font-medium">Bizmation → Laam migration</p>
          <p className="text-xs text-muted-foreground">
            Follow the steps below. ~110 order ids/minute. Tags/timeline are not
            available from Bizmation&apos;s public API.
          </p>
          <ol className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-4">
            <li className={cn(connected && 'text-foreground')}>1. Connect + mode</li>
            <li>2. Pull range</li>
            <li>3. Map products</li>
            <li>{mode === 'manual' ? '4. Merge' : '4. Auto writes'}</li>
          </ol>
        </CardContent>
      </Card>

      <Card className={ORDER_CARD_CLASS}>
        <StepHeader
          step={1}
          title="Connect Bizmation"
          hint="Tokens are encrypted. Leave blank to keep the saved ones."
          badge={
            <Badge variant={connected ? 'success' : 'warning'}>
              {connected ? 'Connected' : 'Tokens needed'}
            </Badge>
          }
        />
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          {connected ? (
            <p className="text-xs text-muted-foreground">
              Saved: {config?.accessTokenMasked} / {config?.apiTokenMasked}
            </p>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">API Access Token</span>
              <Input
                type="password"
                placeholder={connected ? '•••• leave blank to keep' : 'Paste access token'}
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-muted-foreground">API Token</span>
              <Input
                type="password"
                placeholder={connected ? '•••• leave blank to keep' : 'Paste API token'}
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium">Import mode</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={cn(
                  'rounded-md border p-3 text-left transition-colors',
                  mode === 'manual'
                    ? 'border-primary bg-primary/5'
                    : 'hover:bg-muted/40',
                )}
              >
                <p className="text-sm font-medium">Manual</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pull &amp; stage first. You review, map products, then merge.
                  Best for the first run.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('auto')}
                className={cn(
                  'rounded-md border p-3 text-left transition-colors',
                  mode === 'auto'
                    ? 'border-primary bg-primary/5'
                    : 'hover:bg-muted/40',
                )}
              >
                <p className="text-sm font-medium">Auto</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Writes orders into Laam as each id is fetched. Use after
                  product map is ready.
                </p>
              </button>
            </div>
          </div>

          <Collapsible open={mapsOpen} onOpenChange={setMapsOpen}>
            <CollapsibleTrigger asChild>
              <Button type="button" size="sm" variant="ghost" className="h-8 px-2">
                {mapsOpen ? (
                  <ChevronDown className="mr-1 h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="mr-1 h-3.5 w-3.5" />
                )}
                Advanced field &amp; status maps
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-3 pt-2">
              <p className="text-xs text-muted-foreground">
                Defaults already match Bizmation&apos;s API. Change only if their
                paths differ.
              </p>
              {config ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium">Field map (Laam ← Bizmation path)</p>
                    <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                      {Object.entries(config.fieldMap).map(([key, value]) => (
                        <label key={key} className="flex items-center gap-2 text-xs">
                          <span
                            className="w-36 shrink-0 truncate text-muted-foreground"
                            title={key}
                          >
                            {FIELD_LABELS[key] ?? key}
                          </span>
                          <Input
                            className="h-8 font-mono text-[11px]"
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
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium">Status map (Bizmation → Laam)</p>
                    <p className="text-[11px] text-muted-foreground">
                      Pick from your Laam order statuses.
                    </p>
                    <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                      {Object.entries(config.statusMap).map(([key, value]) => (
                        <label key={key} className="flex items-center gap-2 text-xs">
                          <span
                            className="w-36 shrink-0 truncate text-muted-foreground"
                            title={key}
                          >
                            {key}
                          </span>
                          <select
                            className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2"
                            value={value}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                statusMap: {
                                  ...config.statusMap,
                                  [key]: e.target.value,
                                },
                              })
                            }
                          >
                            {!value ? (
                              <option value="">— Select status —</option>
                            ) : null}
                            {laamStatuses.map((s) => (
                              <option key={s.slug} value={s.slug}>
                                {s.label}
                                {s.labelBn ? ` (${s.labelBn})` : ''} · {s.slug}
                              </option>
                            ))}
                            {statusMapExtras.includes(value) ? (
                              <option value={value}>
                                Current: {value} (not in status list)
                              </option>
                            ) : null}
                          </select>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </CollapsibleContent>
          </Collapsible>

          <Button type="button" size="sm" disabled={saving} onClick={() => void saveConfig()}>
            {saving ? 'Saving…' : 'Save connection & mode'}
          </Button>
        </CardContent>
      </Card>

      <Card className={ORDER_CARD_CLASS}>
        <StepHeader
          step={2}
          title="Pull order_id range"
          hint="No size limit. Example test: 1–40. Full history can be 1–700000."
          badge={
            activeJob ? (
              <Badge variant={jobBadgeVariant(activeJob.status)}>{activeJob.status}</Badge>
            ) : null
          }
        />
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              From order_id
              <Input
                className="mt-1 h-8 w-28"
                inputMode="numeric"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              />
            </label>
            <label className="text-xs">
              To order_id
              <Input
                className="mt-1 h-8 w-28"
                inputMode="numeric"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              />
            </label>
            <Button
              type="button"
              size="sm"
              disabled={!connected || starting}
              onClick={() => void startRange()}
            >
              {starting ? 'Starting…' : `Start ${mode} pull`}
            </Button>
          </div>
          {!connected ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Save tokens in step 1 before starting a pull.
            </p>
          ) : null}

          {activeJob ? (
            <div className="space-y-2 rounded-md border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="font-medium text-foreground">
                  Job {activeJob.fromId}–{activeJob.toId} · {activeJob.mode}
                </p>
                <p className="tabular-nums text-muted-foreground">
                  {activeJob.processed}/{activeJob.total} ({progressPct}%)
                </p>
              </div>
              <Progress value={progressPct} className="h-2" />
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>Fetched {activeJob.fetchedCount}</span>
                <span>Missing {activeJob.missingCount}</span>
                <span>Imported {activeJob.importedCount}</span>
                <span>Skipped {activeJob.skippedCount}</span>
                <span>Failed {activeJob.failedCount}</span>
              </div>
              {activeJob.lastError ? (
                <p className="text-xs text-destructive">{activeJob.lastError}</p>
              ) : null}
              {activeJob.missingIds.length ? (
                <p className="break-words text-xs text-muted-foreground">
                  Missing sample: {activeJob.missingIds.slice(0, 40).join(', ')}
                  {activeJob.missingIds.length > 40 ? '…' : ''}
                </p>
              ) : null}
            </div>
          ) : null}

          {jobs.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              Recent: {jobs.slice(0, 5).map((j) => `${j.fromId}-${j.toId}`).join(' · ')}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card className={ORDER_CARD_CLASS}>
        <StepHeader
          step={3}
          title="Map products & variants"
          hint="Match Bizmation items to your Laam catalog. Unmapped lines still import as text."
          badge={
            bizProducts.length ? (
              <Badge variant={mappedDraftCount ? 'success' : 'warning'}>
                {mappedDraftCount}/{bizProducts.length} mapped
              </Badge>
            ) : null
          }
        />
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={discovering || !staged.length}
              onClick={() => void scanProducts()}
            >
              {discovering ? 'Scanning…' : 'Scan products from pulled orders'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!bizProducts.length}
              onClick={applySuggestions}
            >
              Apply suggestions
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={savingProducts || !bizProducts.length}
              onClick={() => void saveProductMap()}
            >
              {savingProducts ? 'Saving…' : 'Save product map'}
            </Button>
          </div>
          {!staged.length ? (
            <p className="text-xs text-muted-foreground">
              Pull a range first (step 2). Then scan to list unique products.
            </p>
          ) : null}

          {bizProducts.length ? (
            <div className="max-h-96 overflow-auto rounded-md border text-xs">
              <table className="w-full min-w-[720px]">
                <thead>
                  <tr className="sticky top-0 border-b bg-muted/60 text-left backdrop-blur">
                    <th className="px-2 py-1.5">From Bizmation</th>
                    <th className="px-2 py-1.5">Variant</th>
                    <th className="px-2 py-1.5">Seen</th>
                    <th className="px-2 py-1.5">→ Laam product</th>
                    <th className="px-2 py-1.5">→ Variant</th>
                    <th className="px-2 py-1.5">Link</th>
                  </tr>
                </thead>
                <tbody>
                  {bizProducts.map((row) => {
                    const mapped = draftMap[row.key];
                    const product = catalog.find((p) => p.id === mapped?.productId);
                    const variants = product?.variants ?? [];
                    const linked = Boolean(mapped?.productId);
                    return (
                      <tr key={row.key} className="border-b border-border/50 align-top">
                        <td className="px-2 py-1.5">
                          <div className="font-medium text-foreground">{row.title}</div>
                          <div className="text-muted-foreground">
                            id {row.bizProductId ?? '—'}
                            {row.sku ? ` · sku ${row.sku}` : ''}
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          {row.variation || '—'}
                          <div className="text-muted-foreground">
                            var {row.bizVariationId ?? '—'}
                          </div>
                        </td>
                        <td className="px-2 py-1.5 tabular-nums">{row.seenCount}</td>
                        <td className="px-2 py-1.5">
                          <select
                            className="h-8 w-full max-w-[220px] rounded-md border bg-background px-2"
                            value={mapped?.productId ?? ''}
                            onChange={(e) => {
                              const productId = e.target.value;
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
                          >
                            <option value="">— Unmapped —</option>
                            {catalog.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          {!mapped?.productId && row.suggested?.productId ? (
                            <button
                              type="button"
                              className="mt-1 text-[11px] text-primary underline"
                              onClick={() => setRowMap(row.key, row.suggested!)}
                            >
                              Use suggestion
                            </button>
                          ) : null}
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            className="h-8 w-full max-w-[180px] rounded-md border bg-background px-2"
                            value={mapped?.variantId ?? ''}
                            disabled={!mapped?.productId || variants.length === 0}
                            onChange={(e) =>
                              setRowMap(row.key, {
                                productId: mapped?.productId ?? '',
                                variantId: e.target.value || null,
                              })
                            }
                          >
                            <option value="">— No variant —</option>
                            {variants.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <Badge variant={linked ? 'success' : 'outline'}>
                            {linked ? 'Linked' : 'Text only'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className={ORDER_CARD_CLASS}>
        <StepHeader
          step={4}
          title={mode === 'manual' ? 'Review & merge into Laam' : 'Imported orders (auto)'}
          hint={
            mode === 'manual'
              ? 'Select staged rows, then merge into customers + orders.'
              : 'Auto mode writes as it pulls. Staged list shows progress.'
          }
          badge={
            stagedTotal ? (
              <Badge variant="secondary">
                {stagedTotal.toLocaleString()} staged
              </Badge>
            ) : null
          }
        />
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          {!stagedTotal && !staged.length ? (
            <p className="text-xs text-muted-foreground">
              Nothing staged yet. Start a pull in step 2.
            </p>
          ) : (
            <>
              {mode === 'manual' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!mergeable.length}
                    onClick={selectAllMergeable}
                  >
                    Select page mergeable ({mergeable.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!selected.length}
                    onClick={() => void mergeSelected()}
                  >
                    Merge selected ({selected.length})
                  </Button>
                </div>
              ) : null}
              <div className="max-h-80 overflow-y-auto rounded-md border text-xs">
                <table className="w-full min-w-[560px]">
                  <thead>
                    <tr className="sticky top-0 border-b bg-muted/60 text-left backdrop-blur">
                      {mode === 'manual' ? <th className="px-2 py-1.5"> </th> : null}
                      <th className="px-2 py-1.5">Order id</th>
                      <th className="px-2 py-1.5">Customer</th>
                      <th className="px-2 py-1.5">Status map</th>
                      <th className="px-2 py-1.5">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staged.map((row) => (
                      <tr key={row.id} className="border-b border-border/50">
                        {mode === 'manual' ? (
                          <td className="px-2 py-1.5">
                            <input
                              type="checkbox"
                              aria-label={`Select order ${row.bizOrderId}`}
                              checked={selected.includes(row.id)}
                              disabled={row.status === 'imported'}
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
                        <td className="px-2 py-1.5 tabular-nums">{row.bizOrderId}</td>
                        <td className="px-2 py-1.5">
                          {row.preview?.customerName || '—'}
                          <div className="text-muted-foreground">
                            {row.preview?.customerPhone || '—'}
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          <span className="text-muted-foreground">
                            {row.preview?.statusFrom || '—'}
                          </span>
                          {' → '}
                          <span className="font-medium">
                            {row.preview?.statusTo || '—'}
                          </span>
                        </td>
                        <td className="px-2 py-1.5">
                          <Badge variant={stagedBadgeVariant(row.status)}>
                            {row.status}
                          </Badge>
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
              <div className="border-t px-1 pt-2">
                <CrmDataTablePagination
                  page={stagedPage}
                  pageSize={stagedPageSize}
                  total={stagedTotal}
                  pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                  onPageChange={handleStagedPageChange}
                  onPageSizeChange={handleStagedPageSizeChange}
                  showRangeSummary
                  className="border-0 bg-transparent px-2 py-0 shadow-none"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
