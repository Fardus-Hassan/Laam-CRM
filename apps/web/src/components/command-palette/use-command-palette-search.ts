'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

import type { Permission } from '@laam/types';
import { hasPermission } from '@laam/types';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { canAccessPath } from '@/features/auth/lib/path-permissions';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { getUniversalNavRegistry } from '@/features/navigation/config/universal-nav-registry';
import type { NavChildDefinition, UniversalNavItem } from '@/features/navigation/types/universal-nav';
import { ordersApi } from '@/features/orders/api/orders-api';
import { getStatusConfigBySlug } from '@/features/orders/data/mock-status-config';

type SearchPage = {
  id: string;
  label: string;
  href: string;
  keywords?: string;
  permissions: Permission[];
  permissionMatch?: 'any' | 'all';
};

/** Pages that are not a sidebar row, but the same permission still opens them. */
const EXTRA_PAGES: readonly SearchPage[] = [
  {
    id: 'customers-new',
    label: 'Create customer',
    href: '/dashboard/customers/new',
    keywords: 'add customer',
    permissions: ['companies.view'],
  },
  {
    id: 'merge',
    label: 'Merge customers',
    href: '/dashboard/customers/merge',
    keywords: 'duplicate',
    permissions: ['companies.view'],
  },
  {
    id: 'leads-new',
    label: 'Create lead',
    href: '/dashboard/leads/new',
    permissions: ['leads.view'],
  },
  {
    id: 'contacts-new',
    label: 'Create contact',
    href: '/dashboard/contacts/new',
    permissions: ['contacts.view'],
  },
  {
    id: 'tasks-new',
    label: 'Create task',
    href: '/dashboard/tasks/new',
    permissions: ['tasks.view'],
  },
  {
    id: 'failed',
    label: 'Failed orders',
    href: '/dashboard/orders/failed',
    keywords: 'courier fail',
    permissions: ['orders.view'],
  },
  {
    id: 'deals',
    label: 'Deals',
    href: '/dashboard/deals',
    permissions: ['deals.view'],
  },
  {
    id: 'pipeline',
    label: 'Pipeline',
    href: '/dashboard/pipeline',
    permissions: ['pipeline.view'],
  },
  {
    id: 'companies',
    label: 'Companies',
    href: '/dashboard/companies',
    permissions: ['companies.view'],
  },
  {
    id: 'product-new',
    label: 'Create product',
    href: '/dashboard/inventory/products/new',
    keywords: 'sku',
    permissions: ['inventory.create'],
  },
  {
    id: 'inventory-lots',
    label: 'Lots',
    href: '/dashboard/inventory/lots',
    keywords: 'batch expiry',
    permissions: ['inventory.view'],
  },
  {
    id: 'inventory-units',
    label: 'Units',
    href: '/dashboard/inventory/units',
    permissions: ['inventory.view'],
  },
  {
    id: 'integ-pathao',
    label: 'Pathao integration',
    href: '/dashboard/settings/integrations/pathao',
    keywords: 'courier',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-carrybee',
    label: 'Carrybee integration',
    href: '/dashboard/settings/integrations/carrybee',
    keywords: 'courier',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-bdcourier',
    label: 'BD Courier',
    href: '/dashboard/settings/integrations/bdcourier',
    keywords: 'courier',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-sms',
    label: 'SMS integration',
    href: '/dashboard/settings/integrations/sms',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-ctc',
    label: 'Click to call',
    href: '/dashboard/settings/integrations/click-to-call',
    keywords: 'dialer',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-websites',
    label: 'Website / Woo integrations',
    href: '/dashboard/settings/integrations/websites',
    keywords: 'webhook store',
    permissions: ['settings.manage', 'orders.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-meta',
    label: 'Meta integration',
    href: '/dashboard/settings/integrations/meta',
    keywords: 'facebook ads',
    permissions: ['settings.manage', 'campaigns.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-google',
    label: 'Google integration',
    href: '/dashboard/settings/integrations/google',
    keywords: 'ads',
    permissions: ['settings.manage', 'campaigns.view'],
    permissionMatch: 'all',
  },
  {
    id: 'integ-tiktok',
    label: 'TikTok integration',
    href: '/dashboard/settings/integrations/tiktok',
    keywords: 'ads',
    permissions: ['settings.manage', 'campaigns.view'],
    permissionMatch: 'all',
  },
  {
    id: 'profile',
    label: 'My profile',
    href: '/dashboard/profile',
    keywords: 'account',
    permissions: [],
  },
  {
    id: 'settings-security',
    label: 'Security',
    href: '/dashboard/settings/security',
    keywords: 'password',
    permissions: [],
  },
];

function collectNavPages(
  items: Array<UniversalNavItem | NavChildDefinition>,
  parentTitle: string,
  out: SearchPage[],
) {
  for (const item of items) {
    const match =
      'permissionMatch' in item && item.permissionMatch ? item.permissionMatch : 'any';
    if ('url' in item && item.url) {
      out.push({
        id: item.id,
        label: item.title,
        href: item.url,
        keywords: parentTitle,
        permissions: [...item.permissions],
        permissionMatch: match,
      });
    }
    if (item.children?.length) {
      collectNavPages(item.children, item.title, out);
    }
  }
}

function pagesForUser(permissions: readonly Permission[]): SearchPage[] {
  const collected: SearchPage[] = [];
  for (const group of getUniversalNavRegistry()) {
    collectNavPages(group.items, group.label, collected);
  }
  collected.push(...EXTRA_PAGES);
  const seen = new Set<string>();
  return collected.filter((page) => {
    if (seen.has(page.href)) return false;
    seen.add(page.href);
    if (page.permissions.length === 0) return canAccessPath(page.href, permissions);
    return hasPermission(permissions, page.permissions, page.permissionMatch ?? 'any');
  });
}

function navMatchesQuery(item: SearchPage, q: string): boolean {
  if (!q) return true;
  const hay = `${item.label} ${item.keywords ?? ''} ${item.href}`.toLowerCase();
  return hay.includes(q);
}

function rankPage(item: SearchPage, q: string): number {
  const label = item.label.toLowerCase();
  if (label.startsWith(q)) return 0;
  if (label.includes(q)) return 1;
  return 2;
}

export type CommandPaletteItem = {
  type: 'nav' | 'order';
  id: string;
  label: string;
  href: string;
  /** Human label for order status (orders only). */
  statusLabel?: string;
};

export function useCommandPaletteSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { permissions } = useAuth();
  const { can } = usePermissions();
  const canSearchOrders = can('orders.view');
  const [query, setQuery] = React.useState('');
  const [orderResults, setOrderResults] = React.useState<
    Awaited<ReturnType<typeof ordersApi.quickSearchOrders>>
  >([]);
  const [loading, setLoading] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);

  const allowedNav = React.useMemo(() => pagesForUser(permissions), [permissions]);

  const navMatches = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = allowedNav
      .filter((item) => navMatchesQuery(item, q))
      .sort((a, b) => rankPage(a, q) - rankPage(b, q));
    if (!q) return matched.slice(0, 12);
    return matched.slice(0, 40);
  }, [query, allowedNav]);

  const allItems = React.useMemo(() => {
    const items: CommandPaletteItem[] = navMatches.map((nav) => ({
      type: 'nav' as const,
      id: nav.id,
      label: nav.label,
      href: nav.href,
    }));
    for (const order of orderResults) {
      const statusLabel = getStatusConfigBySlug(order.status)?.label ?? order.status;
      items.push({
        type: 'order',
        id: order.id,
        label: `${order.orderNumber} — ${order.customerName} (${order.customerPhone})`,
        href: `/dashboard/orders/${order.orderNumber}`,
        statusLabel,
      });
    }
    return items;
  }, [navMatches, orderResults]);

  React.useEffect(() => {
    if (!open) {
      setQuery('');
      setOrderResults([]);
      setActiveIndex(0);
    }
  }, [open]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  React.useEffect(() => {
    if (!open || !canSearchOrders) {
      setOrderResults([]);
      return;
    }
    const q = query.trim();
    if (q.length < 2) {
      setOrderResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setLoading(true);
      void ordersApi.quickSearchOrders(q, 8).then((items) => {
        setOrderResults(items);
        setLoading(false);
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, open, canSearchOrders]);

  const go = React.useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, allItems.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && allItems[activeIndex]) {
      event.preventDefault();
      go(allItems[activeIndex].href);
    }
  }

  return {
    query,
    setQuery,
    loading,
    activeIndex,
    setActiveIndex,
    allItems,
    go,
    handleKeyDown,
  };
}
