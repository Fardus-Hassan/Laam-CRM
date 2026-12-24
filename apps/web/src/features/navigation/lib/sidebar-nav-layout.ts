import { incompleteReasonSchema, type SidebarNavLayout } from '@laam/types';
import { getCustomIncompleteReasons } from '@/features/orders/data/incomplete-settings-store';
import {
  BarChart3,
  Briefcase,
  CheckSquare,
  Folder,
  LayoutDashboard,
  Megaphone,
  Package,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import { getUniversalNavRegistry } from '@/features/navigation/config/universal-nav-registry';
import type {
  NavChildDefinition,
  UniversalNavGroup,
  UniversalNavItem,
} from '@/features/navigation/types/universal-nav';

export const CUSTOM_SECTION_PREFIX = 'section:';
export const CUSTOM_FOLDER_PREFIX = 'folder:';

export function isCustomSectionId(id: string): boolean {
  return id.startsWith(CUSTOM_SECTION_PREFIX);
}

export function isCustomFolderId(id: string): boolean {
  return id.startsWith(CUSTOM_FOLDER_PREFIX);
}

export function newCustomSectionId(): string {
  return `${CUSTOM_SECTION_PREFIX}${crypto.randomUUID()}`;
}

export function newCustomFolderId(): string {
  return `${CUSTOM_FOLDER_PREFIX}${crypto.randomUUID()}`;
}

type IndexedNode = {
  id: string;
  title: string;
  url?: string;
  permissions: UniversalNavItem['permissions'];
  badge?: number;
  icon?: LucideIcon;
  children?: NavChildDefinition[];
  /** Top-level registry item (can be a folder itself). */
  isTopLevel: boolean;
};

function walkChildren(
  nodes: NavChildDefinition[] | undefined,
  into: Map<string, IndexedNode>,
): void {
  if (!nodes?.length) return;
  for (const node of nodes) {
    into.set(node.id, {
      id: node.id,
      title: node.title,
      url: node.url,
      permissions: node.permissions,
      badge: node.badge,
      children: node.children,
      isTopLevel: false,
    });
    walkChildren(node.children, into);
  }
}

/** Flat index of every registry item + nested child by id. */
export function indexRegistryNodes(
  groups: UniversalNavGroup[],
): Map<string, IndexedNode> {
  const map = new Map<string, IndexedNode>();
  for (const group of groups) {
    for (const item of group.items) {
      map.set(item.id, {
        id: item.id,
        title: item.title,
        url: item.url,
        permissions: item.permissions,
        badge: item.badge,
        icon: item.icon,
        children: item.children,
        isTopLevel: true,
      });
      walkChildren(item.children, map);
    }
  }
  return map;
}

function pickId(
  index: Map<string, IndexedNode>,
  used: Set<string>,
  ...candidates: string[]
): string | undefined {
  for (const raw of candidates) {
    const options = [raw, `orders-status-${raw}`, `orders-${raw}`];
    for (const id of options) {
      if (index.has(id) && !used.has(id)) return id;
    }
  }
  return undefined;
}

function takeMany(
  index: Map<string, IndexedNode>,
  used: Set<string>,
  candidates: string[][],
): string[] {
  const out: string[] = [];
  for (const group of candidates) {
    const id = pickId(index, used, ...group);
    if (id) {
      used.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Registry leaf ids that belong under HRM & Payroll by default. */
const HRM_LEAF_IDS = [
  'hr-employees',
  'hr-attendance',
  'hr-corrections',
  'hr-roster',
  'hr-leave',
  'hr-payroll',
  'hr-staff-purchases',
  'incentive',
  'my-attendance',
  'my-roster',
  'my-leave',
  'my-payslip',
] as const;

/** Parent module + leaves — any of these belong under folder:hrm. */
const HRM_NAV_ID_SET = new Set<string>(['hrm', ...HRM_LEAF_IDS]);

/** Registry ids for the All Orders queue leaf (`orders-all` after buildOrdersNav). */
const ALL_ORDERS_LEAF_IDS = new Set([
  'all',
  'orders-all',
  'order_dashboard',
  'confirmed_dashboard',
  'orders-order_dashboard',
  'orders-confirmed_dashboard',
]);

function isAllOrdersLeafId(id: string): boolean {
  return ALL_ORDERS_LEAF_IDS.has(id);
}

const ICON_BY_HINT: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  orders: ShoppingCart,
  courier: Truck,
  inventory: Package,
  people: Users,
  hrm: Briefcase,
  payroll: Wallet,
  marketing: Megaphone,
  accounting: Wallet,
  finance: Wallet,
  incentive: BarChart3,
  reports: BarChart3,
  work: CheckSquare,
  settings: Settings,
  followup: CheckSquare,
};

/**
 * COO PDF default sidebar structure.
 * Child titles always come from the live registry / order-status config.
 */
export function buildDefaultSidebarNavLayout(
  groups: UniversalNavGroup[],
): SidebarNavLayout {
  const index = indexRegistryNodes(groups);
  const used = new Set<string>();

  const pendingChildren = takeMany(index, used, [
    ['create_new', 'create', 'create_order', 'new'],
    // Call-confirm queue + Pending status (confirmation team primary inbox)
    ['pendings', 'pending'],
    ['processing'],
    ['good_but_no_response', 'good-but-no-response'],
    ['no_response', 'no-response'],
    ['advanced_payment', 'advanced-payment'],
    ['hold', 'on_hold'],
    ['courier_hold'],
    ['hold_followup'],
    ['pre_order', 'pre-order', 'preorder'],
    ['cancelled', 'canceled'],
  ]);

  // All Orders is its own top-level parent (below Dashboard), not under Confirmed.
  const allOrdersChildren = takeMany(index, used, [
    ['all', 'order_dashboard', 'confirmed_dashboard'],
  ]);

  const confirmedChildren = takeMany(index, used, [
    ['variation_1'],
    ['variation_2'],
    ['variation_3'],
  ]);

  const courierChildren = takeMany(index, used, [
    ['courier'],
    ['rts_pathao', 'rts-pathao'],
    ['rts_carrybee', 'rts-carrybee'],
    ['in_courier'],
    ['delivered'],
    ['completed'],
    ['partial_delivered', 'partial-delivered'],
    ['pending_return'],
    ['returned'],
  ]);

  // Prefer dedicated followups leaf; fall back to work folder children later.
  const followupChildren = takeMany(index, used, [['followups', 'activities']]);

  const customersChildren = takeMany(index, used, [
    ['customers', 'customers-all'],
  ]);

  const sections = [
    { id: 'section:main', label: '' },
    { id: 'section:operations', label: 'Operations' },
    { id: 'section:growth', label: 'Growth' },
    { id: 'section:business', label: 'Business' },
    { id: 'section:administration', label: 'Administration' },
  ];

  const folders: SidebarNavLayout['folders'] = [
    {
      id: 'folder:dashboard',
      sectionId: 'section:main',
      label: 'Dashboard',
      iconFromId: 'dashboard',
    },
    {
      id: 'folder:all-orders',
      sectionId: 'section:main',
      label: 'All Orders',
      iconFromId: 'orders',
    },
    {
      id: 'folder:pending-orders',
      sectionId: 'section:operations',
      label: 'Pending Orders',
      iconFromId: 'orders',
    },
    {
      id: 'folder:incomplete',
      sectionId: 'section:operations',
      label: 'Incomplete Orders',
      iconFromId: 'orders',
    },
    {
      id: 'folder:confirmed-orders',
      sectionId: 'section:operations',
      label: 'Confirmed Orders',
      iconFromId: 'orders',
    },
    {
      id: 'folder:courier-delivery',
      sectionId: 'section:operations',
      label: 'Courier & Delivery',
      iconFromId: 'courier',
    },
    {
      id: 'folder:task-followup',
      sectionId: 'section:operations',
      label: 'Task & Followup',
      iconFromId: 'work',
    },
    {
      id: 'folder:inventory',
      sectionId: 'section:operations',
      label: 'Inventory',
      iconFromId: 'inventory',
    },
    {
      id: 'folder:people',
      sectionId: 'section:operations',
      label: 'People Management',
      iconFromId: 'people',
    },
    {
      id: 'folder:marketing',
      sectionId: 'section:growth',
      label: 'Marketing',
      iconFromId: 'marketing',
    },
    {
      id: 'folder:customers',
      sectionId: 'section:growth',
      label: 'Customers',
      iconFromId: 'people',
    },
    {
      id: 'folder:finance',
      sectionId: 'section:business',
      label: 'Finance',
      iconFromId: 'accounting',
    },
    {
      id: 'folder:hrm',
      sectionId: 'section:business',
      label: 'HRM & Payroll',
      iconFromId: 'hrm',
    },
    {
      id: 'folder:reports',
      sectionId: 'section:business',
      label: 'Reports',
      iconFromId: 'reports',
    },
    {
      id: 'folder:workspace',
      sectionId: 'section:business',
      label: 'Workspace',
      iconFromId: 'work',
    },
    {
      id: 'folder:settings',
      sectionId: 'section:administration',
      label: 'Settings',
      iconFromId: 'settings',
    },
    {
      id: 'folder:support',
      sectionId: 'section:administration',
      label: 'Support',
      iconFromId: 'support',
    },
  ];

  const incompleteStatusId = pickId(
    index,
    used,
    'incomplete',
    'incomplete_orders',
    'pending_incomplete',
  );
  if (incompleteStatusId) used.add(incompleteStatusId);
  const incompleteChildren = [
    'incomplete-dashboard',
    ...(incompleteStatusId ? [incompleteStatusId] : []),
    ...incompleteReasonSchema.options.map((reason) => `incomplete-reason-${reason}`),
  ];

  const childrenByFolderId: Record<string, string[]> = {
    'folder:dashboard': takeMany(index, used, [['dashboard']]),
    'folder:all-orders': allOrdersChildren,
    'folder:pending-orders': pendingChildren,
    'folder:incomplete': incompleteChildren,
    'folder:confirmed-orders': confirmedChildren,
    'folder:courier-delivery': courierChildren,
    'folder:task-followup': followupChildren.length
      ? followupChildren
      : takeMany(index, used, [['tasks'], ['activities']]),
    'folder:inventory': takeMany(index, used, [['inventory']]),
    'folder:people': takeMany(index, used, [['leads'], ['contacts']]),
    'folder:marketing': takeMany(index, used, [
      ['meta-ads-overview'],
      ['meta-ads-real-sales'],
      ['meta-ads-campaigns'],
      ['meta-ads-adsets'],
      ['meta-ads-ads'],
      ['tiktok-ads-overview'],
      ['tiktok-ads-real-sales'],
      ['tiktok-ads-campaigns'],
      ['tiktok-ads-adgroups'],
      ['tiktok-ads-ads'],
      ['google-ads-overview'],
      ['google-ads-real-sales'],
      ['google-ads-campaigns'],
      ['google-ads-adgroups'],
      ['google-ads-ads'],
      ['campaigns-active'],
      ['campaigns-budget'],
      ['campaigns-landing'],
    ]),
    'folder:customers': customersChildren.length
      ? customersChildren
      : takeMany(index, used, [['customers']]),
    'folder:finance': takeMany(index, used, [['accounting']]),
    'folder:hrm': (() => {
      const moduleId = takeMany(index, used, [['hrm']]);
      if (moduleId.length) return moduleId;
      return takeMany(
        index,
        used,
        HRM_LEAF_IDS.map((id) => [id]),
      );
    })(),
    'folder:reports': takeMany(index, used, [['reports']]),
    'folder:workspace': takeMany(index, used, [
      ['tasks'],
      ['notifications'],
      ['calendar'],
      ['automations'],
      ['knowledge'],
      ['coupons'],
    ]),
    'folder:settings': takeMany(index, used, [['settings']]),
    'folder:support': takeMany(index, used, [['support']]),
  };

  // Unplaced registry nodes stay out of the live sidebar — Brand editor
  // "Available" pool lists them for drag-into-folder. Do not auto-append.

  const placedIds = new Set(Object.values(childrenByFolderId).flat());

  return {
    version: 1,
    sections,
    folders,
    childrenByFolderId,
    hiddenIds: [],
    seededIds: [
      ...SEEDED_NAV_PLACEMENTS.map((seed) => seed.id).filter((id) =>
        placedIds.has(id),
      ),
      // These placements are already in the default tree. Marking them seeded
      // stops a later drag from being pulled back into the legacy slot.
      'folder:all-orders',
      'orders-pendings',
      'orders-status-incomplete',
      'incomplete-sidebar-pages',
      'hrm',
    ],
  };
}

/**
 * Leaves added to the default layout after orgs already saved one. Placed once
 * into existing layouts; `seededIds` keeps a later move / removal from reverting.
 */
const SEEDED_NAV_PLACEMENTS: {
  id: string;
  folderId: string;
  afterIds: string[];
}[] = [
  {
    id: 'orders-status-completed',
    folderId: 'folder:courier-delivery',
    afterIds: ['orders-status-delivered', 'orders-delivered', 'delivered'],
  },
  {
    id: 'orders-status-courier_hold',
    folderId: 'folder:pending-orders',
    afterIds: ['orders-status-hold', 'orders-hold', 'hold'],
  },
  { id: 'tiktok-ads-overview', folderId: 'folder:marketing', afterIds: ['meta-ads-ads'] },
  { id: 'tiktok-ads-real-sales', folderId: 'folder:marketing', afterIds: ['tiktok-ads-overview'] },
  { id: 'tiktok-ads-campaigns', folderId: 'folder:marketing', afterIds: ['tiktok-ads-real-sales'] },
  { id: 'tiktok-ads-adgroups', folderId: 'folder:marketing', afterIds: ['tiktok-ads-campaigns'] },
  { id: 'tiktok-ads-ads', folderId: 'folder:marketing', afterIds: ['tiktok-ads-adgroups'] },
  { id: 'google-ads-overview', folderId: 'folder:marketing', afterIds: ['tiktok-ads-ads'] },
  { id: 'google-ads-real-sales', folderId: 'folder:marketing', afterIds: ['google-ads-overview'] },
  { id: 'google-ads-campaigns', folderId: 'folder:marketing', afterIds: ['google-ads-real-sales'] },
  { id: 'google-ads-adgroups', folderId: 'folder:marketing', afterIds: ['google-ads-campaigns'] },
  { id: 'google-ads-ads', folderId: 'folder:marketing', afterIds: ['google-ads-adgroups'] },
];

function applySeededPlacements(
  childrenByFolderId: Record<string, string[]>,
  hidden: Set<string>,
  seeded: Set<string>,
  defaults: SidebarNavLayout,
  folderIds: Set<string>,
): void {
  const placed = new Set(Object.values(childrenByFolderId).flat());
  for (const seed of SEEDED_NAV_PLACEMENTS) {
    if (seeded.has(seed.id) || !folderIds.has(seed.folderId)) continue;
    if (!defaults.childrenByFolderId[seed.folderId]?.includes(seed.id))
      continue;
    seeded.add(seed.id);
    if (placed.has(seed.id) || hidden.has(seed.id)) continue;
    const list = [...(childrenByFolderId[seed.folderId] ?? [])];
    const anchor = list.findIndex((id) => seed.afterIds.includes(id));
    list.splice(anchor >= 0 ? anchor + 1 : list.length, 0, seed.id);
    childrenByFolderId[seed.folderId] = list;
    placed.add(seed.id);
  }
}

function resolveIcon(
  folder: SidebarNavLayout['folders'][number],
  index: Map<string, IndexedNode>,
): LucideIcon {
  if (folder.iconFromId) {
    const from = index.get(folder.iconFromId);
    if (from?.icon) return from.icon;
    const hint = folder.iconFromId.toLowerCase();
    for (const [key, icon] of Object.entries(ICON_BY_HINT)) {
      if (hint.includes(key)) return icon;
    }
  }
  const label = folder.label.toLowerCase();
  for (const [key, icon] of Object.entries(ICON_BY_HINT)) {
    if (label.includes(key)) return icon;
  }
  return Folder;
}

function toChild(
  node: IndexedNode,
  hidden: Set<string>,
  explicit: Set<string>,
): NavChildDefinition | null {
  if (hidden.has(node.id)) return null;
  if (node.url) {
    return {
      id: node.id,
      title: node.title,
      url: node.url,
      permissions: node.permissions,
      badge: node.badge,
      children: node.children
        ?.filter((child) => !explicit.has(child.id))
        .map((child) => {
          const indexed = {
            id: child.id,
            title: child.title,
            url: child.url,
            permissions: child.permissions,
            badge: child.badge,
            children: child.children,
            isTopLevel: false,
          } satisfies IndexedNode;
          return toChild(indexed, hidden, explicit);
        })
        .filter((child): child is NavChildDefinition => Boolean(child)),
    };
  }

  // Top-level module without own URL (e.g. inventory) — expand its children
  if (node.children?.length) {
    const kids = node.children
      .map((child) => {
        const indexed: IndexedNode = {
          id: child.id,
          title: child.title,
          url: child.url,
          permissions: child.permissions,
          badge: child.badge,
          children: child.children,
          isTopLevel: false,
        };
        return toChild(indexed, hidden, explicit);
      })
      .filter((child): child is NavChildDefinition => Boolean(child));
    // Represent as a single expandable child group by promoting children flat
    // when parent has no URL — return null and let caller flatten.
    void kids;
  }
  return null;
}

function expandPlacedNode(
  node: IndexedNode,
  hidden: Set<string>,
  explicit: Set<string>,
): NavChildDefinition[] {
  if (hidden.has(node.id)) return [];

  // Leaf with URL (keeps nested children — e.g. All Customers → 1x/2x/Loyal)
  if (node.url) {
    const child = toChild(node, hidden, explicit);
    return child ? [child] : [];
  }

  // Module folder (inventory, settings…) — surface its children under our custom folder
  if (node.children?.length) {
    return node.children.flatMap((child) => {
      const indexed: IndexedNode = {
        id: child.id,
        title: child.title,
        url: child.url,
        permissions: child.permissions,
        badge: child.badge,
        children: child.children,
        isTopLevel: false,
      };
      return expandPlacedNode(indexed, hidden, explicit);
    });
  }

  return [];
}

/**
 * Rebuild sidebar groups from an org layout.
 * Leaves keep registry urls / permissions / titles (except folder/section labels).
 */
export function applySidebarNavLayout(
  groups: UniversalNavGroup[],
  layout: SidebarNavLayout,
): UniversalNavGroup[] {
  const index = indexRegistryNodes(groups);
  const hidden = new Set(layout.hiddenIds ?? []);
  const locked = groups.filter((g) => g.id === 'platform');

  /** Leaves placed directly in a folder — module expansion elsewhere must not repeat them. */
  const placedFolderById = new Map<string, string>();
  for (const [folderId, ids] of Object.entries(
    layout.childrenByFolderId ?? {},
  )) {
    for (const id of ids) {
      if (index.get(id)?.url) placedFolderById.set(id, folderId);
    }
  }

  const result: UniversalNavGroup[] = [];

  for (const section of layout.sections) {
    const sectionFolders = layout.folders.filter(
      (folder) => folder.sectionId === section.id,
    );
    const items: UniversalNavItem[] = [];

    for (const folder of sectionFolders) {
      const rawPlaced = layout.childrenByFolderId[folder.id] ?? [];
      const placedIds = rawPlaced;
      const children: NavChildDefinition[] = [];

      // Special case: single dashboard leaf → top-level link item
      if (
        placedIds.length === 1 &&
        placedIds[0] === 'dashboard' &&
        folder.id === 'folder:dashboard'
      ) {
        const dash = index.get('dashboard');
        if (dash && !hidden.has('dashboard')) {
          items.push({
            id: folder.id,
            title: folder.label || dash.title,
            icon: dash.icon ?? LayoutDashboard,
            url: dash.url,
            permissions: dash.permissions,
            badge: dash.badge,
          });
          continue;
        }
      }

      // All Orders queue → top-level parent link (same pattern as Dashboard)
      if (folder.id === 'folder:all-orders') {
        const leafId =
          placedIds.length === 1 && isAllOrdersLeafId(placedIds[0]!)
            ? placedIds[0]!
            : placedIds.find((id) => isAllOrdersLeafId(id));
        const allOrders = leafId ? index.get(leafId) : undefined;
        if (allOrders?.url && !hidden.has(allOrders.id)) {
          items.push({
            id: folder.id,
            title: folder.label || 'All Orders',
            icon: resolveIcon(folder, index),
            url: allOrders.url,
            permissions: allOrders.permissions,
            badge: allOrders.badge,
          });
          continue;
        }
      }

      for (const childId of placedIds) {
        const node = index.get(childId);
        if (!node) continue;
        const expanded = expandPlacedNode(node, hidden, new Set(placedFolderById.keys()));
        children.push(
          ...(node.url
            ? expanded
            : expanded.filter(
                (child) => placedFolderById.get(child.id) === undefined,
              )),
        );
      }

      // Deduplicate by id while preserving order
      const seen = new Set<string>();
      const uniqueChildren = children.filter((child) => {
        if (seen.has(child.id)) return false;
        seen.add(child.id);
        return true;
      });

      // If folder maps 1:1 to a registry module with URL and no children after expand
      if (!uniqueChildren.length) {
        const registryFolder = index.get(
          folder.iconFromId ?? folder.id.replace(/^folder:/, ''),
        );
        if (registryFolder?.url && !hidden.has(registryFolder.id)) {
          items.push({
            id: folder.id,
            title: folder.label,
            icon: resolveIcon(folder, index),
            url: registryFolder.url,
            permissions: registryFolder.permissions,
            badge: registryFolder.badge,
          });
          continue;
        }
      }

      if (!uniqueChildren.length) continue;

      const perms = [
        ...new Set(uniqueChildren.flatMap((child) => child.permissions)),
      ];
      const badgeSum = uniqueChildren.reduce(
        (sum, child) => sum + (child.badge ?? 0),
        0,
      );

      items.push({
        id: folder.id,
        title: folder.label,
        icon: resolveIcon(folder, index),
        permissions: perms.length ? perms : ['dashboard.view'],
        badge: badgeSum > 0 ? badgeSum : undefined,
        children: uniqueChildren,
      });
    }

    if (!items.length) continue;
    result.push({
      id: section.id,
      label: section.label,
      items,
    });
  }

  return [...result, ...locked];
}

const INCOMPLETE_NAV_ID = 'orders-status-incomplete';
const INCOMPLETE_NAV_ALIASES = new Set([
  INCOMPLETE_NAV_ID,
  'incomplete',
  'orders-incomplete',
  'orders-failed',
  'failed',
]);
const PENDING_INBOX_IDS = new Set([
  'pendings',
  'pending',
  'orders-pendings',
  'orders-status-pending',
]);

/**
 * Older layouts are missing Incomplete Orders (it replaced Failed Orders).
 * Place it under Pending once. After that, a drag to another folder stays.
 */
function ensureIncompleteUnderPending(
  childrenByFolderId: Record<string, string[]>,
  hidden: Set<string>,
  seeded: Set<string>,
): void {
  const alreadyPlaced = Object.values(childrenByFolderId).some((ids) =>
    ids.some((id) => INCOMPLETE_NAV_ALIASES.has(id)),
  );
  if (seeded.has(INCOMPLETE_NAV_ID) || alreadyPlaced) {
    seeded.add(INCOMPLETE_NAV_ID);
    for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
      const next = [
        ...new Set(
          ids.map((id) =>
            INCOMPLETE_NAV_ALIASES.has(id) ? INCOMPLETE_NAV_ID : id,
          ),
        ),
      ];
      childrenByFolderId[folderId] = next;
    }
    return;
  }
  seeded.add(INCOMPLETE_NAV_ID);

  for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
    childrenByFolderId[folderId] = ids.filter(
      (id) => !INCOMPLETE_NAV_ALIASES.has(id),
    );
  }
  if (hidden.has(INCOMPLETE_NAV_ID)) return;

  const pending = [...(childrenByFolderId['folder:pending-orders'] ?? [])];
  let insertAt = -1;
  pending.forEach((id, i) => {
    if (PENDING_INBOX_IDS.has(id)) insertAt = i + 1;
  });
  if (insertAt < 0) {
    const createIdx = pending.findIndex(
      (id) => id === 'create_new' || id === 'orders-create_new',
    );
    insertAt = createIdx + 1;
  }
  pending.splice(insertAt, 0, INCOMPLETE_NAV_ID);
  childrenByFolderId['folder:pending-orders'] = pending;
}

/**
 * Older Brand layouts store one `marketing` module. The live sidebar expands
 * that into pages, but the editor could not hide a single page. Split it into
 * the same page rows the sidebar shows. Later registry pages are inserted once.
 */
function expandMarketingPages(
  childrenByFolderId: Record<string, string[]>,
  hiddenIds: string[],
  pageIds: string[],
  seeded: Set<string>,
): string[] {
  const pages = pageIds.filter((id) => id !== 'marketing');
  if (!pages.length) return hiddenIds;

  const hidden = new Set(hiddenIds);
  const hidePages = hidden.has('marketing');
  const alreadyPlaced = new Set<string>();
  for (const ids of Object.values(childrenByFolderId)) {
    for (const id of ids) {
      if (id !== 'marketing') alreadyPlaced.add(id);
    }
  }

  for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
    if (!ids.includes('marketing')) continue;
    const next: string[] = [];
    for (const id of ids) {
      if (id !== 'marketing') {
        if (!next.includes(id)) next.push(id);
        continue;
      }
      for (const pageId of pages) {
        if (alreadyPlaced.has(pageId) || next.includes(pageId)) continue;
        next.push(pageId);
        alreadyPlaced.add(pageId);
      }
    }
    childrenByFolderId[folderId] = next;
  }

  if (hidePages) {
    for (const pageId of pages) hidden.add(pageId);
    hidden.delete('marketing');
  }

  const menuInUse = pages.some((id) => alreadyPlaced.has(id));
  if (!menuInUse) return [...hidden];

  const folderPages = [...(childrenByFolderId['folder:marketing'] ?? [])];
  let appended = false;
  for (const pageId of pages) {
    if (seeded.has(pageId)) continue;
    seeded.add(pageId);
    if (alreadyPlaced.has(pageId) || hidden.has(pageId)) continue;
    folderPages.push(pageId);
    alreadyPlaced.add(pageId);
    appended = true;
  }
  if (appended) childrenByFolderId['folder:marketing'] = folderPages;

  return [...hidden];
}

function placeCustomIncompleteReasons(
  childrenByFolderId: Record<string, string[]>,
  hidden: Set<string>,
  seeded: Set<string>,
) {
  const folderId = Object.entries(childrenByFolderId).find(([, ids]) =>
    ids.includes('incomplete-dashboard'),
  )?.[0];
  if (!folderId) return;
  const ids = childrenByFolderId[folderId] ?? [];
  const next = [...ids];
  for (const row of getCustomIncompleteReasons()) {
    const id = `incomplete-reason-${row.reason}`;
    const key = `sidebar-item:${id}`;
    if (next.includes(id) || hidden.has(id) || seeded.has(key)) continue;
    seeded.add(key);
    let anchor = -1;
    for (let index = next.length - 1; index >= 0; index -= 1) {
      if (next[index]?.startsWith('incomplete-reason-')) {
        anchor = index;
        break;
      }
    }
    next.splice(anchor >= 0 ? anchor + 1 : next.length, 0, id);
  }
  childrenByFolderId[folderId] = next;
}

const INCOMPLETE_PAGE_IDS = [
  'incomplete-dashboard',
  ...incompleteReasonSchema.options.map((reason) => `incomplete-reason-${reason}`),
];

/**
 * Puts the Incomplete dashboard and one page per reason next to All Incomplete.
 * A folder the org already made keeps them. The old Pending slot becomes its own folder.
 */
function placeIncompleteSidebarPages(
  childrenByFolderId: Record<string, string[]>,
  folders: SidebarNavLayout['folders'],
  seeded: Set<string>,
): SidebarNavLayout['folders'] {
  if (seeded.has('incomplete-sidebar-pages')) return folders;
  seeded.add('incomplete-sidebar-pages');

  const found = Object.entries(childrenByFolderId).find(([, ids]) =>
    ids.some((id) => INCOMPLETE_NAV_ALIASES.has(id)),
  );
  let nextFolders = folders;
  let folderId = found?.[0];

  if (!folderId || folderId === 'folder:pending-orders') {
    if (!nextFolders.some((folder) => folder.id === 'folder:incomplete')) {
      const pendingIdx = nextFolders.findIndex(
        (folder) => folder.id === 'folder:pending-orders',
      );
      const insertAt = pendingIdx >= 0 ? pendingIdx + 1 : nextFolders.length;
      const folder = {
        id: 'folder:incomplete',
        sectionId:
          nextFolders[pendingIdx]?.sectionId ?? 'section:operations',
        label: 'Incomplete Orders',
        iconFromId: 'orders',
      };
      nextFolders = [
        ...nextFolders.slice(0, insertAt),
        folder,
        ...nextFolders.slice(insertAt),
      ];
    }
    if (folderId === 'folder:pending-orders') {
      childrenByFolderId['folder:pending-orders'] = (
        childrenByFolderId['folder:pending-orders'] ?? []
      ).filter(
        (id) =>
          !INCOMPLETE_NAV_ALIASES.has(id) && !INCOMPLETE_PAGE_IDS.includes(id),
      );
    }
    folderId = 'folder:incomplete';
  }

  const list = [...(childrenByFolderId[folderId] ?? [])];
  if (!list.some((id) => INCOMPLETE_NAV_ALIASES.has(id))) {
    list.unshift(INCOMPLETE_NAV_ID);
  }
  const anchor = list.findIndex((id) => INCOMPLETE_NAV_ALIASES.has(id));
  if (!list.includes('incomplete-dashboard')) {
    list.splice(anchor, 0, 'incomplete-dashboard');
  }
  let at = list.findIndex((id) => INCOMPLETE_NAV_ALIASES.has(id));
  for (const id of INCOMPLETE_PAGE_IDS) {
    if (id === 'incomplete-dashboard' || list.includes(id)) continue;
    at += 1;
    list.splice(at, 0, id);
  }
  childrenByFolderId[folderId] = list;
  return nextFolders;
}

/**
 * A folder that only stores "Settings" still shows every settings page in the
 * sidebar. Copy those pages into the folder so Brand layout can reorder and hide
 * each one. A page the org already removed is not put back.
 */
function materializeSidebarItems(
  childrenByFolderId: Record<string, string[]>,
  seeded: Set<string>,
  index: Map<string, IndexedNode>,
): void {
  const placed = new Set<string>();
  for (const ids of Object.values(childrenByFolderId)) {
    for (const id of ids) placed.add(id);
  }

  for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
    const next: string[] = [];
    const seen = new Set<string>();

    const add = (id: string) => {
      if (seen.has(id)) return;
      const node = index.get(id);
      if (node && !node.url && node.children?.length) {
        for (const child of node.children) {
          if (placed.has(child.id) && !ids.includes(child.id)) continue;
          add(child.id);
        }
        return;
      }
      if (placed.has(id) && !ids.includes(id)) return;
      seen.add(id);
      next.push(id);
      placed.add(id);
      for (const child of node?.children ?? []) {
        const key = `sidebar-item:${child.id}`;
        if (placed.has(child.id) || seeded.has(key)) continue;
        seeded.add(key);
        add(child.id);
      }
    };

    for (const id of ids) add(id);
    childrenByFolderId[folderId] = next;
  }
}

const RETIRED_REPORT_NAV_IDS = new Set([
  'reports-summary',
  'reports-sales',
  'reports-product',
  'reports-agents',
  'reports-meta',
  'team-targets',
  'campaign-roi',
  'lead-sources',
]);

const RETIRED_REPORT_FOLDER_IDS = new Set([
  'reports-summary',
  'reports-sales',
  'reports-product',
  'reports-agents',
  'reports-meta',
  'team-targets',
]);

const CURRENT_REPORT_NAV_IDS = [
  'reports-cancelled',
  'reports-on-hold',
  'reports-unreachable',
] as const;

/**
 * Saved Brand layouts still list the old report pages. Those ids are gone, so
 * the Reports folder went empty and dropped out of the sidebar. Swap them for
 * the current report pages once.
 */
function replaceRetiredReportNav(
  childrenByFolderId: Record<string, string[]>,
  folders: SidebarNavLayout['folders'],
  defaults: SidebarNavLayout,
  hidden: Set<string>,
  seeded: Set<string>,
): SidebarNavLayout['folders'] {
  let foundRetired = false;
  let retiredFolderId: string | null = null;

  for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
    const kept: string[] = [];
    for (const id of ids) {
      if (!RETIRED_REPORT_NAV_IDS.has(id)) {
        kept.push(id);
        continue;
      }
      if (RETIRED_REPORT_FOLDER_IDS.has(id)) {
        foundRetired = true;
        if (folderId === 'folder:reports' || !retiredFolderId) {
          retiredFolderId = folderId;
        }
      }
    }
    childrenByFolderId[folderId] = kept;
  }

  for (const id of RETIRED_REPORT_NAV_IDS) hidden.delete(id);

  const placed = new Set(Object.values(childrenByFolderId).flat());
  const hasCurrentReport =
    placed.has('reports') ||
    CURRENT_REPORT_NAV_IDS.some((id) => placed.has(id));
  if (hasCurrentReport) return folders;

  let nextFolders = folders;
  const hasReportsFolder = nextFolders.some(
    (folder) => folder.id === 'folder:reports',
  );
  if (!foundRetired && !hasReportsFolder) return folders;
  if (!hasReportsFolder) {
    const defaultReports = defaults.folders.find(
      (folder) => folder.id === 'folder:reports',
    );
    if (defaultReports) nextFolders = [...nextFolders, defaultReports];
  }

  const targetFolder =
    retiredFolderId &&
    nextFolders.some((folder) => folder.id === retiredFolderId)
      ? retiredFolderId
      : 'folder:reports';
  const list = [...(childrenByFolderId[targetFolder] ?? [])];
  for (const id of CURRENT_REPORT_NAV_IDS) {
    seeded.add(id);
    if (placed.has(id) || hidden.has(id)) continue;
    list.push(id);
    placed.add(id);
  }
  childrenByFolderId[targetFolder] = list;
  return nextFolders;
}

/** Saved layouts already list the report pages, so a new report is added once. */
function placeCourierReportNav(
  childrenByFolderId: Record<string, string[]>,
  hidden: Set<string>,
  seeded: Set<string>,
) {
  const id = 'reports-courier';
  const key = `sidebar-item:${id}`;
  if (seeded.has(key)) return;
  const placed = Object.entries(childrenByFolderId).find(([, ids]) =>
    ids.includes(id),
  );
  if (placed) {
    seeded.add(key);
    return;
  }
  const folderId =
    Object.entries(childrenByFolderId).find(([, ids]) =>
      ids.some((item) => CURRENT_REPORT_NAV_IDS.includes(item as (typeof CURRENT_REPORT_NAV_IDS)[number])),
    )?.[0] ??
    (childrenByFolderId['folder:reports'] ? 'folder:reports' : null);
  if (!folderId) return;
  seeded.add(key);
  if (hidden.has(id)) return;
  const list = [...(childrenByFolderId[folderId] ?? [])];
  const anchor = list.indexOf('reports-unreachable');
  list.splice(anchor >= 0 ? anchor + 1 : list.length, 0, id);
  childrenByFolderId[folderId] = list;
}

/** Saved layouts already list the report pages, so Attendance Report is added once. */
function placeAttendanceReportNav(
  childrenByFolderId: Record<string, string[]>,
  hidden: Set<string>,
  seeded: Set<string>,
) {
  const id = 'reports-attendance';
  const key = `sidebar-item:${id}`;
  if (seeded.has(key)) return;
  const placed = Object.entries(childrenByFolderId).find(([, ids]) =>
    ids.includes(id),
  );
  if (placed) {
    seeded.add(key);
    return;
  }
  const folderId =
    Object.entries(childrenByFolderId).find(([, ids]) =>
      ids.some(
        (item) =>
          item === 'reports-courier' ||
          CURRENT_REPORT_NAV_IDS.includes(
            item as (typeof CURRENT_REPORT_NAV_IDS)[number],
          ),
      ),
    )?.[0] ??
    (childrenByFolderId['folder:reports'] ? 'folder:reports' : null);
  if (!folderId) return;
  seeded.add(key);
  if (hidden.has(id)) return;
  const list = [...(childrenByFolderId[folderId] ?? [])];
  const courier = list.indexOf('reports-courier');
  const unreachable = list.indexOf('reports-unreachable');
  const anchor = courier >= 0 ? courier : unreachable;
  list.splice(anchor >= 0 ? anchor + 1 : list.length, 0, id);
  childrenByFolderId[folderId] = list;
}

/** Merge saved layout onto defaults. Unplaced items stay available for Brand drag. */
export function normalizeSidebarNavLayout(
  saved: SidebarNavLayout | null | undefined,
  defaults: SidebarNavLayout,
): SidebarNavLayout {
  if (!saved || saved.version !== 1 || !saved.sections?.length) {
    return defaults;
  }

  const childrenByFolderId: Record<string, string[]> = {};
  for (const [folderId, ids] of Object.entries(
    saved.childrenByFolderId ?? {},
  )) {
    const list = ids ?? [];
    // Strip legacy flat purchase leaves when All Customers parent is present.
    if (list.includes('customers')) {
      childrenByFolderId[folderId] = list.filter(
        (id) => id === 'customers' || !id.startsWith('customers-'),
      );
    } else {
      childrenByFolderId[folderId] = list;
    }
  }

  const seeded = new Set(saved.seededIds ?? []);

  // Migrate All Orders out of Confirmed (or elsewhere) into its own parent folder.
  // Once seeded, a drag into another folder (or into Available) stays there.
  let folders = [...(saved.folders ?? [])];
  const hasAllOrdersFolder = folders.some((f) => f.id === 'folder:all-orders');
  if (!hasAllOrdersFolder) {
    const defaultAll = defaults.folders.find(
      (f) => f.id === 'folder:all-orders',
    );
    const dashIdx = folders.findIndex((f) => f.id === 'folder:dashboard');
    const insertAt = dashIdx >= 0 ? dashIdx + 1 : 0;
    folders = [
      ...folders.slice(0, insertAt),
      defaultAll ?? {
        id: 'folder:all-orders',
        sectionId: 'section:main',
        label: 'All Orders',
        iconFromId: 'orders',
      },
      ...folders.slice(insertAt),
    ];
  }

  if (!seeded.has('folder:all-orders')) {
    seeded.add('folder:all-orders');
    let migratedAllId: string | null = null;
    for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
      if (folderId === 'folder:all-orders') continue;
      const hit = ids.find((id) => ALL_ORDERS_LEAF_IDS.has(id));
      if (!hit) continue;
      migratedAllId = hit;
      childrenByFolderId[folderId] = ids.filter(
        (id) => !ALL_ORDERS_LEAF_IDS.has(id),
      );
    }
    const existingAll = (childrenByFolderId['folder:all-orders'] ?? []).filter(
      (id) => ALL_ORDERS_LEAF_IDS.has(id),
    );
    if (
      migratedAllId ||
      existingAll.length ||
      defaults.childrenByFolderId['folder:all-orders']?.length
    ) {
      childrenByFolderId['folder:all-orders'] = existingAll.length
        ? existingAll
        : migratedAllId
          ? [migratedAllId]
          : [...(defaults.childrenByFolderId['folder:all-orders'] ?? ['all'])];
    }
  }

  // Ensure confirmation inbox (Call confirm / Pending) sits under Pending Orders
  // when an older Brand layout omitted it. A later drag is kept.
  const pendingPlaced = Object.values(childrenByFolderId).some((ids) =>
    ids.some((id) => PENDING_INBOX_IDS.has(id)),
  );
  const pendingAlreadySeeded = seeded.has('orders-pendings');
  if (!pendingAlreadySeeded) seeded.add('orders-pendings');
  const pendingFolderIds = [
    ...(childrenByFolderId['folder:pending-orders'] ?? []),
  ];
  if (!pendingAlreadySeeded && !pendingPlaced) {
    const defaultPending = (
      defaults.childrenByFolderId['folder:pending-orders'] ?? []
    ).find(
      (id) =>
        id === 'pendings' ||
        id === 'pending' ||
        id === 'orders-pendings' ||
        id === 'orders-status-pending',
    );
    const insertId = defaultPending ?? 'orders-pendings';
    const createIdx = pendingFolderIds.findIndex(
      (id) =>
        id === 'create_new' ||
        id === 'orders-create_new' ||
        id === 'create' ||
        id === 'orders-create',
    );
    if (createIdx >= 0) {
      pendingFolderIds.splice(createIdx + 1, 0, insertId);
    } else {
      pendingFolderIds.unshift(insertId);
    }
    childrenByFolderId['folder:pending-orders'] = pendingFolderIds;
  }

  ensureIncompleteUnderPending(
    childrenByFolderId,
    new Set(saved.hiddenIds ?? []),
    seeded,
  );

  // Migrate HR pages into HRM & Payroll (even if an older Brand layout put them
  // under People Management / Work / elsewhere, or left folder:hrm empty).
  let foldersWithHrm = folders;
  if (!foldersWithHrm.some((f) => f.id === 'folder:hrm')) {
    const defaultHrm = defaults.folders.find((f) => f.id === 'folder:hrm');
    const financeIdx = foldersWithHrm.findIndex(
      (f) => f.id === 'folder:finance',
    );
    const insertAt = financeIdx >= 0 ? financeIdx + 1 : foldersWithHrm.length;
    foldersWithHrm = [
      ...foldersWithHrm.slice(0, insertAt),
      defaultHrm ?? {
        id: 'folder:hrm',
        sectionId: 'section:business',
        label: 'HRM & Payroll',
        iconFromId: 'hrm',
      },
      ...foldersWithHrm.slice(insertAt),
    ];
  }

  if (!seeded.has('hrm')) {
    seeded.add('hrm');
    const collectedHrm: string[] = [];
    for (const [folderId, ids] of Object.entries(childrenByFolderId)) {
      const kept: string[] = [];
      for (const id of ids) {
        if (HRM_NAV_ID_SET.has(id)) {
          if (!collectedHrm.includes(id)) collectedHrm.push(id);
        } else {
          kept.push(id);
        }
      }
      childrenByFolderId[folderId] = kept;
    }
    const defaultHrmOrder = defaults.childrenByFolderId['folder:hrm'] ?? ['hrm'];
    // Prefer a single `hrm` module placement when available.
    const preferModule =
      collectedHrm.includes('hrm') || defaultHrmOrder.includes('hrm');
    const orderedHrm = preferModule
      ? ['hrm']
      : [
          ...defaultHrmOrder.filter((id) => collectedHrm.includes(id)),
          ...collectedHrm.filter((id) => !defaultHrmOrder.includes(id)),
          ...defaultHrmOrder.filter((id) => !collectedHrm.includes(id)),
        ].filter((id) => id !== 'hrm');
    childrenByFolderId['folder:hrm'] = [...new Set(orderedHrm)];
  }

  const hiddenIds = expandMarketingPages(
    childrenByFolderId,
    [...new Set(saved.hiddenIds ?? [])],
    defaults.childrenByFolderId['folder:marketing'] ?? [],
    seeded,
  );
  applySeededPlacements(
    childrenByFolderId,
    new Set(hiddenIds),
    seeded,
    defaults,
    new Set(foldersWithHrm.map((folder) => folder.id)),
  );

  const foldersWithIncomplete = placeIncompleteSidebarPages(
    childrenByFolderId,
    foldersWithHrm,
    seeded,
  );
  const foldersWithReports = replaceRetiredReportNav(
    childrenByFolderId,
    foldersWithIncomplete,
    defaults,
    new Set(hiddenIds),
    seeded,
  );
  placeCourierReportNav(
    childrenByFolderId,
    new Set(hiddenIds),
    seeded,
  );
  placeAttendanceReportNav(
    childrenByFolderId,
    new Set(hiddenIds),
    seeded,
  );
  const visibleHiddenIds = hiddenIds.filter(
    (id) => !RETIRED_REPORT_NAV_IDS.has(id),
  );
  materializeSidebarItems(
    childrenByFolderId,
    seeded,
    indexRegistryNodes(getUniversalNavRegistry()),
  );
  placeCustomIncompleteReasons(
    childrenByFolderId,
    new Set(visibleHiddenIds),
    seeded,
  );

  return {
    version: 1,
    sections: saved.sections,
    folders: foldersWithReports,
    childrenByFolderId,
    hiddenIds: visibleHiddenIds,
    seededIds: [...seeded],
  };
}

/** Virtual folder id used by Brand editor Available pool (not persisted). */
export const AVAILABLE_POOL_ID = '__available__';

/**
 * Placeable registry ids not currently assigned to any sidebar folder.
 * Children expanded via a placed parent module are treated as placed.
 */
export function listUnplacedRegistryIds(
  groups: UniversalNavGroup[],
  layout: SidebarNavLayout,
): string[] {
  const index = indexRegistryNodes(groups);
  const placed = new Set<string>();
  for (const ids of Object.values(layout.childrenByFolderId ?? {})) {
    for (const id of ids) placed.add(id);
  }

  const out: string[] = [];
  for (const [id, node] of index) {
    if (placed.has(id)) continue;
    if (id === 'marketing') continue;
    if (!node.url && !node.children?.length) continue;
    // Skip empty section-only noise
    out.push(id);
  }

  return out.sort((a, b) => {
    const aOrders = a.startsWith('orders-') ? 0 : 1;
    const bOrders = b.startsWith('orders-') ? 0 : 1;
    if (aOrders !== bOrders) return aOrders - bOrders;
    const ta = index.get(a)?.title ?? a;
    const tb = index.get(b)?.title ?? b;
    return ta.localeCompare(tb);
  });
}
