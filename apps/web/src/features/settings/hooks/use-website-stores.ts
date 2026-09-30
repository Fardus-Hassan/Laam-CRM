'use client';

import * as React from 'react';

import type { WebsiteStore } from '@laam/types';

import { websiteSettingsApi } from '@/features/settings/api/website-settings-api';

const TTL_MS = 60_000;
let cache: { at: number; promise: Promise<WebsiteStore[]> } | null = null;

function loadStores(): Promise<WebsiteStore[]> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const promise = websiteSettingsApi.list().catch(() => {
      cache = null;
      return [] as WebsiteStore[];
    });
    cache = { at: Date.now(), promise };
  }
  return cache.promise;
}

/** Connected website stores (shared, briefly cached — filters + chips reuse one request). */
export function useWebsiteStores() {
  const [stores, setStores] = React.useState<WebsiteStore[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    void loadStores().then((list) => {
      if (!cancelled) setStores(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return stores;
}

export function websiteStoreOptions(stores: WebsiteStore[]) {
  return stores.map((store) => ({
    value: store.id,
    label: store.name,
    description: `${store.platform === 'woocommerce' ? 'WordPress / Woo' : 'Custom site'}${
      store.enabled ? '' : ' · disabled'
    }`,
  }));
}
