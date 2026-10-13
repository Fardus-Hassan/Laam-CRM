'use client';

import Link from 'next/link';

import { Button } from '@/components/ui/button';

const TABS = [
  { id: 'overview', label: 'Overview', href: '/dashboard/ads' },
  { id: 'real-sales', label: 'Real sales', href: '/dashboard/ads/real-sales' },
  { id: 'campaign', label: 'Campaigns', href: '/dashboard/ads/campaigns' },
  { id: 'adset', label: 'Ad sets', href: '/dashboard/ads/ad-sets' },
  { id: 'ad', label: 'Ads', href: '/dashboard/ads/ads' },
] as const;

export type MetaAdsTabId = (typeof TABS)[number]['id'];

export function MetaAdsTabs({ active, children }: { active: MetaAdsTabId; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {TABS.map((tab) => (
        <Button key={tab.href} type="button" size="sm" variant={tab.id === active ? 'default' : 'outline'} asChild>
          <Link href={tab.href}>{tab.label}</Link>
        </Button>
      ))}
      {children ? <div className="ml-auto flex items-center gap-3">{children}</div> : null}
    </div>
  );
}
