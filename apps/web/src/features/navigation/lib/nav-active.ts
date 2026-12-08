import type { ResolvedNavItem } from '@/features/navigation/types/universal-nav';

export type NavUrlItem = {
  url?: string;
  children?: NavUrlItem[];
};

function collectChildUrls(item: NavUrlItem): string[] {
  const urls: string[] = [];

  if (item.url) {
    urls.push(item.url);
  }

  for (const child of item.children ?? []) {
    urls.push(...collectChildUrls(child));
  }

  return urls;
}

export function isNavItemBranchActive(
  currentPathname: string,
  currentSearch: URLSearchParams,
  item: NavUrlItem,
): boolean {
  return collectChildUrls(item).some((url) =>
    isNavUrlActive(currentPathname, currentSearch, url),
  );
}

/**
 * Which folder should stay open for the current page.
 * Links that only differ by ?status= / ?courier= share a path, so a prefix
 * match would open every orders folder at once. Those open only when the
 * path is exactly that folder's queue (…/queues/pending), not a parent path.
 */
export function isNavItemBranchOpenByPath(
  currentPathname: string,
  item: NavUrlItem,
): boolean {
  return collectChildUrls(item).some((url) => {
    const { pathname, params } = parseNavUrl(url);
    const distinguishedByQuery = [...params.keys()].some((key) =>
      QUERY_SCOPED_NAV_KEYS.has(key),
    );
    if (distinguishedByQuery) {
      return isOrderQueuePath(pathname) && currentPathname === pathname;
    }
    return currentPathname === pathname || currentPathname.startsWith(`${pathname}/`);
  });
}

export function isNavUrlActive(
  currentPathname: string,
  currentSearch: URLSearchParams,
  url: string,
): boolean {
  const { pathname, params } = parseNavUrl(url);
  const navParams = [...params.entries()];

  if (currentPathname !== pathname) {
    return false;
  }

  if (navParams.length === 0) {
    for (const key of NAV_DISCRIMINATOR_PARAMS) {
      if (!currentSearch.has(key)) continue;
      // Queue folder pages use ?status= as in-page tabs (e.g. Call confirm),
      // not as a different sidebar route — keep the folder item active.
      if (key === 'status' && isOrderQueuePath(pathname)) {
        continue;
      }
      return false;
    }
    return true;
  }

  for (const [key, value] of navParams) {
    if (currentSearch.get(key) !== value) {
      return false;
    }
  }

  // All Incomplete has no reason. A reason page must not light that row up too.
  if (
    params.get('status') === 'incomplete' &&
    !params.has('reason') &&
    currentSearch.has('reason')
  ) {
    return false;
  }

  return true;
}

function parseNavUrl(url: string) {
  const [pathname, search] = url.split('?');
  const params = new URLSearchParams(search ?? '');

  return { pathname, params };
}

function isOrderQueuePath(pathname: string) {
  return /\/dashboard\/orders\/queues\//.test(pathname);
}

/** Query keys that distinguish sibling nav items sharing the same pathname. */
const NAV_DISCRIMINATOR_PARAMS = ['status', 'tab', 'view'] as const;

/** Same path, different sidebar row: do not treat these links as a parent folder. */
const QUERY_SCOPED_NAV_KEYS = new Set<string>([
  ...NAV_DISCRIMINATOR_PARAMS,
  'courier',
  'courierStatusSlug',
]);

export type { ResolvedNavItem };
