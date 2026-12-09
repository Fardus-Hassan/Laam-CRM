import type { IncompleteSettings, IncompleteWebsiteStatus } from '@laam/types';
import { incompleteSettingsSchema } from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';

export const INCOMPLETE_SETTINGS_CHANGED = 'laam:incomplete-settings-changed';

export type IncompleteWebsiteLabel = {
  reason: string;
  label: string;
};

let websiteLabels: IncompleteWebsiteLabel[] = [];

export function pluginReasonSlug(wooSlug: string): string {
  const clean = wooSlug
    .trim()
    .toLowerCase()
    .replace(/^wc-/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `plugin_${clean || 'status'}`.slice(0, 40);
}

export function getCustomIncompleteReasons(): IncompleteWebsiteLabel[] {
  return websiteLabels;
}

function remember(settings: IncompleteSettings) {
  websiteLabels = settings.websiteStatuses.map((row) => ({
    reason: pluginReasonSlug(row.wooSlug),
    label: row.label,
  }));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(INCOMPLETE_SETTINGS_CHANGED));
  }
}

export async function refreshIncompleteSettings(): Promise<IncompleteSettings | null> {
  try {
    const payload = await apiRequest<unknown>(`${crmEndpoints.orders}/incomplete/settings`);
    const parsed = incompleteSettingsSchema.safeParse(payload);
    if (!parsed.success) return null;
    remember(parsed.data);
    return parsed.data;
  } catch {
    return null;
  }
}

export async function saveIncompleteSettings(
  settings: IncompleteSettings,
): Promise<IncompleteSettings> {
  const payload = await apiRequest<unknown>(`${crmEndpoints.orders}/incomplete/settings`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  const parsed = incompleteSettingsSchema.safeParse(payload);
  if (!parsed.success) throw new Error('Could not save Incomplete settings');
  remember(parsed.data);
  return parsed.data;
}

export type { IncompleteWebsiteStatus };
