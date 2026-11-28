import type {
  CreateGlobalAlertPayload,
  GlobalAlert,
  GlobalAlertAttachment,
  GlobalAlertAudienceOptions,
  GlobalAlertLive,
  GlobalAlertTemplate,
  SaveGlobalAlertTemplatePayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

export const alertsApi = {
  active(): Promise<GlobalAlert | null> {
    return apiRequest<GlobalAlert | null>('/crm/alerts/active');
  },
  audience(): Promise<GlobalAlertAudienceOptions> {
    return apiRequest<GlobalAlertAudienceOptions>('/crm/alerts/audience');
  },
  open(): Promise<GlobalAlertLive[]> {
    return apiRequest<GlobalAlertLive[]>('/crm/alerts/open');
  },
  templates(): Promise<GlobalAlertTemplate[]> {
    return apiRequest<GlobalAlertTemplate[]>('/crm/alerts/templates');
  },
  saveTemplate(payload: SaveGlobalAlertTemplatePayload): Promise<GlobalAlertTemplate> {
    return apiRequest<GlobalAlertTemplate>('/crm/alerts/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteTemplate(id: string): Promise<void> {
    return apiRequest<void>(`/crm/alerts/templates/${id}`, { method: 'DELETE' });
  },
  runTemplate(id: string, durationMinutes: number): Promise<GlobalAlert> {
    return apiRequest<GlobalAlert>(`/crm/alerts/templates/${id}/run`, {
      method: 'POST',
      body: JSON.stringify({ durationMinutes }),
    });
  },
  create(payload: CreateGlobalAlertPayload): Promise<GlobalAlert> {
    return apiRequest<GlobalAlert>('/crm/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  dismiss(id: string): Promise<void> {
    return apiRequest<void>(`/crm/alerts/${id}/dismiss`, { method: 'POST' });
  },
  end(id: string): Promise<void> {
    return apiRequest<void>(`/crm/alerts/${id}/end`, { method: 'POST' });
  },
  async upload(file: File): Promise<GlobalAlertAttachment> {
    const body = new FormData();
    body.append('file', file);
    const saved = await apiRequest<{ url: string; name: string }>('/crm/alerts/attachments', {
      method: 'POST',
      body,
      json: false,
    });
    return {
      url: saved.url,
      name: saved.name,
      kind: file.type.startsWith('image/') ? 'image' : 'file',
    };
  },
};
