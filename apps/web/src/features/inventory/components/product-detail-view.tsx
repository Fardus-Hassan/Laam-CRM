'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Package, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type {
  InventoryProductDetail,
  ProductActivityItem,
  ProductStatus,
  ProductVariant,
  StockMovement,
} from '@laam/types';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table/crm-data-table-pagination';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { StockStatusBadge } from '@/features/inventory/components/shared/stock-status-badge';
import { PRODUCT_STATUS_LABELS } from '@/features/inventory/config/product-filters';
import { useOrgCategoryOptions } from '@/features/settings/hooks/use-org-categories';
import { productBrandsApi } from '@/features/settings/api/product-brands-api';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { useProductMutations } from '@/features/inventory/hooks/use-product-mutations';
import { useInventoryUnits } from '@/features/inventory/hooks/use-inventory-units';
import { ProductImageField } from '@/features/inventory/components/create-product-page';
import { stripMerchandisingTags } from '@/features/inventory/lib/product-merchandising';
import { ORDER_CARD_CLASS } from '@/features/orders/components/create-order/section-layout';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type ProductDetailViewProps = {
  productId: string;
};

const STATUS_OPTIONS = (Object.keys(PRODUCT_STATUS_LABELS) as ProductStatus[]).map((value) => ({
  value,
  label: PRODUCT_STATUS_LABELS[value],
}));

const DETAIL_LIST_PAGE_SIZES = [5, 10, 25, 50];

function emptyVariant(skuBase: string, baseUomCode = 'pcs'): ProductVariant {
  return {
    id: `new-${Date.now()}`,
    label: 'Standard',
    sku: `${skuBase}-STD`,
    baseUomCode,
    salePrice: 0,
    stock: 0,
    reorderLevel: 5,
    weightKg: 0.5,
  };
}

export function ProductDetailView({ productId }: ProductDetailViewProps) {
  const router = useRouter();
  const {
    updateProduct,
    deleteProduct,
    restoreProduct,
    hardDeleteProduct,
    uploadProductImage,
    isLoading,
  } = useProductMutations();
  const { unitOptions, defaultCode } = useInventoryUnits();
  const categoryOptions = useOrgCategoryOptions('product', 'sellable');
  const [brandOptions, setBrandOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [product, setProduct] = React.useState<InventoryProductDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [movements, setMovements] = React.useState<StockMovement[]>([]);
  const [movementsTotal, setMovementsTotal] = React.useState(0);
  const [movementsPage, setMovementsPage] = React.useState(1);
  const [movementsPageSize, setMovementsPageSize] = React.useState(10);
  const [movementsLoading, setMovementsLoading] = React.useState(false);
  const [movementsError, setMovementsError] = React.useState<string | null>(null);
  const [activities, setActivities] = React.useState<ProductActivityItem[]>([]);
  const [activitiesTotal, setActivitiesTotal] = React.useState(0);
  const [activitiesPage, setActivitiesPage] = React.useState(1);
  const [activitiesPageSize, setActivitiesPageSize] = React.useState(10);
  const [activitiesLoading, setActivitiesLoading] = React.useState(false);
  const [activitiesError, setActivitiesError] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [purgeOpen, setPurgeOpen] = React.useState(false);
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [draft, setDraft] = React.useState({
    name: '',
    sku: '',
    description: '',
    notes: '',
    status: 'active' as ProductStatus,
    brandId: '',
    category: '',
    reorderLevel: 5,
    imageUrl: '',
    variants: [] as ProductVariant[],
  });

  const loadMovements = React.useCallback(
    async (page: number, pageSize: number) => {
      setMovementsLoading(true);
      setMovementsError(null);
      try {
        const movementData = await inventoryApi.listStockMovements(productId, {
          page,
          pageSize,
        });
        setMovements(movementData.items);
        setMovementsTotal(movementData.total);
        setMovementsPage(movementData.page);
        setMovementsPageSize(movementData.pageSize);
      } catch (error) {
        setMovements([]);
        setMovementsTotal(0);
        setMovementsError(
          error instanceof Error ? error.message : 'Could not load stock movements',
        );
      } finally {
        setMovementsLoading(false);
      }
    },
    [productId],
  );

  const loadActivities = React.useCallback(
    async (page: number, pageSize: number) => {
      setActivitiesLoading(true);
      setActivitiesError(null);
      try {
        const activityData = await inventoryApi.listProductActivities(productId, {
          page,
          pageSize,
        });
        setActivities(activityData.items);
        setActivitiesTotal(activityData.total);
        setActivitiesPage(activityData.page);
        setActivitiesPageSize(activityData.pageSize);
      } catch (error) {
        setActivities([]);
        setActivitiesTotal(0);
        setActivitiesError(
          error instanceof Error ? error.message : 'Could not load activity',
        );
      } finally {
        setActivitiesLoading(false);
      }
    },
    [productId],
  );

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await inventoryApi.getProduct(productId, { includeDeleted: true });
      setProduct(data);
      if (data) {
        setDraft({
          name: data.name,
          sku: data.sku,
          description: data.description ?? '',
          notes: data.notes ?? '',
          status: data.status,
          brandId: data.brandId ?? '',
          category: data.category,
          reorderLevel: data.reorderLevel,
          imageUrl: data.imageUrl ?? '',
          variants: data.variants.map((v) => ({ ...v })),
        });
        setPendingFile(null);
        await Promise.all([loadMovements(1, 10), loadActivities(1, 10)]);
      } else {
        setMovements([]);
        setMovementsTotal(0);
        setActivities([]);
        setActivitiesTotal(0);
      }
    } catch (error) {
      setProduct(null);
      setLoadError(error instanceof Error ? error.message : 'Could not load product');
    } finally {
      setLoading(false);
    }
  }, [productId, loadMovements, loadActivities]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    void productBrandsApi.list().then((brands) => {
      setBrandOptions(
        brands
          .filter((b) => b.isActive)
          .map((b) => ({ value: b.id, label: b.name })),
      );
    });
  }, []);

  function patchVariant(index: number, values: Partial<ProductVariant>) {
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((variant, i) =>
        i === index ? { ...variant, ...values } : variant,
      ),
    }));
  }

  async function changeCategory(categorySlug: string) {
    if (!product || categorySlug === product.category) return;
    const selected = categoryOptions.find((c) => c.value === categorySlug);
    await updateProduct(product.id, {
      category: categorySlug,
      categoryId: selected?.id,
    });
    void load();
  }

  async function changeBrand(brandId: string) {
    if (!product || brandId === (product.brandId ?? '')) return;
    await updateProduct(product.id, { brandId: brandId || null });
    void load();
  }

  async function changeStatus(status: ProductStatus) {
    if (!product || status === product.status) return;
    await updateProduct(product.id, { status });
    void load();
  }

  async function handleSave() {
    if (!product) return;
    if (!draft.name.trim() || !draft.sku.trim()) {
      toast.error('Name and SKU are required');
      return;
    }
    if (!draft.variants.length || draft.variants.some((v) => v.salePrice <= 0 || !v.sku.trim())) {
      toast.error('Each variant needs a SKU and sale price');
      return;
    }
    const skus = draft.variants.map((variant) => variant.sku.trim().toUpperCase());
    if (new Set(skus).size !== skus.length) {
      toast.error('Variant SKUs must be unique');
      return;
    }
    const selectedCategory = categoryOptions.find((c) => c.value === draft.category);
    await updateProduct(product.id, {
      name: draft.name.trim(),
      sku: draft.sku.trim().toUpperCase(),
      description: draft.description.trim() || undefined,
      notes: draft.notes.trim() || undefined,
      status: draft.status,
      brandId: draft.brandId || null,
      category: draft.category || undefined,
      categoryId: selectedCategory?.id,
      reorderLevel: draft.reorderLevel,
      imageUrl: draft.imageUrl.startsWith('data:') ? undefined : draft.imageUrl || undefined,
      tags: stripMerchandisingTags(product.tags),
        variants: draft.variants.map((v) => ({
          id: v.id,
          label: v.label.trim() || 'Standard',
          sku: v.sku.trim().toUpperCase(),
          // Send code only — stale baseUomId would otherwise keep the old unit.
          baseUomCode: v.baseUomCode || defaultCode('pcs'),
          salePrice: v.salePrice,
          // Stock / cost come from FG Store & production — not editable here.
          stock: v.stock,
          reorderLevel: v.reorderLevel,
          weightKg: v.weightKg ?? 0.5,
        })),
    });
    if (pendingFile) {
      await uploadProductImage(product.id, pendingFile);
    }
    toast.success('Product updated');
    setEditing(false);
    void load();
  }

  async function handleDelete() {
    if (!product) return;
    await deleteProduct(product.id);
    setDeleteOpen(false);
    router.push('/dashboard/inventory/products');
  }

  async function handleRestore() {
    if (!product) return;
    await restoreProduct(product.id);
    await load();
  }

  async function handlePurge() {
    if (!product) return;
    await hardDeleteProduct(product.id);
    setPurgeOpen(false);
    router.push('/dashboard/recycle-bin');
  }

  if (loading) {
    return <p className="p-4 text-sm text-muted-foreground">Loading product…</p>;
  }

  if (!product) {
    return (
      <PageShell
        title={loadError ? 'Could not load product' : 'Product not found'}
        description={loadError ?? 'This product may have been removed.'}
      >
        <Button type="button" variant="outline" asChild>
          <Link href="/dashboard/inventory/products">Back to products</Link>
        </Button>
      </PageShell>
    );
  }

  const isArchived = Boolean(product.deletedAt);
  const showEditor = editing && !isArchived;
  const display = showEditor
    ? draft
    : {
        name: product.name,
        sku: product.sku,
        description: product.description ?? '',
        notes: product.notes ?? '',
        status: product.status,
        brandId: product.brandId ?? '',
        category: product.category,
        reorderLevel: product.reorderLevel,
        imageUrl: product.imageUrl ?? '',
        variants: product.variants,
      };

  return (
    <PageShell
      title={product.name}
      description={
        isArchived
          ? `SKU ${product.sku} · Archived ${formatDateTime(product.deletedAt!)}`
          : `SKU ${product.sku}`
      }
      breadcrumbs={[
        { label: 'Inventory', href: '/dashboard/inventory/products' },
        { label: product.name },
      ]}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <InventorySubNav />

        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold tracking-tight">{product.name}</h2>
              {isArchived ? <Badge variant="destructive">Archived</Badge> : null}
              <Badge variant="secondary">{PRODUCT_STATUS_LABELS[product.status]}</Badge>
              <StockStatusBadge status={product.stockStatus} />
            </div>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              FG stock {product.stock} · sale from {formatCurrency(product.salePriceMin)}
              {product.costPrice != null
                ? ` · cost ${formatCurrency(product.costPrice)}`
                : ''}
              {isArchived ? ` · Archived ${formatDateTime(product.deletedAt!)}` : ''}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            <Button type="button" variant="outline" className="w-full shrink-0 sm:w-auto" asChild>
              <Link href={isArchived ? '/dashboard/recycle-bin' : '/dashboard/inventory/products'}>
                <ArrowLeft className="size-4" />
                Back
              </Link>
            </Button>
            {isArchived ? (
              <Can permission="inventory.delete">
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  disabled={isLoading}
                  onClick={() => void handleRestore()}
                >
                  Restore product
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full text-destructive sm:w-auto"
                  disabled={isLoading}
                  onClick={() => setPurgeOpen(true)}
                >
                  <Trash2 className="size-4" />
                  Delete permanently
                </Button>
              </Can>
            ) : showEditor ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setEditing(false);
                    void load();
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="w-full sm:min-w-[10rem] sm:w-auto"
                  disabled={isLoading}
                  onClick={() => void handleSave()}
                >
                  {isLoading ? 'Saving…' : 'Save changes'}
                </Button>
              </>
            ) : (
              <>
                <Can permission="inventory.edit">
                  <Button
                    type="button"
                    className="w-full sm:w-auto"
                    onClick={() => setEditing(true)}
                  >
                    Edit product
                  </Button>
                </Can>
                <Can permission="inventory.delete">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full text-destructive sm:w-auto"
                    disabled={isLoading}
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="size-4" />
                    Archive
                  </Button>
                </Can>
              </>
            )}
          </div>
        </div>

        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden')}>
            <CardHeader className="border-b px-4 py-3 sm:px-5">
              <CardTitle className="text-base font-semibold">Product</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <FormField label="Image">
                {showEditor ? (
                  <ProductImageField
                    compact
                    imageUrl={draft.imageUrl}
                    onChange={(imageUrl) => setDraft((c) => ({ ...c, imageUrl }))}
                    onFileChange={setPendingFile}
                  />
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="relative size-24 shrink-0 overflow-hidden rounded-xl border bg-muted sm:size-28">
                      {display.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote / data URLs
                        <img
                          src={display.imageUrl}
                          alt={display.name}
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center text-muted-foreground">
                          <Package className="size-7" />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </FormField>

              <FormField label="Product name" required={showEditor}>
                <FormInput
                  value={display.name}
                  disabled={!showEditor}
                  onChange={(e) => setDraft((c) => ({ ...c, name: e.target.value }))}
                  className="h-11 text-base"
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="SKU" required={showEditor}>
                  <FormInput
                    value={display.sku}
                    disabled={!showEditor}
                    onChange={(e) =>
                      setDraft((c) => ({ ...c, sku: e.target.value.toUpperCase() }))
                    }
                    className="h-11"
                  />
                </FormField>
                <FormField label="Brand">
                  <FormSearchSelect
                    value={display.brandId}
                    onChange={(v) => {
                      if (showEditor) setDraft((c) => ({ ...c, brandId: v }));
                      else void changeBrand(v);
                    }}
                    options={[{ value: '', label: 'No brand' }, ...brandOptions]}
                    searchable={false}
                    disabled={isArchived}
                  />
                </FormField>
                <FormField label="Category">
                  <FormSearchSelect
                    value={display.category}
                    onChange={(v) => {
                      if (showEditor) setDraft((c) => ({ ...c, category: v }));
                      else void changeCategory(v);
                    }}
                    options={categoryOptions}
                    searchable={false}
                    disabled={isArchived}
                  />
                </FormField>
                <FormField label="Status">
                  <FormSearchSelect
                    value={display.status}
                    onChange={(v) => {
                      if (showEditor) setDraft((c) => ({ ...c, status: v as ProductStatus }));
                      else void changeStatus(v as ProductStatus);
                    }}
                    options={STATUS_OPTIONS}
                    searchable={false}
                    disabled={isArchived}
                  />
                </FormField>
              </div>

              <FormField label="Description">
                <FormTextarea
                  rows={2}
                  value={display.description}
                  disabled={!showEditor}
                  onChange={(e) => setDraft((c) => ({ ...c, description: e.target.value }))}
                  placeholder="Short catalog description…"
                  className="min-h-[4.5rem] resize-y text-sm"
                />
              </FormField>
              <FormField label="Notes (internal)">
                <FormTextarea
                  rows={2}
                  value={display.notes}
                  disabled={!showEditor}
                  onChange={(e) => setDraft((c) => ({ ...c, notes: e.target.value }))}
                  placeholder="Shelf life, packing tips…"
                  className="min-h-[4.5rem] resize-y text-sm"
                />
              </FormField>
            </CardContent>
          </Card>

          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden')}>
            <CardHeader className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold">Variants &amp; price</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Sale price per pack — stock from FG after production
                </p>
              </div>
              {showEditor ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() =>
                    setDraft((c) => ({
                      ...c,
                      variants: [
                        ...c.variants,
                        {
                          ...emptyVariant(c.sku || product.sku, defaultCode('pcs')),
                          id: `new-${Date.now()}`,
                          label: `Variant ${c.variants.length + 1}`,
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="size-4" />
                  Add variant
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-5">
              {display.variants.map((variant, index) => (
                <div
                  key={variant.id}
                  className="rounded-xl border border-border/70 bg-muted/15 p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Variant {index + 1}</p>
                    {showEditor && draft.variants.length > 1 ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-9 shrink-0 text-destructive"
                        onClick={() =>
                          setDraft((c) => ({
                            ...c,
                            variants: c.variants.filter((_, i) => i !== index),
                          }))
                        }
                        aria-label={`Remove variant ${index + 1}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <FormField label="Label">
                      <FormInput
                        value={variant.label}
                        disabled={!showEditor}
                        onChange={(e) => patchVariant(index, { label: e.target.value })}
                        className="h-11"
                      />
                    </FormField>
                    <FormField label="Variant SKU">
                      <FormInput
                        value={variant.sku}
                        disabled={!showEditor}
                        onChange={(e) =>
                          patchVariant(index, { sku: e.target.value.toUpperCase() })
                        }
                        className="h-11"
                      />
                    </FormField>
                    <FormField label="Base unit">
                      <FormSearchSelect
                        value={variant.baseUomCode ?? defaultCode('pcs')}
                        onChange={(code) =>
                          patchVariant(index, {
                            baseUomCode: code,
                            baseUomId: undefined,
                            baseUomName: undefined,
                          })
                        }
                        options={unitOptions}
                        searchable
                        disabled={!showEditor}
                      />
                    </FormField>
                    <FormField label="Sale price (৳)" required={showEditor}>
                      <FormInput
                        type="number"
                        min={0}
                        value={variant.salePrice || ''}
                        disabled={!showEditor}
                        onChange={(e) =>
                          patchVariant(index, { salePrice: Number(e.target.value) || 0 })
                        }
                        className="h-11 text-base"
                      />
                    </FormField>
                    <FormField
                      label="Cost price (৳)"
                      hint="Locked from last purchase/production approve"
                    >
                      <FormInput
                        type="number"
                        min={0}
                        value={variant.costPrice ?? ''}
                        disabled={!showEditor}
                        onChange={(e) =>
                          patchVariant(index, {
                            costPrice:
                              e.target.value === ''
                                ? undefined
                                : Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="h-11 text-base"
                        placeholder="From approve"
                      />
                    </FormField>
                    <FormField label="Reorder level">
                      <FormInput
                        type="number"
                        min={0}
                        value={variant.reorderLevel}
                        disabled={!showEditor}
                        onChange={(e) =>
                          patchVariant(index, { reorderLevel: Number(e.target.value) || 0 })
                        }
                        className="h-11"
                      />
                    </FormField>
                    <FormField label="Weight (kg)">
                      <FormInput
                        type="number"
                        min={0.01}
                        step={0.01}
                        value={variant.weightKg ?? 0.5}
                        disabled={!showEditor}
                        onChange={(e) =>
                          patchVariant(index, {
                            weightKg: Math.max(0.01, Number(e.target.value) || 0.5),
                          })
                        }
                        className="h-11"
                      />
                    </FormField>
                    <FormField
                      label="Stock (FG Store)"
                      hint="Read-only — from FG Store after production"
                    >
                      <FormInput
                        type="number"
                        value={variant.warehouseStock ?? variant.stock}
                        disabled
                        readOnly
                        className="h-11"
                      />
                    </FormField>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden')}>
            <CardHeader className="border-b px-4 py-3 sm:px-5">
              <CardTitle className="text-base font-semibold">Stock movements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              <div className="max-h-[28rem] overflow-y-auto px-4 pt-3 sm:px-5">
                {movementsError ? (
                  <p className="pb-2 text-sm text-destructive">{movementsError}</p>
                ) : movementsLoading && movements.length === 0 ? (
                  <p className="pb-2 text-sm text-muted-foreground">Loading…</p>
                ) : movements.length === 0 ? (
                  <p className="pb-2 text-sm text-muted-foreground">No stock movements yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {movements.map((movement) => (
                      <li
                        key={movement.id}
                        className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 py-2 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium leading-snug">
                            {movement.variantLabel ?? movement.variantSku ?? 'Variant'} ·{' '}
                            <span
                              className={
                                movement.delta > 0 ? 'text-emerald-600' : 'text-destructive'
                              }
                            >
                              {movement.delta > 0 ? '+' : ''}
                              {movement.delta}
                            </span>
                          </p>
                          <p className="truncate text-xs leading-snug text-muted-foreground">
                            {movement.previousStock} → {movement.newStock} · {movement.reason}
                            {movement.note ? ` · ${movement.note}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-[11px] leading-snug text-muted-foreground">
                          <p>{formatDateTime(movement.createdAt)}</p>
                          {movement.actorName ? (
                            <p className="max-w-[9rem] truncate">{movement.actorName}</p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {movementsTotal > 0 ? (
                <CrmDataTablePagination
                  page={movementsPage}
                  pageSize={movementsPageSize}
                  total={movementsTotal}
                  pageSizeOptions={DETAIL_LIST_PAGE_SIZES}
                  onPageChange={(page) => {
                    void loadMovements(page, movementsPageSize);
                  }}
                  onPageSizeChange={(size) => {
                    void loadMovements(1, size);
                  }}
                />
              ) : null}
            </CardContent>
          </Card>

          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden')}>
            <CardHeader className="border-b px-4 py-3 sm:px-5">
              <CardTitle className="text-base font-semibold">Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-0 p-0">
              <div className="max-h-[28rem] overflow-y-auto px-4 pt-3 sm:px-5">
                {activitiesError ? (
                  <p className="pb-2 text-sm text-destructive">{activitiesError}</p>
                ) : activitiesLoading && activities.length === 0 ? (
                  <p className="pb-2 text-sm text-muted-foreground">Loading…</p>
                ) : activities.length === 0 ? (
                  <p className="pb-2 text-sm text-muted-foreground">No activity yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {activities.map((activity) => (
                      <li key={activity.id} className="py-2 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-0.5">
                          <p className="min-w-0 flex-1 truncate font-medium leading-snug">
                            {activity.label}
                          </p>
                          <p className="shrink-0 text-[11px] leading-snug text-muted-foreground">
                            {formatDateTime(activity.timestamp)}
                          </p>
                        </div>
                        {activity.description ? (
                          <p className="truncate text-xs leading-snug text-muted-foreground">
                            {activity.description}
                          </p>
                        ) : null}
                        {activity.actorName ? (
                          <p className="truncate text-[11px] leading-snug text-muted-foreground">
                            By {activity.actorName}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {activitiesTotal > 0 ? (
                <CrmDataTablePagination
                  page={activitiesPage}
                  pageSize={activitiesPageSize}
                  total={activitiesTotal}
                  pageSizeOptions={DETAIL_LIST_PAGE_SIZES}
                  onPageChange={(page) => {
                    void loadActivities(page, activitiesPageSize);
                  }}
                  onPageSizeChange={(size) => {
                    void loadActivities(1, size);
                  }}
                />
              ) : null}
            </CardContent>
          </Card>
        </div>

        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Archive product?"
          description={`Archive “${product.name}”? It will move to the recycle bin and can be restored later.`}
          confirmLabel="Archive product"
          destructive
          loading={isLoading}
          onConfirm={handleDelete}
        />
        <ConfirmDialog
          open={purgeOpen}
          onOpenChange={setPurgeOpen}
          title="Delete permanently?"
          description={`Permanently delete “${product.name}”? This cannot be undone.`}
          confirmLabel="Delete permanently"
          destructive
          loading={isLoading}
          onConfirm={handlePurge}
        />
      </div>
    </PageShell>
  );
}
