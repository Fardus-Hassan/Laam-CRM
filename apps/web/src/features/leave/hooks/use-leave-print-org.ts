'use client';

import * as React from 'react';

import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import type { LeavePrintOrg } from '@/features/leave/lib/leave-application-print';
import { orgSettingsApi } from '@/features/settings/api/org-settings-api';

/** Brand + org profile address for leave application print. */
export function useLeavePrintOrg(): LeavePrintOrg {
  const brand = useBrand();
  const [profile, setProfile] = React.useState<{
    email?: string;
    phone?: string;
    address?: string;
    district?: string;
    website?: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void orgSettingsApi
      .getSettings()
      .then((s) => {
        if (cancelled) return;
        setProfile({
          email: s.profile.email || undefined,
          phone: s.profile.phone || undefined,
          address: s.profile.address || undefined,
          district: s.profile.district || undefined,
          website: s.profile.website || undefined,
        });
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return React.useMemo(
    () => ({
      brandName: brand.name,
      logoUrl: lightModeLogoUrl(brand.logos.light),
      primaryColor: brand.colors.primary,
      email: profile?.email,
      phone: profile?.phone,
      address: profile?.address,
      district: profile?.district,
      website: profile?.website,
    }),
    [brand, profile],
  );
}
