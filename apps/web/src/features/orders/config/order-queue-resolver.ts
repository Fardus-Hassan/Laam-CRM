import type { BulkActionId } from '@laam/types';

import {
  DEFAULT_ORDER_BULK_ACTIONS,
  resolveConfiguredBulkActions,
} from '@/features/orders/config/bulk-actions-registry';
import { formatStatusQueueTitle } from '@/features/orders/config/order-queue-registry';
import {
  getQueueChildStatusSlugs,
  getQueuePageBySlug,
  getStatusConfigBySlug,
  MOCK_ORDER_QUEUE_PAGES,
} from '@/features/orders/data/mock-status-config';
import { getOrderStatuses } from '@/features/orders/data/order-status-store';
import { STATUS_QUEUE_FOLDER_SLUGS } from '@/features/orders/lib/order-status-hierarchy';

export type OrderQueueContext = {
  queueSlug: string;
  kind: 'all' | 'status' | 'parent' | 'tool' | 'payments' | 'form' | 'more';
  title: string;
  description: string;
  href: string;
  /** Active status filter (undefined = all orders). */
  statusFilter?: string;
  /** Active courier-status tab (`pathao` + slug). Wins over statusFilter. */
  courierFilter?: { provider: string; slug: string };
  /** Parent queue with nested tabs. */
  parentSlug?: string;
  childStatusSlugs?: string[];
  defaultChildSlug?: string;
  bulkActions: BulkActionId[];
  showGroupByStatus: boolean;
  showFilterPanel: boolean;
  showSalesSummary: boolean;
  followUpDue?: boolean;
};

const DEFAULT_LIST_CONTEXT: Pick<
  OrderQueueContext,
  'showFilterPanel' | 'showSalesSummary' | 'bulkActions'
> = {
  showFilterPanel: true,
  showSalesSummary: true,
  bulkActions: [...DEFAULT_ORDER_BULK_ACTIONS],
};

/** Accept only safe status slugs from the URL (blocks junk deep links). */
const STATUS_SLUG_PATTERN = /^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$/i;

/** Humanize a status slug when config is not hydrated yet (e.g. `rts_carrybee` → `Rts Carrybee`). */
function labelFromStatusSlug(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function isValidStatusSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 64 && STATUS_SLUG_PATTERN.test(slug);
}

function bulkActionsForStatusSlug(statusSlug: string | undefined): BulkActionId[] {
  if (!statusSlug) return [...DEFAULT_ORDER_BULK_ACTIONS];
  const statusConfig = getStatusConfigBySlug(statusSlug);
  return resolveConfiguredBulkActions(statusConfig?.bulkActions);
}

/** Tab strip parent: own nested tabs, or sibling strip under a status/queue parent. */
function resolveStatusTabParentSlug(
  statusSlug: string,
  parentSlug: string | undefined,
): string | undefined {
  if (parentSlug) {
    const siblings = getQueueChildStatusSlugs(parentSlug);
    if (siblings.includes(statusSlug) || siblings.length > 0) {
      if (siblings.includes(statusSlug)) return parentSlug;
    }
  }
  const ownChildren = getQueueChildStatusSlugs(statusSlug);
  return ownChildren.length > 0 ? statusSlug : undefined;
}

export type OrderQueueSearch = {
  courier?: string;
  courierStatusSlug?: string;
  tabParent?: string;
};

function courierFilterFrom(
  extras?: OrderQueueSearch,
): OrderQueueContext['courierFilter'] {
  if (!extras?.courier || !extras.courierStatusSlug) return undefined;
  return { provider: extras.courier, slug: extras.courierStatusSlug };
}

export function resolveOrderQueueFromPath(
  pathname: string,
  statusParam?: string,
  queueSlug?: string,
  extras?: OrderQueueSearch,
): OrderQueueContext {
  if (pathname.includes('/orders/tools/bulk-print')) {
    const page = getQueuePageBySlug('bulk_print')!;
    return {
      queueSlug: 'bulk_print',
      kind: 'tool',
      title: page.title,
      description: page.description,
      href: page.href,
      bulkActions: [],
      showGroupByStatus: false,
      showFilterPanel: false,
      showSalesSummary: false,
    };
  }

  if (pathname.includes('/orders/tools/send-courier-barcode')) {
    const page = getQueuePageBySlug('send_courier_barcode')!;
    return {
      queueSlug: 'send_courier_barcode',
      kind: 'tool',
      title: page.title,
      description: page.description,
      href: page.href,
      bulkActions: [],
      showGroupByStatus: false,
      showFilterPanel: false,
      showSalesSummary: false,
    };
  }

  if (pathname.includes('/orders/payments')) {
    const page = getQueuePageBySlug('payments')!;
    return {
      queueSlug: 'payments',
      kind: 'payments',
      title: page.title,
      description: page.description,
      href: page.href,
      bulkActions: [],
      showGroupByStatus: false,
      showFilterPanel: false,
      showSalesSummary: false,
    };
  }

  if (pathname.includes('/orders/statuses')) {
    const allPage = getQueuePageBySlug('all')!;
    return {
      queueSlug: 'all',
      kind: 'all',
      title: allPage.title,
      description: allPage.description,
      href: allPage.href,
      bulkActions: DEFAULT_LIST_CONTEXT.bulkActions,
      showGroupByStatus: true,
      showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
      showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
    };
  }

  if (queueSlug) {
    const page = getQueuePageBySlug(queueSlug);
    if (page?.kind === 'list' && page.slug !== 'all' && page.slug !== 'more_statuses') {
      const childStatusSlugs = getQueueChildStatusSlugs(page.slug);
      const courierFilter = courierFilterFrom(extras);
      const activeChild = courierFilter
        ? undefined
        : (statusParam ??
          (childStatusSlugs.length > 0
            ? (page.defaultChildSlug ?? childStatusSlugs[0])
            : page.defaultChildSlug));

      return {
        queueSlug: page.slug,
        kind: 'parent',
        title: page.title,
        description: page.description,
        href: page.href,
        statusFilter: activeChild,
        courierFilter,
        parentSlug: page.slug,
        childStatusSlugs: childStatusSlugs.length > 0 ? childStatusSlugs : undefined,
        defaultChildSlug: page.defaultChildSlug,
        bulkActions: bulkActionsForStatusSlug(activeChild),
        showGroupByStatus: false,
        showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
        showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
        followUpDue: page.followUpDue || page.slug === 'followups' ? true : undefined,
      };
    }
  }

  if (statusParam) {
    const statusConfig = getStatusConfigBySlug(statusParam);
    if (statusConfig) {
      const tabParentSlug = resolveStatusTabParentSlug(statusParam, statusConfig.parentSlug);
      const childStatusSlugs = tabParentSlug
        ? getQueueChildStatusSlugs(tabParentSlug)
        : [];
      const tabParentIsQueue =
        tabParentSlug != null && STATUS_QUEUE_FOLDER_SLUGS.has(tabParentSlug);
      const parentHref = tabParentIsQueue
        ? `/dashboard/orders/queues/${tabParentSlug}`
        : '/dashboard/orders';

      return {
        queueSlug: statusParam,
        kind: childStatusSlugs.length > 0 ? 'parent' : 'status',
        title: tabParentIsQueue
          ? (getQueuePageBySlug(tabParentSlug!)?.title ?? statusConfig.label)
          : tabParentSlug && tabParentSlug !== statusParam
            ? (getStatusConfigBySlug(tabParentSlug)?.label ?? statusConfig.label)
            : childStatusSlugs.length > 0
              ? statusConfig.label
              : formatStatusQueueTitle(statusConfig.label),
        description: tabParentIsQueue
          ? (getQueuePageBySlug(tabParentSlug!)?.description ??
            `Orders in ${statusConfig.label} status.`)
          : `Orders in ${statusConfig.label} status.`,
        href: parentHref,
        statusFilter: statusConfig.slug,
        parentSlug: tabParentSlug,
        childStatusSlugs: childStatusSlugs.length > 0 ? childStatusSlugs : undefined,
        bulkActions: resolveConfiguredBulkActions(statusConfig.bulkActions),
        showGroupByStatus: false,
        showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
        showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
        followUpDue: tabParentSlug === 'followups' ? true : undefined,
      };
    }

    // Cold reload / first visit: org custom statuses (e.g. rts_carrybee) may not be in seed
    // defaults yet. Keep a validated ?status= as a dedicated queue until API/session cache
    // hydrates so list shell never treats the page as All Orders and strips the param.
    if (isValidStatusSlug(statusParam)) {
      const label = labelFromStatusSlug(statusParam);
      return {
        queueSlug: statusParam,
        kind: 'status',
        title: formatStatusQueueTitle(label),
        description: `Orders in ${label} status.`,
        href: '/dashboard/orders',
        statusFilter: statusParam,
        bulkActions: DEFAULT_LIST_CONTEXT.bulkActions,
        showGroupByStatus: false,
        showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
        showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
      };
    }
  }

  const courierFilter = courierFilterFrom(extras);
  if (courierFilter && extras?.tabParent) {
    const parent = extras.tabParent;
    const childStatusSlugs = getQueueChildStatusSlugs(parent);
    const queuePage = getQueuePageBySlug(parent);
    const statusConfig = getStatusConfigBySlug(parent);
    return {
      queueSlug: parent,
      kind: 'parent',
      title: queuePage?.title ?? statusConfig?.label ?? 'Orders',
      description:
        queuePage?.description ?? `Orders in ${statusConfig?.label ?? parent}.`,
      href: queuePage ? queuePage.href : '/dashboard/orders',
      parentSlug: parent,
      childStatusSlugs: childStatusSlugs.length > 0 ? childStatusSlugs : undefined,
      courierFilter,
      bulkActions: statusConfig
        ? resolveConfiguredBulkActions(statusConfig.bulkActions)
        : DEFAULT_LIST_CONTEXT.bulkActions,
      showGroupByStatus: false,
      showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
      showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
      followUpDue: parent === 'followups' ? true : undefined,
    };
  }

  const allPage = getQueuePageBySlug('all')!;
  return {
    queueSlug: 'all',
    kind: 'all',
    title: allPage.title,
    description: allPage.description,
    href: allPage.href,
    bulkActions: DEFAULT_LIST_CONTEXT.bulkActions,
    showGroupByStatus: true,
    showFilterPanel: DEFAULT_LIST_CONTEXT.showFilterPanel,
    showSalesSummary: DEFAULT_LIST_CONTEXT.showSalesSummary,
  };
}

export function getAllStatusConfigs() {
  return getOrderStatuses();
}

export function getAllQueuePages() {
  return MOCK_ORDER_QUEUE_PAGES;
}
