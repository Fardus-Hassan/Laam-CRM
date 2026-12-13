import {
  MOCK_ORDER_QUEUE_PAGES,
  MOCK_ORDER_STATUSES,
} from '@/features/orders/data/mock-status-config';

/** @deprecated Use OrderQueuePage from order-status-config — kept for backward compatibility. */
export type OrderQueueId = string;

/** Avoid "Incomplete Orders Orders" when the status label already ends with Orders. */
export function formatStatusQueueTitle(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return 'Orders';
  if (/\borders\s*$/i.test(trimmed)) return trimmed;
  return `${trimmed} Orders`;
}

export type OrderQueueKind = 'form' | 'list' | 'failed' | 'tool' | 'payments';

export type OrderQueueDefinition = {
  id: string;
  label: string;
  href: string;
  kind: OrderQueueKind;
  filterStatus?: string;
  title: string;
  description: string;
  showInNav?: boolean;
};

function mapPageKind(kind: string): OrderQueueKind {
  if (kind === 'payments') {
    return 'payments';
  }
  if (kind === 'failed' || kind === 'tool' || kind === 'form' || kind === 'list') {
    return kind;
  }
  return 'list';
}

export const ORDER_QUEUE_REGISTRY: OrderQueueDefinition[] = [
  ...MOCK_ORDER_QUEUE_PAGES.map((page) => ({
    id: page.slug,
    label: page.label,
    href: page.href,
    kind: mapPageKind(page.kind),
    filterStatus: page.defaultChildSlug,
    title: page.title,
    description: page.description,
    showInNav: page.showInNav,
  })),
  ...MOCK_ORDER_STATUSES.filter((s) => s.displayMode !== 'filter_only').map((status) => ({
    id: status.slug,
    label: status.label,
    href: `/dashboard/orders?status=${status.slug}`,
    kind: 'list' as const,
    filterStatus: status.slug,
    title: formatStatusQueueTitle(status.label),
    description: `Orders in ${status.label} status.`,
    showInNav: status.displayMode === 'sidebar',
  })),
];

const registryByStatus = new Map(
  ORDER_QUEUE_REGISTRY.filter((q) => q.filterStatus).map((q) => [q.filterStatus!, q]),
);

export function getOrderQueueByStatus(status: string): OrderQueueDefinition | undefined {
  return registryByStatus.get(status);
}

export function getOrderQueuePageCopy(status: string | 'all') {
  if (status === 'all') {
    return ORDER_QUEUE_REGISTRY.find((q) => q.id === 'all')!;
  }
  return getOrderQueueByStatus(status) ?? ORDER_QUEUE_REGISTRY.find((q) => q.id === 'all')!;
}

export function parseOrderQueueStatus(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const match = MOCK_ORDER_STATUSES.find((s) => s.slug === value);
  return match?.slug ?? value;
}

export const ORDER_QUEUE_NAV_ITEMS = ORDER_QUEUE_REGISTRY.filter((q) => q.showInNav);
