'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  InventoryProductListItem,
  MixerRecipeListItem,
  ProductionBatchResult,
  StockAdjustmentListItem,
  StockAdjustmentRequest,
} from '@laam/types';
import {
  isPackagingCategorySlug,
  isRawMaterialCategorySlug,
} from '@laam/types';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ADJUSTMENT_REASON_LABELS } from '@/features/inventory/config/product-filters';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventoryResponsiveList } from '@/features/inventory/components/inventory-responsive-list';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { useInventoryUnits } from '@/features/inventory/hooks/use-inventory-units';
import { ProductionBatchPanel } from '@/features/inventory/components/production-batch-panel';
import { ProductionLedger } from '@/features/inventory/components/production-ledger';
import { useProductMutations } from '@/features/inventory/hooks/use-product-mutations';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { ExportMenu } from '@/components/export-menu';
import type { TableCell } from '@/lib/export-csv';
import { formatDate } from '@/lib/format';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { cn } from '@/lib/utils';

const INV_LIST_PAGE_SIZES = [10, 25, 50, 100];
const INV_LIST_DEFAULT_PAGE_SIZE = 25;

function InventoryPageLayout({
  title,
  description,
  children,
  exportTable,
  actions,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  exportTable?: { filename: string; headers: string[]; rows: TableCell[][] };
  actions?: React.ReactNode;
}) {
  return (
    <PageShell title="Inventory" description={description}>
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          </div>
          {(actions || exportTable) ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
              {actions}
              {exportTable ? (
                <Can permission="inventory.export">
                  <ExportMenu
                    filename={exportTable.filename}
                    headers={exportTable.headers}
                    rows={exportTable.rows}
                  />
                </Can>
              ) : null}
            </div>
          ) : null}
        </div>
        {children}
      </div>
    </PageShell>
  );
}

export { SuppliersListShell } from '@/features/inventory/components/suppliers-page';
export { PurchaseListShell } from '@/features/inventory/components/purchases-page';
export { PurchaseReturnsListShell } from '@/features/inventory/components/purchase-returns-page';

type AdjustmentCatalogKind = 'fg' | 'rm' | 'pm';

const ADJUSTMENT_KIND_OPTIONS: { value: AdjustmentCatalogKind; label: string }[] = [
  { value: 'fg', label: 'FG — Main product' },
  { value: 'rm', label: 'RM — Raw material' },
  { value: 'pm', label: 'PM — Packaging' },
];

function matchesAdjustmentKind(
  product: InventoryProductListItem,
  kind: AdjustmentCatalogKind,
): boolean {
  const isPm = isPackagingCategorySlug(product.category, product.categoryLabel);
  const isRm = isRawMaterialCategorySlug(product.category, product.categoryLabel);
  if (kind === 'pm') return isPm;
  if (kind === 'rm') return isRm;
  return !isPm && !isRm;
}

export function AdjustmentListShell() {
  const { createAdjustment, isLoading } = useProductMutations();
  const [items, setItems] = React.useState<StockAdjustmentListItem[]>([]);
  const [pending, setPending] = React.useState<StockAdjustmentRequest[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(INV_LIST_DEFAULT_PAGE_SIZE);
  const [loading, setLoading] = React.useState(true);
  const [catalogKind, setCatalogKind] = React.useState<AdjustmentCatalogKind | ''>('');
  const [productId, setProductId] = React.useState('');
  const [variantId, setVariantId] = React.useState('');
  const [variantOptions, setVariantOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [variantsLoading, setVariantsLoading] = React.useState(false);
  const [productsLoading, setProductsLoading] = React.useState(false);
  const [delta, setDelta] = React.useState('1');
  const [reason, setReason] = React.useState<keyof typeof ADJUSTMENT_REASON_LABELS>('count_correction');
  const [note, setNote] = React.useState('');
  const [productOptions, setProductOptions] = React.useState<
    { value: string; label: string }[]
  >([]);

  const loadHistory = React.useCallback(() => {
    setLoading(true);
    void Promise.all([
      inventoryApi.listAdjustments({ page, pageSize }),
      inventoryApi.listAdjustmentRequests({ status: 'pending', page: 1, pageSize: 100 }),
    ])
      .then(([adjustments, requests]) => {
        setItems(adjustments.items);
        setTotal(adjustments.total);
        if (adjustments.page) setPage(adjustments.page);
        if (adjustments.pageSize) setPageSize(adjustments.pageSize);
        setPending(requests.items);
      })
      .catch((error) => {
        setItems([]);
        setPending([]);
        setTotal(0);
        toast.error(error instanceof Error ? error.message : 'Could not load adjustments');
      })
      .finally(() => setLoading(false));
  }, [page, pageSize]);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  React.useEffect(() => {
    setProductId('');
    setVariantId('');
    setVariantOptions([]);
    setProductOptions([]);
    if (!catalogKind) return;

    let cancelled = false;
    setProductsLoading(true);
    const catalog = catalogKind === 'fg' ? 'sellable' : 'materials';
    void inventoryApi
      .listProducts({ page: 1, pageSize: 500, catalog, filter: 'active' })
      .then((products) => {
        if (cancelled) return;
        setProductOptions(
          products.items
            .filter((product) => matchesAdjustmentKind(product, catalogKind))
            .map((product) => ({
              value: product.id,
              label: `${product.sku} — ${product.name} · stock ${product.stock}`,
            })),
        );
      })
      .catch(() => {
        if (!cancelled) setProductOptions([]);
      })
      .finally(() => {
        if (!cancelled) setProductsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [catalogKind]);

  React.useEffect(() => {
    if (!productId) {
      setVariantOptions([]);
      setVariantId('');
      return;
    }
    let cancelled = false;
    setVariantsLoading(true);
    void inventoryApi
      .getProduct(productId)
      .then((detail) => {
        if (cancelled) return;
        const options = (detail?.variants ?? []).map((variant) => ({
          value: variant.id,
          label: `${variant.label} · ${variant.warehouseStock ?? variant.stock} on hand`,
        }));
        setVariantOptions(options);
        setVariantId(options.length === 1 ? options[0]!.value : '');
      })
      .catch(() => {
        if (cancelled) return;
        setVariantOptions([]);
        setVariantId('');
      })
      .finally(() => {
        if (!cancelled) setVariantsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function handleAdjust() {
    const d = Number(delta);
    if (!catalogKind) {
      toast.error('Select FG, RM, or PM first');
      return;
    }
    if (!productId || !variantId || !Number.isFinite(d) || d === 0) {
      toast.error(!variantId ? 'Select a variant' : 'Enter a quantity other than 0');
      return;
    }
    try {
      await createAdjustment({
        productId,
        variantId,
        delta: Math.trunc(d),
        reason,
        note: note.trim() || undefined,
      });
      setNote('');
      setDelta('1');
      loadHistory();
    } catch {
      // Toast is shown by the mutation hook.
    }
  }

  const reasonOptions = (Object.keys(ADJUSTMENT_REASON_LABELS) as (keyof typeof ADJUSTMENT_REASON_LABELS)[]).map(
    (v) => ({ value: v, label: ADJUSTMENT_REASON_LABELS[v] }),
  );

  return (
    <InventoryPageLayout
      title="Stock adjustment"
      description="Choose FG, RM, or PM first — then pick the product. Stock posts only after Purchase Approval."
    >
      <Card className={cn(ORDER_CARD_CLASS, 'min-w-0')}>
        <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
          <CardTitle className="text-sm">Submit adjustment</CardTitle>
          <p className="text-xs text-muted-foreground">
            Select type → product → variant, then submit +/- for approval.
          </p>
        </CardHeader>
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3')}>
          <FormField label="Type" required>
            <FormSearchSelect
              value={catalogKind}
              onChange={(v) => setCatalogKind(v as AdjustmentCatalogKind)}
              options={ADJUSTMENT_KIND_OPTIONS}
              placeholder="FG / RM / PM…"
              searchable={false}
              portal
            />
          </FormField>
          <FormField label="Product" required>
            <FormSearchSelect
              value={productId}
              onChange={setProductId}
              options={productOptions}
              placeholder={
                !catalogKind
                  ? 'Select type first…'
                  : productsLoading
                    ? 'Loading products…'
                    : productOptions.length === 0
                      ? 'No products in this type'
                      : 'Search product…'
              }
              disabled={!catalogKind || productsLoading}
              searchable
              portal
            />
          </FormField>
          <FormField label="Variant" required>
            <FormSearchSelect
              value={variantId}
              onChange={setVariantId}
              options={variantOptions}
              placeholder={
                !productId
                  ? 'Select product first…'
                  : variantsLoading
                    ? 'Loading variants…'
                    : 'Select variant…'
              }
              disabled={!productId || variantsLoading || variantOptions.length === 0}
              searchable={variantOptions.length > 6}
              portal
            />
          </FormField>
          <FormField label="Change (+/−)">
            <FormInput type="number" value={delta} onChange={(e) => setDelta(e.target.value)} />
          </FormField>
          <FormField label="Reason">
            <FormSearchSelect
              value={reason}
              onChange={(v) => setReason(v as typeof reason)}
              options={reasonOptions}
              searchable={false}
              portal
            />
          </FormField>
          <FormField label="Note">
            <FormInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
          </FormField>
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <Can permission="inventory.adjust">
              <Button
                type="button"
                className="w-full sm:w-auto"
                disabled={isLoading || !catalogKind || !productId || !variantId}
                onClick={() => void handleAdjust()}
              >
                Submit for approval
              </Button>
            </Can>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Pending approval ({pending.length})</h3>
        <Button type="button" size="sm" variant="outline" asChild>
          <Link href="/dashboard/inventory/purchase-approval?tab=adjustments">
            Open Purchase Approval
          </Link>
        </Button>
      </div>

      <InventoryResponsiveList
        loading={loading}
        emptyTitle="No pending adjustments"
        emptyDescription="Submitted +/- requests wait here until approved."
        headers={['Request', 'Product', 'Kind', 'Change', 'Reason', 'By', 'Date']}
        rows={pending.map((a) => ({
          id: a.id,
          cells: [
            <span key="n" className="font-mono text-xs">{a.requestNumber}</span>,
            <div key="p" className="min-w-0">
              <p className="truncate font-medium">{a.productName}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {a.variantLabel} · {a.productSku}
              </p>
            </div>,
            <Badge key="k" variant="outline" className="text-[10px] uppercase">
              {a.catalogKind}
            </Badge>,
            <span
              key="d"
              className={cn(
                'font-semibold tabular-nums',
                a.delta > 0 ? 'text-emerald-600' : 'text-red-600',
              )}
            >
              {a.delta > 0 ? `+${a.delta}` : a.delta}
            </span>,
            ADJUSTMENT_REASON_LABELS[a.reason] ?? a.reason,
            a.createdByName ?? '—',
            formatDate(a.createdAt),
          ],
          mobile: (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.productName}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {a.requestNumber} · {a.catalogKind.toUpperCase()}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 font-semibold tabular-nums',
                    a.delta > 0 ? 'text-emerald-600' : 'text-red-600',
                  )}
                >
                  {a.delta > 0 ? `+${a.delta}` : a.delta}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{ADJUSTMENT_REASON_LABELS[a.reason] ?? a.reason}</span>
                <span>{a.createdByName ?? '—'}</span>
                <span>{formatDate(a.createdAt)}</span>
              </div>
            </div>
          ),
        }))}
      />

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Applied history</h3>
        <Button type="button" size="sm" variant="outline" onClick={loadHistory}>
          <RefreshCw className="size-3.5" />
          Refresh
        </Button>
      </div>

      <InventoryResponsiveList
        loading={loading}
        emptyTitle="No applied adjustments yet"
        emptyDescription="Approved requests appear here after stock is posted."
        headers={['Product', 'Before', 'Change', 'After', 'Reason', 'By', 'Date']}
        rows={items.map((a) => ({
          id: a.id,
          cells: [
            <div key="p" className="min-w-0">
              <p className="truncate font-medium">{a.productName}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {a.variantLabel ? `${a.variantLabel} · ` : ''}
                {a.sku}
              </p>
            </div>,
            a.previousStock,
            <span key="d" className={cn('font-semibold tabular-nums', a.delta > 0 ? 'text-emerald-600' : 'text-red-600')}>
              {a.delta > 0 ? `+${a.delta}` : a.delta}
            </span>,
            a.newStock,
            ADJUSTMENT_REASON_LABELS[a.reason],
            a.adjustedBy,
            formatDate(a.adjustedAt),
          ],
          mobile: (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{a.productName}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {a.variantLabel ? `${a.variantLabel} · ` : ''}
                    {a.sku}
                  </p>
                </div>
                <span className={cn('shrink-0 font-semibold tabular-nums', a.delta > 0 ? 'text-emerald-600' : 'text-red-600')}>
                  {a.delta > 0 ? `+${a.delta}` : a.delta}
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{a.previousStock} → {a.newStock}</span>
                <span>{ADJUSTMENT_REASON_LABELS[a.reason]}</span>
                <span>{a.adjustedBy}</span>
                <span>{formatDate(a.adjustedAt)}</span>
              </div>
            </div>
          ),
        }))}
      />
      {total > 0 ? (
        <CrmDataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          pageSizeOptions={INV_LIST_PAGE_SIZES}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null}
    </InventoryPageLayout>
  );
}

export function MixerListShell() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const { defaultCode, units } = useInventoryUnits();
  const [items, setItems] = React.useState<MixerRecipeListItem[]>([]);
  const [recipesTotal, setRecipesTotal] = React.useState(0);
  const [recipesPage, setRecipesPage] = React.useState(1);
  const [recipesPageSize, setRecipesPageSize] = React.useState(INV_LIST_DEFAULT_PAGE_SIZE);
  const [runs, setRuns] = React.useState<ProductionBatchResult[]>([]);
  const [runsTotal, setRunsTotal] = React.useState(0);
  const [runsPage, setRunsPage] = React.useState(1);
  const [runsPageSize, setRunsPageSize] = React.useState(INV_LIST_DEFAULT_PAGE_SIZE);
  const [voidingId, setVoidingId] = React.useState<string | null>(null);
  const [products, setProducts] = React.useState<InventoryProductListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [guideRecipe, setGuideRecipe] = React.useState<MixerRecipeListItem | null>(null);
  const [guideNonce, setGuideNonce] = React.useState(0);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<MixerRecipeListItem | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState('');
  const [outputProductId, setOutputProductId] = React.useState('');
  const [outputQty, setOutputQty] = React.useState('1');
  const [status, setStatus] = React.useState<'active' | 'draft'>('draft');
  const [inputProductId, setInputProductId] = React.useState('');
  const [inputQty, setInputQty] = React.useState('1');
  const [inputUnit, setInputUnit] = React.useState('kg');
  const [recipeInputs, setRecipeInputs] = React.useState<
    { productId: string; quantity: number; unit: string }[]
  >([]);

  const loadRecipes = React.useCallback(() => {
    setLoading(true);
    void inventoryApi
      .listMixerRecipes({ page: recipesPage, pageSize: recipesPageSize })
      .then((recipes) => {
        setItems(recipes.items);
        setRecipesTotal(recipes.total);
        if (recipes.page) setRecipesPage(recipes.page);
        if (recipes.pageSize) setRecipesPageSize(recipes.pageSize);
      })
      .catch((error) => {
        setItems([]);
        setRecipesTotal(0);
        toast.error(error instanceof Error ? error.message : 'Could not load mixer recipes');
      })
      .finally(() => setLoading(false));
  }, [recipesPage, recipesPageSize]);

  const loadRuns = React.useCallback(
    (page = runsPage, pageSize = runsPageSize) => {
      void inventoryApi
        .listProductionRuns({ page, pageSize })
        .then((production) => {
          setRuns(production.items);
          setRunsTotal(production.total);
          setRunsPage(production.page ?? page);
          setRunsPageSize(production.pageSize ?? pageSize);
        })
        .catch(() => {
          setRuns([]);
          setRunsTotal(0);
        });
    },
    [runsPage, runsPageSize],
  );

  React.useEffect(() => {
    loadRecipes();
  }, [loadRecipes]);

  React.useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  React.useEffect(() => {
    void inventoryApi
      .listProducts({ page: 1, pageSize: 100, filter: 'active' })
      .then((productRes) => setProducts(productRes.items))
      .catch(() => setProducts([]));
  }, []);

  function reloadAll() {
    loadRecipes();
    loadRuns();
  }

  const productOptions = products.map((p) => ({
    value: p.id,
    label: `${p.sku} — ${p.name}`,
  }));

  function openCreate() {
    setEditing(null);
    setName('');
    setOutputProductId('');
    setOutputQty('1');
    setStatus('draft');
    setRecipeInputs([]);
    setInputProductId('');
    setInputQty('1');
    setInputUnit(defaultCode('kg'));
    setDialogOpen(true);
  }

  function openEdit(recipe: MixerRecipeListItem) {
    setEditing(recipe);
    setName(recipe.name);
    setOutputProductId(recipe.outputProductId);
    setOutputQty(String(recipe.outputQty));
    setStatus(recipe.status);
    setRecipeInputs(
      recipe.inputs
        .filter((input) => input.productId)
        .map((input) => ({
          productId: input.productId!,
          quantity: input.quantity,
          unit: input.unit?.trim() || defaultCode('kg'),
        })),
    );
    setInputUnit(defaultCode('kg'));
    setDialogOpen(true);
  }

  function addInputLine() {
    const qty = Number(inputQty);
    if (!inputProductId || !Number.isFinite(qty) || qty <= 0) {
      toast.error('Pick a raw product and quantity');
      return;
    }
    const existing = recipeInputs.findIndex((r) => r.productId === inputProductId);
    if (existing >= 0) {
      setRecipeInputs((rows) =>
        rows.map((row, i) =>
          i === existing ? { ...row, quantity: row.quantity + qty, unit: inputUnit } : row,
        ),
      );
    } else {
      setRecipeInputs((rows) => [
        ...rows,
        { productId: inputProductId, quantity: qty, unit: inputUnit },
      ]);
    }
    setInputProductId('');
    setInputQty('1');
  }

  function onPickInputProduct(productId: string) {
    setInputProductId(productId);
    const product = products.find((p) => p.id === productId);
    if (product?.primaryBaseUomCode) {
      setInputUnit(defaultCode(product.primaryBaseUomCode));
    }
  }

  const recipeFormulaPreview = React.useMemo(() => {
    if (!recipeInputs.length) return null;
    const materials = recipeInputs
      .map((row) => {
        const product = products.find((p) => p.id === row.productId);
        return `${row.quantity}${row.unit} ${product?.name ?? 'Material'}`;
      })
      .join(' + ');
    const output = products.find((p) => p.id === outputProductId);
    const outLabel = output ? `${outputQty || '?'}× ${output.name}` : `${outputQty || '?'}× finished`;
    return `${materials} → ${outLabel}`;
  }, [recipeInputs, products, outputProductId, outputQty]);

  async function saveRecipe() {
    const qty = Number(outputQty);
    if (!name.trim() || !outputProductId || !Number.isInteger(qty) || qty < 1 || !recipeInputs.length) {
      toast.error('Name, output product, qty, and at least one input are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        outputProductId,
        outputQty: qty,
        status,
        inputs: recipeInputs,
      };
      if (editing) {
        await inventoryApi.updateMixerRecipe(editing.id, payload);
        toast.success('Recipe updated');
      } else {
        await inventoryApi.createMixerRecipe(payload);
        toast.success('Recipe created');
      }
      setDialogOpen(false);
      reloadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save recipe');
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecipe(recipe: MixerRecipeListItem) {
    const ok = await confirm({
      title: `Delete recipe “${recipe.name}”?`,
      description: 'This saved recipe will be permanently removed.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await inventoryApi.deleteMixerRecipe(recipe.id);
      toast.success('Recipe deleted');
      reloadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete recipe');
    }
  }

  async function voidBatch(run: ProductionBatchResult) {
    if (run.voidedAt) return;
    const ok = await confirm({
      title: `Void batch ${run.batchNumber}?`,
      description:
        'This reverses finished-goods stock and restores raw materials. Cannot be undone twice — only void if the batch was a mistake and finished stock is still available.',
      confirmLabel: 'Void batch',
      destructive: true,
    });
    if (!ok) return;
    setVoidingId(run.id);
    try {
      await inventoryApi.voidProduction(run.id);
      toast.success(`Voided ${run.batchNumber}`);
      loadRuns(runsPage, runsPageSize);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not void batch');
    } finally {
      setVoidingId(null);
    }
  }

  function applyRecipe(recipe: MixerRecipeListItem) {
    setGuideRecipe(recipe);
    setGuideNonce((n) => n + 1);
    toast.success(`Loaded recipe: ${recipe.name}`, {
      description: 'Materials scale with pack quantities. Pick warehouse, then save.',
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <InventoryPageLayout
      title="Production"
      description="Turn raw materials into finished packs. Pick which variant’s stock to use, and see on-hand before you save."
      actions={
        <Can permission="inventory.mixer">
          <Button type="button" size="sm" onClick={openCreate}>
            <Plus className="size-3.5" />
            New recipe
          </Button>
        </Can>
      }
    >
      <ProductionBatchPanel
        guideRecipe={guideRecipe}
        guideNonce={guideNonce}
        recipes={items}
        onCompleted={() => {
          loadRuns(1, runsPageSize);
          loadRecipes();
        }}
      />

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Recipes</h3>
            <span className="text-[11px] text-muted-foreground">{recipesTotal} saved</span>
          </div>
          {loading ? (
            <div className="h-28 animate-pulse rounded-xl border bg-muted/40" />
          ) : !items.length ? (
            <Card className={ORDER_CARD_CLASS}>
              <CardContent className="p-4">
                <p className="text-center text-sm text-muted-foreground">
                  No recipes yet — create one to mix ingredients into a finished SKU.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border/70">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/40 text-[11px] text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Recipe</th>
                    <th className="hidden px-3 py-2 font-medium sm:table-cell">Output</th>
                    <th className="px-3 py-2 font-medium">Materials</th>
                    <th className="px-3 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((recipe) => (
                    <tr key={recipe.id} className="border-t border-border/50">
                      <td className="px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium">{recipe.name}</span>
                          <Badge
                            variant={recipe.status === 'active' ? 'default' : 'secondary'}
                            className="shrink-0"
                          >
                            {recipe.status}
                          </Badge>
                        </div>
                        {recipe.lastMixedAt ? (
                          <p className="text-[10px] text-muted-foreground">
                            Last {formatDate(recipe.lastMixedAt)}
                          </p>
                        ) : null}
                      </td>
                      <td className="hidden px-3 py-2 sm:table-cell">
                        <span className="font-medium tabular-nums">{recipe.outputQty}×</span>{' '}
                        <span className="text-muted-foreground">{recipe.outputProductName}</span>
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {recipe.inputCount} items
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7"
                            variant="outline"
                            onClick={() => applyRecipe(recipe)}
                          >
                            Use
                          </Button>
                          <Can permission="inventory.mixer">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7"
                              variant="ghost"
                              onClick={() => openEdit(recipe)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7"
                              variant="ghost"
                              onClick={() => void deleteRecipe(recipe)}
                            >
                              Delete
                            </Button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {recipesTotal > 0 ? (
            <CrmDataTablePagination
              page={recipesPage}
              pageSize={recipesPageSize}
              total={recipesTotal}
              pageSizeOptions={INV_LIST_PAGE_SIZES}
              onPageChange={setRecipesPage}
              onPageSizeChange={(size) => {
                setRecipesPageSize(size);
                setRecipesPage(1);
              }}
            />
          ) : null}
        </div>

        <div className="space-y-2">
          <ProductionLedger
            runs={runs}
            total={runsTotal}
            onVoid={(run) => void voidBatch(run)}
            voidingId={voidingId}
          />
          {runsTotal > 0 ? (
            <CrmDataTablePagination
              page={runsPage}
              pageSize={runsPageSize}
              total={runsTotal}
              pageSizeOptions={INV_LIST_PAGE_SIZES}
              onPageChange={setRunsPage}
              onPageSizeChange={(size) => {
                setRunsPageSize(size);
                setRunsPage(1);
              }}
            />
          ) : null}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="gap-0 overflow-visible p-0 sm:max-w-xl">
          <DialogHeader className="space-y-1 border-b border-border/60 px-5 py-4 text-left">
            <DialogTitle>{editing ? 'Edit recipe' : 'New recipe'}</DialogTitle>
            <DialogDescription>
              Save a mix template. When you use it later, materials scale with pack quantities.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[min(72vh,620px)] space-y-4 overflow-y-auto overflow-x-visible px-5 py-4">
            <section className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                1. Finished product
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Recipe name" required className="sm:col-span-2">
                  <FormInput
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Modho kalo Jira mix"
                  />
                </FormField>
                <FormField label="Output product" required className="sm:col-span-2">
                  <FormSearchSelect
                    value={outputProductId}
                    onChange={(id) => {
                      setOutputProductId(id);
                      if (!name.trim()) {
                        const product = products.find((p) => p.id === id);
                        if (product) setName(`${product.name} recipe`);
                      }
                    }}
                    options={productOptions}
                    placeholder="Select finished product…"
                    portal
                  />
                </FormField>
                <FormField
                  label="Base output qty"
                  required
                  hint="Scales with pack quantities on production."
                >
                  <FormInput
                    type="number"
                    min={1}
                    value={outputQty}
                    onChange={(e) => setOutputQty(e.target.value)}
                  />
                </FormField>
                <FormField label="Status">
                  <div className="flex h-8 overflow-hidden rounded-md border border-border/70">
                    {(
                      [
                        { value: 'draft', label: 'Draft' },
                        { value: 'active', label: 'Active' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={cn(
                          'flex-1 text-sm transition-colors',
                          status === opt.value
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-background text-muted-foreground hover:bg-muted/50',
                        )}
                        onClick={() => setStatus(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </FormField>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-end justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  2. Raw materials
                </p>
                <span className="text-[11px] text-muted-foreground">
                  {recipeInputs.length} item{recipeInputs.length === 1 ? '' : 's'}
                </span>
              </div>

              {recipeInputs.length ? (
                <ul className="divide-y divide-border/50 rounded-md border border-border/70">
                  {recipeInputs.map((row, index) => {
                    const product = products.find((p) => p.id === row.productId);
                    return (
                      <li
                        key={`${row.productId}-${index}`}
                        className="flex items-center gap-2 bg-background/40 px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {product?.name ?? 'Material'}
                          </p>
                          {product?.sku ? (
                            <p className="font-mono text-[10px] text-muted-foreground">
                              {product.sku}
                            </p>
                          ) : null}
                        </div>
                        <FormInput
                          type="number"
                          min={0.0001}
                          step="any"
                          className="h-8 w-[4.5rem]"
                          value={String(row.quantity)}
                          onChange={(e) => {
                            const qty = Number(e.target.value);
                            setRecipeInputs((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? {
                                      ...r,
                                      quantity: Number.isFinite(qty) && qty > 0 ? qty : r.quantity,
                                    }
                                  : r,
                              ),
                            );
                          }}
                        />
                        <select
                          className="h-8 w-16 shrink-0 rounded-md border border-input bg-background px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          value={row.unit}
                          onChange={(e) =>
                            setRecipeInputs((rows) =>
                              rows.map((r, i) =>
                                i === index ? { ...r, unit: e.target.value } : r,
                              ),
                            )
                          }
                          aria-label="Unit"
                        >
                          {units.map((u) => (
                            <option key={u.code} value={u.code}>
                              {u.code}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setRecipeInputs((rows) => rows.filter((_, i) => i !== index))
                          }
                          aria-label="Remove material"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="rounded-md border border-dashed border-border/70 px-3 py-3 text-center text-xs text-muted-foreground">
                  No materials yet. Add each raw product below.
                </div>
              )}

              <div className="rounded-md border border-border/70 bg-muted/20 p-2.5">
                <p className="mb-2 text-[11px] font-medium text-muted-foreground">Add material</p>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_4rem_auto]">
                  <FormSearchSelect
                    value={inputProductId}
                    onChange={onPickInputProduct}
                    options={productOptions}
                    placeholder="Raw product…"
                    portal
                  />
                  <FormInput
                    type="number"
                    min={0.0001}
                    step="any"
                    value={inputQty}
                    onChange={(e) => setInputQty(e.target.value)}
                    placeholder="Qty"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addInputLine();
                      }
                    }}
                  />
                  <select
                    className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={inputUnit || defaultCode('kg')}
                    onChange={(e) => setInputUnit(e.target.value)}
                    aria-label="Unit"
                  >
                    {units.map((u) => (
                      <option key={u.code} value={u.code}>
                        {u.code}
                      </option>
                    ))}
                  </select>
                  <Button type="button" variant="outline" className="h-8" onClick={addInputLine}>
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            </section>

            {recipeFormulaPreview ? (
              <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">Formula: </span>
                {recipeFormulaPreview}
              </div>
            ) : null}
          </div>

          <DialogFooter className="border-t border-border/60 px-5 py-3 sm:justify-between">
            <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void saveRecipe()}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create recipe'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </InventoryPageLayout>
  );
}
