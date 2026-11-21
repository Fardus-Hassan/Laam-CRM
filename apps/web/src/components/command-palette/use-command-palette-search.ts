'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { canAccessPath } from '@/features/auth/lib/path-permissions';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { ordersApi } from '@/features/orders/api/orders-api';
import {
  getStatusConfigBySlug,
  MOCK_ORDER_QUEUE_PAGES,
} from '@/features/orders/data/mock-status-config';

/** Center search — pages & tools (filtered by role permissions). */
const NAV_ACTIONS: ReadonlyArray<{
  id: string;
  label: string;
  href: string;
  /** Extra words so “barcode”, “pathao”, etc. still match. */
  keywords?: string;
}> = [
  { id: 'home', label: 'Dashboard', href: '/dashboard', keywords: 'home overview' },
  { id: 'create', label: 'Create new order', href: '/dashboard/orders/new', keywords: 'add order' },
  { id: 'all', label: 'All orders', href: '/dashboard/orders', keywords: 'order list' },
  {
    id: 'pendings',
    label: 'Pending orders',
    href: '/dashboard/orders/queues/pendings',
    keywords: 'call confirm',
  },
  {
    id: 'order-payments',
    label: 'Order payments',
    href: '/dashboard/orders/payments',
    keywords: 'cod collect ledger',
  },
  {
    id: 'failed',
    label: 'Failed orders',
    href: '/dashboard/orders/failed',
    keywords: 'courier fail',
  },
  {
    id: 'bulk-print',
    label: 'Bulk print',
    href: '/dashboard/orders/tools/bulk-print',
    keywords: 'invoice packing barcode print',
  },
  {
    id: 'send-barcode',
    label: 'Send courier by barcode',
    href: '/dashboard/orders/tools/send-courier-barcode',
    keywords: 'scan barcode mobile excel',
  },
  {
    id: 'order-statuses',
    label: 'Order statuses & queues',
    href: '/dashboard/orders/statuses',
    keywords: 'more statuses',
  },
  { id: 'customers', label: 'Customers', href: '/dashboard/customers', keywords: 'buyer' },
  {
    id: 'customers-new',
    label: 'Create customer',
    href: '/dashboard/customers/new',
    keywords: 'add customer',
  },
  {
    id: 'merge',
    label: 'Merge customers',
    href: '/dashboard/customers/merge',
    keywords: 'duplicate',
  },
  { id: 'leads', label: 'Leads', href: '/dashboard/leads', keywords: 'prospect' },
  { id: 'followups', label: 'Customer follow-ups', href: '/dashboard/followups', keywords: 'callback' },
  { id: 'tasks', label: 'Tasks', href: '/dashboard/tasks' },
  { id: 'tasks-new', label: 'Create task', href: '/dashboard/tasks/new' },
  { id: 'deals', label: 'Deals', href: '/dashboard/deals' },
  { id: 'pipeline', label: 'Pipeline', href: '/dashboard/pipeline' },
  { id: 'companies', label: 'Companies', href: '/dashboard/companies' },
  { id: 'contacts', label: 'Contacts', href: '/dashboard/contacts' },
  {
    id: 'inventory',
    label: 'Inventory — Products',
    href: '/dashboard/inventory/products',
    keywords: 'stock sku catalog',
  },
  {
    id: 'inventory-brands',
    label: 'Product brands',
    href: '/dashboard/inventory/brands',
  },
  {
    id: 'inventory-warehouses',
    label: 'Warehouses',
    href: '/dashboard/inventory/warehouses',
    keywords: 'stock location',
  },
  {
    id: 'inventory-purchase',
    label: 'Purchases',
    href: '/dashboard/inventory/purchase',
    keywords: 'po buy',
  },
  {
    id: 'inventory-reports',
    label: 'Inventory reports',
    href: '/dashboard/inventory/reports',
  },
  {
    id: 'inventory-movements',
    label: 'Stock movements',
    href: '/dashboard/inventory/stock-movements',
  },
  {
    id: 'accounting',
    label: 'Accounting overview',
    href: '/dashboard/accounting/overview',
    keywords: 'finance',
  },
  {
    id: 'accounting-expenses',
    label: 'Expenses',
    href: '/dashboard/accounting/expenses',
  },
  {
    id: 'accounting-pl',
    label: 'Profit & loss',
    href: '/dashboard/accounting/profit-loss',
    keywords: 'p&l pnl',
  },
  {
    id: 'accounting-cash',
    label: 'Cash & bank',
    href: '/dashboard/accounting/cash-bank',
  },
  {
    id: 'accounting-receivables',
    label: 'Receivables',
    href: '/dashboard/accounting/receivables',
  },
  { id: 'courier', label: 'Courier Dashboard', href: '/dashboard/courier', keywords: 'pathao carrybee' },
  { id: 'ads', label: 'Ads', href: '/dashboard/ads', keywords: 'meta facebook marketing' },
  { id: 'ads-google', label: 'Google Ads', href: '/dashboard/ads/google' },
  { id: 'ads-tiktok', label: 'TikTok Ads', href: '/dashboard/ads/tiktok' },
  { id: 'incentive', label: 'Incentive', href: '/dashboard/incentive', keywords: 'kpi commission' },
  { id: 'support', label: 'Support tickets', href: '/dashboard/support' },
  { id: 'coupons', label: 'Coupons', href: '/dashboard/coupons', keywords: 'discount voucher' },
  { id: 'reports', label: 'Reports', href: '/dashboard/reports', keywords: 'analytics' },
  { id: 'automations', label: 'Automations', href: '/dashboard/automations', keywords: 'workflow rules' },
  { id: 'campaigns', label: 'Campaigns', href: '/dashboard/campaigns' },
  { id: 'recycle', label: 'Recycle Bin', href: '/dashboard/recycle-bin', keywords: 'deleted trash' },
  { id: 'import', label: 'Bulk import', href: '/dashboard/settings/import', keywords: 'csv upload' },
  { id: 'knowledge', label: 'Knowledge base', href: '/dashboard/knowledge', keywords: 'docs help' },
  { id: 'calendar', label: 'Calendar', href: '/dashboard/calendar' },
  { id: 'employees', label: 'Employees', href: '/dashboard/hr/employees', keywords: 'staff hr people' },
  { id: 'attendance', label: 'Attendance', href: '/dashboard/hr/attendance' },
  { id: 'corrections', label: 'Corrections', href: '/dashboard/hr/corrections' },
  { id: 'leave', label: 'Leave & late', href: '/dashboard/hr/leave' },
  {
    id: 'late-consider',
    label: 'Late consider',
    href: '/dashboard/hr/leave?tab=late',
  },
  { id: 'roster', label: 'Roster', href: '/dashboard/hr/roster', keywords: 'shift' },
  { id: 'payroll', label: 'Payroll', href: '/dashboard/hr/payroll', keywords: 'salary' },
  {
    id: 'staff-purchases',
    label: 'Staff purchases',
    href: '/dashboard/hr/staff-purchases',
  },
  { id: 'my-attendance', label: 'My attendance', href: '/dashboard/hr/my-attendance' },
  { id: 'my-leave', label: 'My leave', href: '/dashboard/hr/my-leave' },
  { id: 'my-roster', label: 'My roster', href: '/dashboard/hr/my-roster' },
  { id: 'my-payslip', label: 'My payslip', href: '/dashboard/hr/my-payslip' },
  { id: 'users', label: 'Users', href: '/dashboard/users', keywords: 'team members agents' },
  { id: 'roles', label: 'Roles & permissions', href: '/dashboard/settings/roles', keywords: 'rbac acl' },
  { id: 'settings', label: 'Settings', href: '/dashboard/settings' },
  {
    id: 'settings-org',
    label: 'Organization settings',
    href: '/dashboard/settings/organization',
  },
  { id: 'settings-brand', label: 'Brand settings', href: '/dashboard/settings/brand' },
  {
    id: 'settings-routing',
    label: 'Assignment routing',
    href: '/dashboard/settings/assignment-routing',
    keywords: 'auto assign',
  },
  {
    id: 'settings-order-statuses',
    label: 'Order status config',
    href: '/dashboard/settings/order-statuses',
  },
  {
    id: 'settings-form-options',
    label: 'Order form options',
    href: '/dashboard/settings/order-form-options',
  },
  {
    id: 'settings-layout',
    label: 'Dashboard layout',
    href: '/dashboard/settings/dashboard-layout',
    keywords: 'widgets',
  },
  {
    id: 'settings-security',
    label: 'Security / blocklist',
    href: '/dashboard/settings/security',
    keywords: 'blocked ip mobile',
  },
  {
    id: 'settings-integrations',
    label: 'Integrations',
    href: '/dashboard/settings/integrations',
  },
  {
    id: 'integ-pathao',
    label: 'Pathao integration',
    href: '/dashboard/settings/integrations/pathao',
    keywords: 'courier',
  },
  {
    id: 'integ-carrybee',
    label: 'Carrybee integration',
    href: '/dashboard/settings/integrations/carrybee',
    keywords: 'courier',
  },
  {
    id: 'integ-sms',
    label: 'SMS integration',
    href: '/dashboard/settings/integrations/sms',
  },
  {
    id: 'integ-ctc',
    label: 'Click to call',
    href: '/dashboard/settings/integrations/click-to-call',
    keywords: 'dialer ihelp',
  },
  {
    id: 'integ-websites',
    label: 'Website / Woo integrations',
    href: '/dashboard/settings/integrations/websites',
    keywords: 'webhook store',
  },
  {
    id: 'sms-templates',
    label: 'SMS templates',
    href: '/dashboard/settings/sms-templates',
  },
  { id: 'profile', label: 'My profile', href: '/dashboard/profile', keywords: 'account work email' },
  { id: 'notifications', label: 'Notifications', href: '/dashboard/notifications' },
  { id: 'platform', label: 'Platform', href: '/dashboard/platform', keywords: 'tenant admin' },
];

function navMatchesQuery(
  item: (typeof NAV_ACTIONS)[number],
  q: string,
): boolean {
  if (!q) return true;
  const hay = `${item.label} ${item.keywords ?? ''} ${item.href}`.toLowerCase();
  return hay.includes(q);
}

export type CommandPaletteItem = {
  type: 'nav' | 'queue' | 'order';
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

  const allowedNav = React.useMemo(
    () => NAV_ACTIONS.filter((item) => canAccessPath(item.href, permissions)),
    [permissions],
  );

  const navMatches = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = allowedNav.filter((item) => navMatchesQuery(item, q));
    // Empty query: show a short starter list; typing expands matches.
    if (!q) return matched.slice(0, 12);
    return matched.slice(0, 20);
  }, [query, allowedNav]);

  const queueMatches = React.useMemo(() => {
    if (!canSearchOrders) return [];
    const q = query.trim().toLowerCase();
    const pages = MOCK_ORDER_QUEUE_PAGES.filter(
      (p) =>
        p.showInNav &&
        (p.kind === 'list' || p.kind === 'tool' || p.kind === 'payments') &&
        canAccessPath(p.href, permissions),
    );
    if (!q) return pages.slice(0, 6);
    return pages
      .filter(
        (p) =>
          p.label.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          (p.description?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 8);
  }, [query, canSearchOrders, permissions]);

  const allItems = React.useMemo(() => {
    const items: CommandPaletteItem[] = [];
    const seenHref = new Set<string>();
    for (const nav of navMatches) {
      if (seenHref.has(nav.href)) continue;
      seenHref.add(nav.href);
      items.push({ type: 'nav', id: nav.id, label: nav.label, href: nav.href });
    }
    for (const page of queueMatches) {
      if (seenHref.has(page.href)) continue;
      seenHref.add(page.href);
      items.push({ type: 'queue', id: page.slug, label: page.label, href: page.href });
    }
    for (const order of orderResults) {
      const statusLabel =
        getStatusConfigBySlug(order.status)?.label ?? order.status;
      items.push({
        type: 'order',
        id: order.id,
        label: `${order.orderNumber} — ${order.customerName} (${order.customerPhone})`,
        href: `/dashboard/orders/${order.orderNumber}`,
        statusLabel,
      });
    }
    return items;
  }, [navMatches, orderResults, queueMatches]);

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
