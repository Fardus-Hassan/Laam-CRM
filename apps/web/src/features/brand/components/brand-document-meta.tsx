'use client';

import * as React from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

import { DEFAULT_BRAND } from '@/config/brand';
import {
  formatDocumentTabTitle,
  resolveDocumentPageTitle,
} from '@/features/brand/lib/resolve-document-page-title';
import { useBrand } from '@/features/brand/providers/brand-provider';

const BRAND_ICON_ATTR = 'data-laam-brand-icon';
const TITLE_STORAGE_PREFIX = 'laam_doc_title:';
const FAVICON_STORAGE_PREFIX = 'laam_doc_favicon:';

export function brandTitleStorageKey(hostname = window.location.hostname) {
  return `${TITLE_STORAGE_PREFIX}${hostname}`;
}

export function brandFaviconStorageKey(hostname = window.location.hostname) {
  return `${FAVICON_STORAGE_PREFIX}${hostname}`;
}

/** Cache title so the next full reload can paint the right tab name before React boots. */
export function cacheBrandDocumentTitle(name: string) {
  if (typeof window === 'undefined' || !name.trim()) {
    return;
  }
  try {
    sessionStorage.setItem(brandTitleStorageKey(), name.trim());
  } catch {
    // Private mode / blocked storage — ignore.
  }
}

/** Cache favicon URL so reload does not flash the static leaf for a few ms. */
export function cacheBrandDocumentFavicon(href: string) {
  if (typeof window === 'undefined' || !href.trim()) {
    return;
  }
  try {
    sessionStorage.setItem(brandFaviconStorageKey(), href.trim());
  } catch {
    // Private mode / blocked storage — ignore.
  }
}

function resolveFaviconHref(brand: {
  logos: { favicon?: string; light?: string };
}): string {
  // Brand settings upload wins. Never fall back to the wide wordmark for the tab.
  return brand.logos.favicon?.trim() || DEFAULT_BRAND.logos.favicon;
}

function resolveIconHrefForDocument(href: string): string {
  const raw = href.trim();
  if (!raw) return raw;
  if (
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('data:') ||
    raw.startsWith('blob:')
  ) {
    return raw;
  }
  try {
    return new URL(raw, window.location.origin).href;
  } catch {
    return raw;
  }
}

function isIconRel(rel: string): boolean {
  const parts = rel.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    parts.includes('icon') ||
    parts.includes('shortcut') ||
    parts.includes('apple-touch-icon')
  );
}

/** Point every favicon / apple-touch link at the brand mark (Next app/icon.png must not win). */
function applyBrandFavicon(href: string) {
  const finalHref = resolveIconHrefForDocument(href);
  if (!finalHref) return;

  const existing = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel]'),
  ].filter((link) => isIconRel(link.getAttribute('rel') || ''));

  if (existing.length === 0) {
    for (const rel of ['icon', 'shortcut icon', 'apple-touch-icon'] as const) {
      upsertBrandIconLink(rel, finalHref);
    }
    return;
  }

  for (const link of existing) {
    if (link.getAttribute('href') !== finalHref) {
      link.setAttribute('href', finalHref);
    }
    link.removeAttribute('sizes');
    link.removeAttribute('media');
    link.setAttribute(BRAND_ICON_ATTR, '1');
  }

  // Ensure shortcut + apple exist even if Next only injected rel="icon".
  for (const rel of ['icon', 'shortcut icon', 'apple-touch-icon'] as const) {
    const has = existing.some(
      (link) => (link.getAttribute('rel') || '').toLowerCase() === rel,
    );
    if (!has) upsertBrandIconLink(rel, finalHref);
  }
}

/** Upsert a single branded icon link without deleting Next’s other head nodes mid-nav. */
function upsertBrandIconLink(rel: string, href: string) {
  let link = document.querySelector<HTMLLinkElement>(
    `link[${BRAND_ICON_ATTR}='1'][rel='${rel}']`,
  );
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    link.setAttribute(BRAND_ICON_ATTR, '1');
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
  }
  link.removeAttribute('sizes');
}

function applyBrandDocumentMeta(
  brand: {
    name: string;
    logos: { favicon?: string; light?: string };
  },
  pathname: string,
  searchParams: URLSearchParams,
) {
  const brandName = brand.name?.trim() || DEFAULT_BRAND.name;
  const pageTitle = resolveDocumentPageTitle(pathname, searchParams);
  const tabTitle = formatDocumentTabTitle(pageTitle, brandName);
  if (document.title !== tabTitle) {
    document.title = tabTitle;
  }
  cacheBrandDocumentTitle(tabTitle);

  const faviconHref = resolveIconHrefForDocument(resolveFaviconHref(brand));
  cacheBrandDocumentFavicon(faviconHref);
  applyBrandFavicon(faviconHref);
}

/**
 * Tab title = short page name · brand. Favicon = Brand settings upload (or default mark).
 * Intentionally does NOT MutationObserver-fight Next soft-nav head updates.
 */
export function BrandDocumentMeta() {
  const brand = useBrand();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const name = brand.name;
  const favicon = brand.logos.favicon;
  const searchKey = searchParams.toString();

  React.useLayoutEffect(() => {
    applyBrandDocumentMeta(
      brand,
      pathname,
      new URLSearchParams(searchKey),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable brand fields + route
  }, [name, favicon, pathname, searchKey]);

  React.useEffect(() => {
    applyBrandDocumentMeta(
      brand,
      pathname,
      new URLSearchParams(searchKey),
    );
    // Soft-nav can re-inject Next icon links after layout — re-apply once more.
    const t = window.setTimeout(() => {
      applyBrandDocumentMeta(
        brand,
        pathname,
        new URLSearchParams(searchKey),
      );
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathname/query + brand
  }, [pathname, searchKey, name, favicon]);

  return null;
}
