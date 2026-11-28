import type { StaffPresence } from '@laam/types';

import { env } from '@/config/env';
import { apiRequest } from '@/lib/api/client';
import { getStoredAccessToken } from '@/lib/auth-token';
import { getTenantSlugFromHost } from '@/lib/tenant';

function authHeaders() {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getStoredAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const tenantSlug = getTenantSlugFromHost();
  if (tenantSlug) headers.set('X-Tenant-Slug', tenantSlug);
  return headers;
}

export const presenceApi = {
  list(): Promise<StaffPresence[]> {
    return apiRequest<StaffPresence[]>('/crm/presence');
  },
  heartbeat(tabId: string, state: 'active' | 'away'): Promise<void> {
    return apiRequest<void>('/crm/presence/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ tabId, state }),
    });
  },
  leave(tabId: string) {
    const url = `${env.apiUrl}/crm/presence/leave`;
    void fetch(url, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ tabId }),
      keepalive: true,
      credentials: 'include',
    }).catch(() => undefined);
  },
};
