import { gramsFromVariant } from '@/features/inventory/lib/production-pack-size';

export type PreviewMaterialLine = {
  name: string;
  unit: string;
  qty: number;
  unitCost: number;
};

export type PreviewVariantPlan = {
  variantId: string;
  variantLabel: string;
  gramsPerUnit: number;
  units: number;
};

export type MaterialUsageRow = {
  name: string;
  unit: string;
  qty: number;
  perUnit: number;
  unitCost: number;
  lineCost: number;
};

export type VariantUsagePreview = {
  variantId: string;
  variantLabel: string;
  units: number;
  gramsPerUnit: number;
  totalGrams: number;
  share: number;
  cost: number;
  costPerUnit: number;
  materials: MaterialUsageRow[];
};

export type ProductUsagePreview = {
  productName: string;
  totalUnits: number;
  totalGrams: number;
  totalCost: number;
  avgCostPerUnit: number;
  materials: MaterialUsageRow[];
  variants: VariantUsagePreview[];
};

function money(n: number) {
  return Math.round(n * 100) / 100;
}

/** Trim trailing zeros for display (max 4 dp). */
export function trimQty(n: number, maxDp = 4): string {
  if (!Number.isFinite(n)) return '0';
  const fixed = n.toFixed(maxDp);
  return fixed.replace(/\.?0+$/, '');
}

/**
 * Display qty with sensible kg ↔ g conversion for mass units.
 * Non-mass units keep their own code (pcs, ml, …).
 */
export function formatMaterialQty(qty: number, unit?: string | null): string {
  const u = (unit ?? '').trim().toLowerCase();
  if (!Number.isFinite(qty)) return '—';

  if (u === 'g' || u === 'gm' || u === 'gram' || u === 'grams') {
    if (Math.abs(qty) >= 1000) return `${trimQty(qty / 1000)} KG`;
    return `${trimQty(qty)} G`;
  }
  if (u === 'kg' || u === 'kilogram' || u === 'kilograms') {
    if (qty !== 0 && Math.abs(qty) < 0.001) return `${trimQty(qty * 1000)} G`;
    return `${trimQty(qty)} KG`;
  }
  if (u === 'mg' || u === 'milligram' || u === 'milligrams') {
    if (Math.abs(qty) >= 1_000_000) return `${trimQty(qty / 1_000_000)} KG`;
    if (Math.abs(qty) >= 1000) return `${trimQty(qty / 1000)} G`;
    return `${trimQty(qty)} MG`;
  }
  if (u === 'ml' || u === 'millilitre' || u === 'milliliter') {
    if (Math.abs(qty) >= 1000) return `${trimQty(qty / 1000)} L`;
    return `${trimQty(qty)} ML`;
  }
  if (u === 'l' || u === 'liter' || u === 'litre') {
    if (qty !== 0 && Math.abs(qty) < 0.001) return `${trimQty(qty * 1000)} ML`;
    return `${trimQty(qty)} L`;
  }

  const label = (unit ?? '').trim();
  return label ? `${trimQty(qty)} ${label.toUpperCase()}` : trimQty(qty);
}

/** Finished pack weight from grams. */
export function formatPackWeight(grams: number): string {
  if (!Number.isFinite(grams) || grams <= 0) return '—';
  if (grams >= 1000) return `${trimQty(grams / 1000)} KG`;
  return `${trimQty(grams)} G`;
}

/**
 * Build product-centric usage preview.
 * Material qty is split across variants by finished pack weight (same as API).
 */
export function buildProductUsagePreview(opts: {
  productName: string;
  materials: PreviewMaterialLine[];
  variants: PreviewVariantPlan[];
}): ProductUsagePreview | null {
  const activeVariants = opts.variants.filter((v) => v.units > 0 && v.gramsPerUnit > 0);
  const materials = opts.materials.filter((m) => Number.isFinite(m.qty) && m.qty > 0);
  if (!activeVariants.length || !materials.length) return null;

  const totalUnits = activeVariants.reduce((s, v) => s + v.units, 0);
  const totalGrams = activeVariants.reduce((s, v) => s + v.units * v.gramsPerUnit, 0);
  if (totalUnits <= 0 || totalGrams <= 0) return null;

  const batchMaterials: MaterialUsageRow[] = materials.map((m) => {
    const unitCost = m.unitCost > 0 ? m.unitCost : 0;
    const lineCost = money(m.qty * unitCost);
    return {
      name: m.name,
      unit: m.unit,
      qty: m.qty,
      perUnit: m.qty / totalUnits,
      unitCost,
      lineCost,
    };
  });

  const totalCost = money(batchMaterials.reduce((s, m) => s + m.lineCost, 0));

  const variants: VariantUsagePreview[] = activeVariants.map((v) => {
    const totalVariantGrams = v.units * v.gramsPerUnit;
    const share = totalVariantGrams / totalGrams;
    const cost = money(totalCost * share);
    return {
      variantId: v.variantId,
      variantLabel: v.variantLabel,
      units: v.units,
      gramsPerUnit: v.gramsPerUnit,
      totalGrams: totalVariantGrams,
      share,
      cost,
      costPerUnit: v.units > 0 ? money(cost / v.units) : 0,
      materials: batchMaterials.map((m) => {
        const qty = m.qty * share;
        const lineCost = money(m.lineCost * share);
        return {
          name: m.name,
          unit: m.unit,
          qty,
          perUnit: v.units > 0 ? qty / v.units : 0,
          unitCost: m.unitCost,
          lineCost,
        };
      }),
    };
  });

  return {
    productName: opts.productName,
    totalUnits,
    totalGrams,
    totalCost,
    avgCostPerUnit: totalUnits > 0 ? money(totalCost / totalUnits) : 0,
    materials: batchMaterials,
    variants,
  };
}

export { gramsFromVariant };
