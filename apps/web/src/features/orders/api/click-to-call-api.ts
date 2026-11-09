import type {
  ClickToCallDialPayload,
  ClickToCallDialResult,
  ClickToCallHangupResult,
  ClickToCallSettings,
  UpdateMyDialerAgentEmailPayload,
  UpsertClickToCallPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/click-to-call';

export const clickToCallApi = {
  getSettings: () => apiRequest<ClickToCallSettings>(`${base}/settings`),
  upsertSettings: (payload: UpsertClickToCallPayload) =>
    apiRequest<ClickToCallSettings>(`${base}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  disconnect: () =>
    apiRequest<ClickToCallSettings>(`${base}/settings`, { method: 'DELETE' }),
  updateMyAgentEmail: (payload: UpdateMyDialerAgentEmailPayload) =>
    apiRequest<ClickToCallSettings>(`${base}/my-agent-email`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  dial: (payload: ClickToCallDialPayload) =>
    apiRequest<ClickToCallDialResult>(`${base}/dial`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  hangup: () =>
    apiRequest<ClickToCallHangupResult>(`${base}/hangup`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
};
