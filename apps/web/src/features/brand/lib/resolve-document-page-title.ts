import { getUniversalNavRegistry } from '@/features/navigation/config/universal-nav-registry';
import { getOrderQueuePageCopy } from '@/features/orders/config/order-queue-registry';

type NavLeaf = { title: string; url: string };

function collectNavLeaves(
  nodes: Array<{ title: string; url?: string; children?: unknown[] }>,
): NavLeaf[] {
  const out: NavLeaf[] = [];
  for (const node of nodes) {
    if (node.url?.trim()) {
      out.push({ title: node.title, url: node.url.trim() });
    }
    if (Array.isArray(node.children) && node.children.length) {
      out.push(
        ...collectNavLeaves(
          node.children as Array<{
            title: string;
            url?: string;
            children?: unknown[];
          }>,
        ),
      );
    }
  }
  return out;
}

function shortenPageLabel(title: string): string {
  const t = title.trim();
  if (!t) return '';
  if (/^all incomplete orders$/i.test(t)) return 'Incomplete';
  if (/^incomplete orders(\s+orders)?$/i.test(t)) return 'Incomplete Orders';
  if (/^incomplete dashboard$/i.test(t)) return 'Incomplete';
  if (/^all orders$/i.test(t)) return 'Orders';
  return t.replace(/^All\s+/i, '');
}

function scoreUrlMatch(
  candidate: string,
  pathname: string,
  searchParams: URLSearchParams,
): number {
  let url: URL;
  try {
    url = new URL(candidate, 'http://local.invalid');
  } catch {
    return -1;
  }
  if (url.pathname !== pathname) return -1;
  let score = 100;
  const keys = [...url.searchParams.keys()];
  for (const key of keys) {
    const want = url.searchParams.get(key);
    const got = searchParams.get(key);
    if (want == null) continue;
    if (got === want) score += 20;
    else return -1;
  }
  score += keys.length * 5;
  return score;
}

/**
 * Short label for the browser tab from the current dashboard route.
 */
export function resolveDocumentPageTitle(
  pathname: string,
  searchParams?: URLSearchParams | null,
): string {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  const params =
    searchParams ??
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams());

  if (path === '/dashboard' || path === '/dashboard/') {
    return 'Dashboard';
  }

  if (path === '/dashboard/orders') {
    const status = params.get('status')?.trim();
    if (status) {
      const queue = getOrderQueuePageCopy(status);
      const label = shortenPageLabel(queue.title || status);
      if (label) return label;
    }
    return 'Orders';
  }

  try {
    const leaves = getUniversalNavRegistry().flatMap((group) =>
      collectNavLeaves(group.items),
    );
    let best: { title: string; score: number } | null = null;
    for (const leaf of leaves) {
      const score = scoreUrlMatch(leaf.url, path, params);
      if (score < 0) continue;
      if (!best || score > best.score) {
        best = { title: leaf.title, score };
      }
    }
    if (best) return shortenPageLabel(best.title);
  } catch {
    // Nav registry can throw if stores are not ready — fall through.
  }

  const segment = path.split('/').filter(Boolean).pop() ?? '';
  if (!segment) return 'Dashboard';
  return shortenPageLabel(
    segment
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()),
  );
}

/** Tab title: `Incomplete · LA'AM LTD` — page first, brand second. */
export function formatDocumentTabTitle(pageTitle: string, brandName: string): string {
  const page = pageTitle.trim();
  const brand = brandName.trim();
  if (page && brand) return `${page} · ${brand}`;
  return page || brand || 'Laam';
}
