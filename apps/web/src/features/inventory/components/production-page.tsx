'use client';

import * as React from 'react';
import type {
  InventoryProductDetail,
  InventoryProductListItem,
  MixerRecipeListItem,
  ProductionBatchResult,
  ProductionFloorLine,
} from '@laam/types';
import {
  ArrowRight,
  Check,
  ClipboardList,
  Factory,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { FormField } from '@/components/form/form-field';
import { FormInput } from '@/components/form/form-input';
import { FormSearchSelect } from '@/components/form/form-search-select';
import { FormTextarea } from '@/components/form/form-textarea';
import { PageShell } from '@/components/layout/page-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { inventoryApi } from '@/features/inventory/api/inventory-api';
import { InventorySubNav } from '@/features/inventory/components/inventory-sub-nav';
import { gramsFromVariant } from '@/features/inventory/lib/production-pack-size';
import {
  buildProductUsagePreview,
  formatMaterialQty,
  formatPackWeight,
} from '@/features/inventory/lib/production-usage-preview';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
} from '@/features/orders/components/create-order/section-layout';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

function StepLabel({
  step,
  title,
  hint,
}: {
  step: number;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-[11px] font-bold tabular-nums text-primary">
        {step}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-none">{title}</p>
        {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

type VariantPlan = {
  variantId: string;
  variantLabel: string;
  gramsPerUnit: number;
  units: string;
};

type MaterialLine = {
  key: string;
  productId: string;
  variantId: string;
  name: string;
  unit: string;
  stock: number;
  costPrice: number;
  qty: string;
};

function money(n: number) {
  return Math.round(n * 100) / 100;
}

function aggregateFloor(items: ProductionFloorLine[]) {
  const map = new Map<
    string,
    {
      productId: string;
      productName: string;
      sku: string;
      variantId: string;
      unit?: string;
      quantity: number;
      /** Qty-weighted unit cost across variants on floor. */
      costPrice: number;
      valueAtCost: number;
      categorySlug?: string;
    }
  >();
  for (const row of items) {
    const unitCost = row.costPrice != null && row.costPrice > 0 ? row.costPrice : 0;
    const lineValue = money(row.quantity * unitCost);
    const prev = map.get(row.productId);
    if (prev) {
      const nextQty = prev.quantity + row.quantity;
      const nextValue = money(prev.valueAtCost + lineValue);
      prev.quantity = nextQty;
      prev.valueAtCost = nextValue;
      prev.costPrice = nextQty > 0 ? money(nextValue / nextQty) : 0;
      continue;
    }
    map.set(row.productId, {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      variantId: row.variantId,
      unit: row.unit,
      quantity: row.quantity,
      costPrice: unitCost,
      valueAtCost: lineValue,
      categorySlug: row.categorySlug,
    });
  }
  return [...map.values()];
}

type ProductionTab = 'issued' | 'make';

export function ProductionPage() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [tab, setTab] = React.useState<ProductionTab>('issued');
  const [loading, setLoading] = React.useState(true);
  const [floorItems, setFloorItems] = React.useState<ProductionFloorLine[]>([]);
  const [products, setProducts] = React.useState<InventoryProductListItem[]>([]);
  const [recipes, setRecipes] = React.useState<MixerRecipeListItem[]>([]);
  const [pending, setPending] = React.useState<ProductionBatchResult[]>([]);

  const [productId, setProductId] = React.useState('');
  const [productDetail, setProductDetail] = React.useState<InventoryProductDetail | null>(null);
  const [variantPlans, setVariantPlans] = React.useState<VariantPlan[]>([]);
  const [materialLines, setMaterialLines] = React.useState<MaterialLine[]>([]);
  const [pickMaterialId, setPickMaterialId] = React.useState('');
  const [recipeId, setRecipeId] = React.useState('');
  const [recipeName, setRecipeName] = React.useState('');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [actingId, setActingId] = React.useState<string | null>(null);

  const floorAgg = React.useMemo(() => aggregateFloor(floorItems), [floorItems]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [floor, sellable, recipeRes, pendingRes] = await Promise.all([
        inventoryApi.getProductionFloor(),
        inventoryApi.listProducts({
          page: 1,
          pageSize: 200,
          filter: 'active',
          catalog: 'sellable',
        }),
        inventoryApi.listMixerRecipes({ page: 1, pageSize: 100 }),
        inventoryApi.listProductionRuns({ page: 1, pageSize: 50, status: 'pending' }),
      ]);
      setFloorItems(floor.items);
      setProducts(sellable.items);
      setRecipes(recipeRes.items.filter((r) => r.status === 'active'));
      setPending(pendingRes.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load production');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (!productId) {
      setProductDetail(null);
      setVariantPlans([]);
      return;
    }
    void inventoryApi
      .getProduct(productId)
      .then((detail) => {
        setProductDetail(detail);
        setVariantPlans(
          (detail?.variants ?? []).map((v) => ({
            variantId: v.id,
            variantLabel: v.label,
            gramsPerUnit: gramsFromVariant(v),
            units: '',
          })),
        );
      })
      .catch(() => {
        setProductDetail(null);
        setVariantPlans([]);
        toast.error('Could not load product variants');
      });
  }, [productId]);

  const totalUnits = React.useMemo(
    () =>
      variantPlans.reduce((sum, plan) => {
        const n = Number(plan.units);
        return sum + (Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0);
      }, 0),
    [variantPlans],
  );

  const materialsTotalCost = React.useMemo(
    () =>
      materialLines.reduce((sum, line) => {
        const qty = Number(line.qty);
        if (!Number.isFinite(qty) || qty <= 0 || line.costPrice <= 0) return sum;
        return sum + money(qty * line.costPrice);
      }, 0),
    [materialLines],
  );

  const usagePreview = React.useMemo(() => {
    if (!productDetail || !totalUnits) return null;
    return buildProductUsagePreview({
      productName: productDetail.name,
      materials: materialLines.map((line) => ({
        name: line.name,
        unit: line.unit,
        qty: Number(line.qty),
        unitCost: line.costPrice > 0 ? line.costPrice : 0,
      })),
      variants: variantPlans.map((plan) => ({
        variantId: plan.variantId,
        variantLabel: plan.variantLabel,
        gramsPerUnit: plan.gramsPerUnit || 500,
        units: Math.max(0, Math.trunc(Number(plan.units) || 0)),
      })),
    });
  }, [productDetail, materialLines, variantPlans, totalUnits]);

  const floorValueAtCost = React.useMemo(
    () => floorAgg.reduce((sum, m) => sum + m.valueAtCost, 0),
    [floorAgg],
  );

  const productOptions = React.useMemo(
    () => products.map((p) => ({ value: p.id, label: `${p.name} · ${p.sku}` })),
    [products],
  );

  const materialOptions = React.useMemo(() => {
    const added = new Set(materialLines.map((l) => l.productId));
    return floorAgg
      .filter((m) => m.quantity > 0 && !added.has(m.productId))
      .map((m) => {
        const unit = (m.unit ?? '').toUpperCase();
        const costPart =
          m.costPrice > 0
            ? ` · ${formatCurrency(m.costPrice)}${unit ? `/${unit}` : ''}`
            : '';
        return {
          value: m.productId,
          label: `${m.productName} · ${m.quantity}${unit ? ` ${unit}` : ''} on floor${costPart}`,
        };
      });
  }, [floorAgg, materialLines]);

  const recipeOptions = React.useMemo(
    () => [
      { value: '', label: 'No saved setup' },
      ...recipes.map((r) => ({
        value: r.id,
        label: `${r.name} · ${r.outputProductName}`,
      })),
    ],
    [recipes],
  );

  const addMaterial = () => {
    if (!pickMaterialId) {
      toast.error('Select a material from the floor');
      return;
    }
    const item = floorAgg.find((m) => m.productId === pickMaterialId);
    if (!item) {
      toast.error('Material not on floor');
      return;
    }
    setMaterialLines((prev) => [
      ...prev,
      {
        key: `${item.productId}-${Date.now()}`,
        productId: item.productId,
        variantId: item.variantId,
        name: item.productName,
        unit: item.unit ?? 'pcs',
        stock: item.quantity,
        costPrice: item.costPrice ?? 0,
        qty: '',
      },
    ]);
    setPickMaterialId('');
  };

  const applyRecipe = (id: string) => {
    setRecipeId(id);
    if (!id) return;
    const recipe = recipes.find((r) => r.id === id);
    if (!recipe) return;
    setProductId(recipe.outputProductId);
    setRecipeName(recipe.name);
    // Variant + materials applied after product detail loads via effect below
    window.setTimeout(() => {
      const baseUnits = Math.max(
        1,
        recipe.outputs?.reduce((s, o) => s + o.units, 0) ?? recipe.outputQty ?? 1,
      );
      setVariantPlans((plans) => {
        if (recipe.outputs?.length) {
          const byId = new Map(recipe.outputs.map((o) => [o.variantId, o]));
          return plans.map((plan) => {
            const out = byId.get(plan.variantId);
            return out
              ? {
                  ...plan,
                  gramsPerUnit: out.gramsPerUnit || plan.gramsPerUnit,
                  units: String(out.units),
                }
              : { ...plan, units: '' };
          });
        }
        if (plans.length === 1) {
          return [{ ...plans[0], units: String(baseUnits) }];
        }
        return plans;
      });
      setMaterialLines(
        recipe.inputs
          .filter((input) => input.productId)
          .map((input, index) => {
            const floor = floorAgg.find((m) => m.productId === input.productId);
            return {
              key: `recipe-${input.productId}-${index}`,
              productId: input.productId!,
              variantId: floor?.variantId ?? '',
              name: input.productName || floor?.productName || 'Material',
              unit: input.unit || floor?.unit || 'pcs',
              stock: floor?.quantity ?? 0,
              costPrice: floor?.costPrice ?? 0,
              qty: String(input.quantity),
            };
          }),
      );
      toast.success(`Loaded setup: ${recipe.name}`);
    }, 400);
  };

  const buildPayload = () => {
    if (!productId) {
      toast.error('Select a product to make');
      return null;
    }
    const outputs = variantPlans
      .map((plan) => ({
        variantId: plan.variantId,
        variantLabel: plan.variantLabel,
        gramsPerUnit: plan.gramsPerUnit || 500,
        units: Math.max(0, Math.trunc(Number(plan.units) || 0)),
      }))
      .filter((o) => o.units > 0);
    if (!outputs.length) {
      toast.error('Enter quantity for at least one variant');
      return null;
    }
    if (!materialLines.length) {
      toast.error('Add RM/PM from the production floor');
      return null;
    }
    const rawMaterials = [];
    for (const line of materialLines) {
      const quantity = Number(line.qty);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        toast.error(`Enter quantity for ${line.name}`);
        return null;
      }
      if (quantity > line.stock) {
        toast.error(`${line.name}: only ${line.stock} on floor`);
        return null;
      }
      const costPerKg = line.costPrice || 0;
      rawMaterials.push({
        productId: line.productId,
        variantId: line.variantId || undefined,
        name: line.name,
        quantity,
        unit: line.unit || 'pcs',
        costPerKg,
        totalCost: Math.round(quantity * costPerKg * 100) / 100,
      });
    }
    return {
      outputProductId: productId,
      recipeId: recipeId || undefined,
      rawMaterials,
      outputs,
      note: note.trim() || undefined,
    };
  };

  const onSubmit = async () => {
    const payload = buildPayload();
    if (!payload) return;
    setSaving(true);
    try {
      const result = await inventoryApi.submitProductionRun(payload);
      toast.success(`${result.batchNumber} submitted · waiting approval`);
      setMaterialLines([]);
      setVariantPlans((plans) => plans.map((p) => ({ ...p, units: '' })));
      setNote('');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not submit run');
    } finally {
      setSaving(false);
    }
  };

  const onSaveSetup = async () => {
    const payload = buildPayload();
    if (!payload) return;
    const name = recipeName.trim() || `${productDetail?.name ?? 'Product'} setup`;
    const body = {
      name,
      outputProductId: payload.outputProductId,
      outputQty: payload.outputs.reduce((s, o) => s + o.units, 0),
      status: 'active' as const,
      inputs: payload.rawMaterials.map((r) => ({
        productId: r.productId,
        productName: r.name,
        quantity: r.quantity,
        unit: r.unit,
      })),
      outputs: payload.outputs,
    };
    setSaving(true);
    try {
      if (recipeId) {
        await inventoryApi.updateMixerRecipe(recipeId, body);
        toast.success('Setup updated');
      } else {
        const created = await inventoryApi.createMixerRecipe(body);
        setRecipeId(created.id);
        toast.success('Setup saved for reuse');
      }
      setRecipeName(name);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save setup');
    } finally {
      setSaving(false);
    }
  };

  const onDeleteSetup = async (recipe: MixerRecipeListItem) => {
    const ok = await confirm({
      title: `Delete setup “${recipe.name}”?`,
      description: 'This saved setup will be removed. You can save a new one anytime.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setActingId(recipe.id);
    try {
      await inventoryApi.deleteMixerRecipe(recipe.id);
      if (recipeId === recipe.id) {
        setRecipeId('');
        setRecipeName('');
      }
      toast.success('Setup deleted');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete setup');
    } finally {
      setActingId(null);
    }
  };

  const onApprove = async (id: string) => {
    setActingId(id);
    try {
      const result = await inventoryApi.approveProductionRun(id);
      toast.success(`${result.batchNumber} approved · posted to FG Store`);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not approve');
    } finally {
      setActingId(null);
    }
  };

  const onReject = async (id: string) => {
    setActingId(id);
    try {
      await inventoryApi.rejectProductionRun(id);
      toast.success('Run rejected');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not reject');
    } finally {
      setActingId(null);
    }
  };

  const floorTotalQty = React.useMemo(
    () => floorAgg.reduce((sum, m) => sum + m.quantity, 0),
    [floorAgg],
  );

  return (
    <PageShell
      title="Inventory"
      description="Issue materials from Store, make finished goods, approve into FG Store."
    >
      <div className={cn(ORDER_PAGE_GAP, 'min-w-0')}>
        <InventorySubNav />

        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Production</h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              See issued floor stock, then make products and approve to FG Store.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild type="button" variant="outline" size="sm">
              <Link href="/dashboard/inventory/store">
                <Package className="size-3.5" />
                Issue from Store
              </Link>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Production sections"
          className="grid grid-cols-2 gap-1 rounded-2xl border bg-muted/40 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'issued'}
            onClick={() => setTab('issued')}
            className={cn(
              'flex items-center justify-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-all sm:justify-start sm:px-4',
              tab === 'issued'
                ? 'bg-background text-foreground ring-1 ring-border/60'
                : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-lg',
                tab === 'issued' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              <Factory className="size-4" />
            </span>
            <span className="min-w-0 text-left">
              <span className="block leading-none">Issued materials</span>
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                {floorAgg.length} on floor · {floorTotalQty} units
                {floorValueAtCost > 0 ? ` · ${formatCurrency(floorValueAtCost)}` : ''}
              </span>
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'make'}
            onClick={() => setTab('make')}
            className={cn(
              'flex items-center justify-center gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-all sm:justify-start sm:px-4',
              tab === 'make'
                ? 'bg-background text-foreground ring-1 ring-border/60'
                : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
            )}
          >
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-lg',
                tab === 'make' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
              )}
            >
              <ClipboardList className="size-4" />
            </span>
            <span className="min-w-0 text-left">
              <span className="block leading-none">Make product</span>
              <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                {pending.length} pending · {recipes.length} setups
              </span>
            </span>
          </button>
        </div>

        {tab === 'issued' ? (
          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
              <div>
                <h3 className="text-sm font-semibold">Materials issued to production</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Stock moved from RM/PM Store — available for make
                </p>
              </div>
              {!loading && !floorAgg.length ? (
                <Button asChild type="button" size="sm">
                  <Link href="/dashboard/inventory/store">Issue from Store</Link>
                </Button>
              ) : (
                <Button type="button" size="sm" variant="secondary" onClick={() => setTab('make')}>
                  Make product
                  <ArrowRight className="size-3.5" />
                </Button>
              )}
            </div>
            <CardContent className="p-0">
              {loading ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/50" />
                  ))}
                </div>
              ) : !floorAgg.length ? (
                <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                  <Factory className="size-8 text-muted-foreground/50" />
                  <p className="text-sm font-medium">No materials issued yet</p>
                  <p className="max-w-sm text-xs text-muted-foreground">
                    From RM/PM Store use Issue to production — those items appear in this list.
                  </p>
                </div>
              ) : (
                <div className="custom-scrollbar max-h-[min(70vh,36rem)] overflow-auto">
                  <table className="w-full min-w-[40rem] text-sm">
                    <thead className="sticky top-0 z-10 border-b bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-muted/30">
                      <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-3 font-semibold sm:px-5">Material</th>
                        <th className="px-3 py-3 font-semibold">Unit</th>
                        <th className="px-3 py-3 text-right font-semibold">On floor</th>
                        <th className="px-3 py-3 text-right font-semibold">Unit cost</th>
                        <th className="px-3 py-3 pr-4 text-right font-semibold sm:pr-5">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {floorAgg.map((m) => (
                        <tr
                          key={m.productId}
                          className="border-b border-border/40 last:border-0 hover:bg-muted/20"
                        >
                          <td className="px-4 py-3.5 sm:px-5">
                            <div className="font-medium tracking-tight">{m.productName}</div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">{m.sku}</div>
                          </td>
                          <td className="px-3 py-3.5 text-xs uppercase text-muted-foreground">
                            {(m.unit ?? '—').toUpperCase()}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums font-semibold">
                            {m.quantity}
                          </td>
                          <td className="px-3 py-3.5 text-right tabular-nums text-muted-foreground">
                            {m.costPrice > 0 ? formatCurrency(m.costPrice) : '—'}
                          </td>
                          <td className="px-3 py-3.5 pr-4 text-right tabular-nums font-semibold sm:pr-5">
                            {m.valueAtCost > 0 ? formatCurrency(m.valueAtCost) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t bg-muted/30 text-sm">
                        <td
                          colSpan={4}
                          className="px-4 py-3 text-right text-xs font-medium text-muted-foreground sm:px-5"
                        >
                          Floor total at cost
                        </td>
                        <td className="px-3 py-3 pr-4 text-right font-semibold tabular-nums sm:pr-5">
                          {floorValueAtCost > 0 ? formatCurrency(floorValueAtCost) : '—'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(17rem,0.75fr)]">
          <Card className={cn(ORDER_CARD_CLASS, 'min-w-0 overflow-hidden shadow-none')}>
            <div className="border-b px-4 py-3 sm:px-5">
              <StepLabel
                step={1}
                title="Make product"
                hint={
                  floorAgg.length
                    ? `${floorAgg.length} materials ready on floor`
                    : 'Issue materials first from the Issued tab / Store'
                }
              />
            </div>

            <CardContent className="space-y-5 p-4 sm:p-5">
              <section className="grid gap-3 sm:grid-cols-2">
                <FormField label="Load saved setup">
                  <FormSearchSelect
                    value={recipeId}
                    onChange={applyRecipe}
                    options={recipeOptions}
                    placeholder="Optional — reuse a setup…"
                  />
                </FormField>
                <FormField label="Product" required>
                  <FormSearchSelect
                    value={productId}
                    onChange={(id) => {
                      setProductId(id);
                      setRecipeId('');
                    }}
                    options={productOptions}
                    placeholder="Select main product…"
                  />
                </FormField>
              </section>

              {variantPlans.length > 0 ? (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Pack plan
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Total{' '}
                      <span className="font-semibold tabular-nums text-foreground">{totalUnits}</span>
                    </p>
                  </div>
                  <ul className="overflow-hidden rounded-xl border border-border/70">
                    {variantPlans.map((plan, index) => (
                      <li
                        key={plan.variantId}
                        className={cn(
                          'flex items-center gap-3 px-3 py-2.5 sm:px-4',
                          index > 0 && 'border-t border-border/50',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{plan.variantLabel}</div>
                          <div className="text-[11px] text-muted-foreground">
                            Pack {plan.gramsPerUnit}g
                          </div>
                        </div>
                        <FormInput
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          placeholder="0"
                          value={plan.units}
                          onChange={(e) =>
                            setVariantPlans((prev) =>
                              prev.map((row) =>
                                row.variantId === plan.variantId
                                  ? { ...row, units: e.target.value }
                                  : row,
                              ),
                            )
                          }
                          className="h-9 w-24 border-border/70 text-right tabular-nums shadow-none"
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : productId ? (
                <p className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">
                  Loading variants…
                </p>
              ) : (
                <p className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">
                  Select a product to set variant quantities
                </p>
              )}

              <section className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Materials from floor
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <FormField label="Add material" className="min-w-0 flex-1">
                    <FormSearchSelect
                      value={pickMaterialId}
                      onChange={setPickMaterialId}
                      options={materialOptions}
                      placeholder={
                        materialOptions.length
                          ? 'Choose from floor…'
                          : 'Issue stock to floor first'
                      }
                      disabled={!materialOptions.length}
                    />
                  </FormField>
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    onClick={addMaterial}
                    disabled={!pickMaterialId}
                  >
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>

                <div className="max-h-48 overflow-y-auto rounded-xl border border-border/70 sm:max-h-56">
                  {!materialLines.length ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
                      <ClipboardList className="size-5 opacity-50" />
                      Add one material at a time, then enter qty
                    </div>
                  ) : (
                    <ul>
                      {materialLines.map((line, index) => {
                        const qty = Number(line.qty);
                        const lineCost =
                          Number.isFinite(qty) && qty > 0 && line.costPrice > 0
                            ? money(qty * line.costPrice)
                            : 0;
                        return (
                          <li
                            key={line.key}
                            className={cn(
                              'flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4',
                              index > 0 && 'border-t border-border/50',
                            )}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium">{line.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                Available{' '}
                                <span className="tabular-nums font-medium text-foreground">
                                  {line.stock}
                                </span>{' '}
                                {(line.unit ?? '').toUpperCase()}
                                {line.costPrice > 0 ? (
                                  <>
                                    {' '}
                                    ·{' '}
                                    <span className="tabular-nums font-medium text-foreground">
                                      {formatCurrency(line.costPrice)}
                                    </span>
                                    /{(line.unit ?? 'u').toUpperCase()}
                                  </>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400">
                                    {' '}
                                    · No cost set
                                  </span>
                                )}
                              </div>
                            </div>
                            <FormInput
                              type="number"
                              min={0}
                              step="any"
                              inputMode="decimal"
                              placeholder="Qty"
                              value={line.qty}
                              onChange={(e) =>
                                setMaterialLines((prev) =>
                                  prev.map((row) =>
                                    row.key === line.key ? { ...row, qty: e.target.value } : row,
                                  ),
                                )
                              }
                              className="h-9 w-20 border-border/70 text-right tabular-nums shadow-none sm:w-24"
                            />
                            <span className="w-8 shrink-0 text-[11px] uppercase text-muted-foreground">
                              {(line.unit ?? '').toUpperCase()}
                            </span>
                            <span className="hidden w-[4.75rem] shrink-0 text-right text-xs font-semibold tabular-nums sm:block">
                              {lineCost > 0 ? formatCurrency(lineCost) : '—'}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setMaterialLines((prev) =>
                                  prev.filter((row) => row.key !== line.key),
                                )
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                {materialLines.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-sm">
                    <span className="text-xs text-muted-foreground">Materials total at cost</span>
                    <span className="font-semibold tabular-nums">
                      {materialsTotalCost > 0 ? formatCurrency(materialsTotalCost) : '—'}
                    </span>
                  </div>
                ) : null}
              </section>

              {usagePreview ? (
                <section className="space-y-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3 sm:p-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Usage &amp; cost preview
                    </p>
                    <div className="text-right text-[11px] text-muted-foreground">
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCurrency(usagePreview.totalCost)}
                      </span>
                      {usagePreview.avgCostPerUnit > 0 ? (
                        <>
                          {' '}
                          · avg {formatCurrency(usagePreview.avgCostPerUnit)} / finished unit
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Whole product — all RM/PM for this batch */}
                  <div className="rounded-xl border border-border/50 bg-background/80 p-3 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tracking-tight">
                          {usagePreview.productName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Whole product · {usagePreview.totalUnits} finished unit
                          {usagePreview.totalUnits === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="text-right text-[11px]">
                        <div className="font-semibold tabular-nums text-foreground">
                          Weight {formatPackWeight(usagePreview.totalGrams)}
                        </div>
                        <div className="mt-0.5 text-muted-foreground">
                          Cost {formatCurrency(usagePreview.totalCost)}
                        </div>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-border/40 pt-3">
                      {usagePreview.materials.map((m) => (
                        <li
                          key={m.name}
                          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm"
                        >
                          <span className="min-w-0 font-medium">{m.name}</span>
                          <span className="text-[11px] tabular-nums text-muted-foreground">
                            {formatMaterialQty(m.qty, m.unit)}
                            {m.unitCost > 0 ? (
                              <>
                                {' '}
                                × {formatCurrency(m.unitCost)} ={' '}
                                <span className="font-semibold text-foreground">
                                  {formatCurrency(m.lineCost)}
                                </span>
                              </>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Per-variant grid */}
                  {usagePreview.variants.length > 0 ? (
                    <div
                      className={cn(
                        'grid gap-3',
                        usagePreview.variants.length === 1
                          ? 'grid-cols-1'
                          : 'grid-cols-1 sm:grid-cols-2',
                      )}
                    >
                      {usagePreview.variants.map((v) => (
                        <div
                          key={v.variantId}
                          className="rounded-xl border border-border/50 bg-background/70 p-3 sm:p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold tracking-tight">
                                {v.variantLabel}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {v.units} pcs · pack {formatPackWeight(v.gramsPerUnit)}
                              </p>
                            </div>
                            <div className="text-right text-[11px]">
                              <div className="font-semibold tabular-nums text-foreground">
                                Weight {formatPackWeight(v.totalGrams)}
                              </div>
                              <div className="mt-0.5 text-muted-foreground">
                                {formatCurrency(v.cost)}
                                {v.costPerUnit > 0 ? (
                                  <> · {formatCurrency(v.costPerUnit)}/pc</>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            RM/PM for this variant
                          </p>
                          <ul className="mt-1.5 space-y-1">
                            {v.materials.map((m) => (
                              <li
                                key={m.name}
                                className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[12px]"
                              >
                                <span className="min-w-0 text-muted-foreground">{m.name}</span>
                                <span className="tabular-nums">
                                  <span className="font-medium text-foreground">
                                    {formatMaterialQty(m.qty, m.unit)}
                                  </span>
                                  <span className="text-muted-foreground">
                                    {' '}
                                    · {formatMaterialQty(m.perUnit, m.unit)}/pc
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}

              <FormField label="Note (optional)">
                <FormTextarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Batch / shift note…"
                  className="resize-none border-border/70 shadow-none"
                  maxLength={500}
                />
              </FormField>
            </CardContent>

            <div className="sticky bottom-0 z-10 space-y-3 border-t bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-5">
              <FormField label="Save setup name">
                <FormInput
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  placeholder="e.g. X · 500g + 1.5kg"
                  className="border-border/70 shadow-none"
                />
              </FormField>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="text-[11px] text-muted-foreground">Batch cost at material rates</p>
                  <p className="font-semibold tabular-nums">
                    {materialsTotalCost > 0 ? formatCurrency(materialsTotalCost) : '—'}
                    {usagePreview && usagePreview.avgCostPerUnit > 0 ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        ({formatCurrency(usagePreview.avgCostPerUnit)} / unit × {totalUnits})
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Can permission="inventory.mixer">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void onSaveSetup()}
                    >
                      <Save className="size-3.5" />
                      {recipeId ? 'Update setup' : 'Save setup'}
                    </Button>
                  </Can>
                  <Can permission="inventory.mixer">
                    <Button
                      type="button"
                      disabled={saving || !totalUnits || !materialLines.length}
                      onClick={() => void onSubmit()}
                    >
                      {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
                      Submit for approval
                    </Button>
                  </Can>
                </div>
              </div>
            </div>
          </Card>

          {/* Side rail */}
          <aside className="space-y-4 xl:sticky xl:top-20">
            <Card className={cn(ORDER_CARD_CLASS, 'shadow-none')}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <StepLabel step={3} title="Pending" />
                  <Badge variant={pending.length ? 'default' : 'secondary'}>{pending.length}</Badge>
                </div>
                {!pending.length ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-sm text-muted-foreground">
                    Submitted runs wait here for FG approve
                  </p>
                ) : (
                  <ul className="max-h-[22rem] space-y-2 overflow-y-auto pr-0.5">
                    {pending.map((run) => (
                      <li key={run.id} className="rounded-xl border border-border/70 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{run.outputProductName}</div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                              {run.batchNumber} · {run.unitsProduced} u ·{' '}
                              {formatCurrency(run.materialCost)}
                              {run.costPerUnit > 0
                                ? ` (${formatCurrency(run.costPerUnit)}/u)`
                                : ''}
                            </div>
                          </div>
                        </div>
                        <Can permission={['inventory.approve', 'inventory.mixer']}>
                          <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={actingId === run.id}
                              onClick={() => void onApprove(run.id)}
                            >
                              <Check className="size-3.5" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={actingId === run.id}
                              onClick={() => void onReject(run.id)}
                            >
                              <X className="size-3.5" />
                              Reject
                            </Button>
                          </div>
                        </Can>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className={cn(ORDER_CARD_CLASS, 'shadow-none')}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Saved setups</h3>
                  <span className="text-[11px] text-muted-foreground">{recipes.length}</span>
                </div>
                {!recipes.length ? (
                  <p className="text-sm text-muted-foreground">
                    Save once — next time load and only change qty.
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-1 overflow-y-auto">
                    {recipes.map((recipe) => (
                      <li
                        key={recipe.id}
                        className={cn(
                          'flex items-center gap-1 rounded-lg px-1.5 py-1 transition-colors',
                          recipeId === recipe.id
                            ? 'bg-primary/10 ring-1 ring-primary/25'
                            : 'hover:bg-muted/40',
                        )}
                      >
                        <button
                          type="button"
                          className="min-w-0 flex-1 truncate px-1 py-1.5 text-left text-sm font-medium"
                          onClick={() => applyRecipe(recipe.id)}
                          title="Load setup"
                        >
                          {recipe.name}
                          <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                            {recipe.inputCount} mat
                          </span>
                        </button>
                        <Can permission="inventory.mixer">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 shrink-0"
                            title="Edit setup"
                            onClick={() => applyRecipe(recipe.id)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 shrink-0 text-destructive hover:text-destructive"
                            title="Delete setup"
                            disabled={actingId === recipe.id}
                            onClick={() => void onDeleteSetup(recipe)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </Can>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
        )}
      </div>
      {confirmDialog}
    </PageShell>
  );
}
