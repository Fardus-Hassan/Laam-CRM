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

export function brandTitleStorageKey(hostname = window.location.hostname) {
  return `${TITLE_STORAGE_PREFIX}${hostname}`;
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

function resolveFaviconHref(brand: {
  logos: { favicon?: string; light?: string };
}): string {
  // Brand settings favicon wins. Never fall back to the wide wordmark for the tab.
  return brand.logos.favicon?.trim() || DEFAULT_BRAND.logos.favicon;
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

  const href = resolveFaviconHref(brand);
  upsertBrandIconLink('icon', href);
  upsertBrandIconLink('shortcut icon', href);
  upsertBrandIconLink('apple-touch-icon', href);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathname/query + brand
  }, [pathname, searchKey, name, favicon]);

  return null;
}
