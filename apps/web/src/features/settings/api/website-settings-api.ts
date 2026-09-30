import type {
  CreateWebsiteStorePayload,
  UpdateWebsiteIngestConfigPayload,
  UpdateWebsiteStorePayload,
  WebsiteIngestConfig,
  WebsiteIngestLogListResponse,
  WebsiteIngestSummary,
  WebsiteOrderIngestPayload,
  WebsiteOrderIngestResult,
  WebsiteStore,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

export const websiteSettingsApi = {
  list(): Promise<WebsiteStore[]> {
    return apiRequest<WebsiteStore[]>('/crm/settings/websites');
  },

  get(id: string): Promise<WebsiteStore> {
    return apiRequest<WebsiteStore>(`/crm/settings/websites/${encodeURIComponent(id)}`);
  },

  create(payload: CreateWebsiteStorePayload): Promise<WebsiteStore> {
    return apiRequest<WebsiteStore>('/crm/settings/websites', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  update(id: string, payload: UpdateWebsiteStorePayload): Promise<WebsiteStore> {
    return apiRequest<WebsiteStore>(`/crm/settings/websites/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getIngestConfig(): Promise<WebsiteIngestConfig> {
    return apiRequest<WebsiteIngestConfig>('/crm/settings/websites/ingest-config');
  },

  updateIngestConfig(payload: UpdateWebsiteIngestConfigPayload): Promise<WebsiteIngestConfig> {
    return apiRequest<WebsiteIngestConfig>('/crm/settings/websites/ingest-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  rotateToken(id: string): Promise<WebsiteStore> {
    return apiRequest<WebsiteStore>(
      `/crm/settings/websites/${encodeURIComponent(id)}/rotate-token`,
      { method: 'POST' },
    );
  },

  rotateWebhookSecret(id: string): Promise<WebsiteStore> {
    return apiRequest<WebsiteStore>(
      `/crm/settings/websites/${encodeURIComponent(id)}/rotate-webhook-secret`,
      { method: 'POST' },
    );
  },

  ingestSummary(
    id: string,
    query: { from: string; to: string; tz: string },
  ): Promise<WebsiteIngestSummary> {
    const params = new URLSearchParams(query);
    return apiRequest<WebsiteIngestSummary>(
      `/crm/settings/websites/${encodeURIComponent(id)}/ingest-summary?${params}`,
    );
  },

  ingestLogs(
    id: string,
    query: {
      from?: string;
      to?: string;
      result?: string;
      channel?: string;
      search?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<WebsiteIngestLogListResponse> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    return apiRequest<WebsiteIngestLogListResponse>(
      `/crm/settings/websites/${encodeURIComponent(id)}/ingest-logs?${params}`,
    );
  },

  disconnect(id: string): Promise<{ ok: true }> {
    return apiRequest<{ ok: true }>(`/crm/settings/websites/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};

/** Docs helper — relative paths; base URL is the API host. */
export function websiteIngestPaths() {
  return {
    canonical: '/crm/integrations/website-orders',
    woocommerce: '/crm/integrations/website-orders/woocommerce',
  };
}

export type { WebsiteOrderIngestPayload, WebsiteOrderIngestResult, WebsiteIngestConfig };
