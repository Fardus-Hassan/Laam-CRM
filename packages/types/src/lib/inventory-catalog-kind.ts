/** Sellable = customer-facing products. Materials = RM/PM only. */
export type InventoryCatalogKind = 'sellable' | 'materials' | 'all';

export function isMaterialCategorySlug(
  slug?: string | null,
  label?: string | null,
): boolean {
  const s = (slug ?? '').trim().toLowerCase();
  const l = (label ?? '').trim().toLowerCase();
  if (
    s === 'raw_material' ||
    s === 'packaging' ||
    s.startsWith('raw_material') ||
    s.startsWith('packaging')
  ) {
    return true;
  }
  return l === 'raw material' || l === 'packaging' || l.includes('raw material');
}

export function isPackagingCategorySlug(
  slug?: string | null,
  label?: string | null,
): boolean {
  const s = (slug ?? '').trim().toLowerCase();
  const l = (label ?? '').trim().toLowerCase();
  return s === 'packaging' || s.startsWith('packaging') || l === 'packaging';
}

export function isRawMaterialCategorySlug(
  slug?: string | null,
  label?: string | null,
): boolean {
  return isMaterialCategorySlug(slug, label) && !isPackagingCategorySlug(slug, label);
}
