'use client';

import { useBrand } from '@/features/brand/providers/brand-provider';
import type { ReportBrand } from '@/lib/export-pdf';

/** Org brand (logo + primary color) for PDF / print exports. */
export function useReportBrand(
  title: string,
  subtitle?: string,
): ReportBrand {
  const brand = useBrand();
  return {
    brandName: brand.name,
    logoUrl: brand.logos.light || brand.logos.dark || null,
    primaryColor: brand.colors.primary,
    title,
    subtitle,
  };
}
