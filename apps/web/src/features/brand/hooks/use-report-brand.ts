'use client';

import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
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
    logoUrl: lightModeLogoUrl(brand.logos.light),
    primaryColor: brand.colors.primary,
    title,
    subtitle,
  };
}
