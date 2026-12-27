import type { Prisma } from '@prisma/client';

import type { ActorLabel } from '../common/actor.util';
import type { PrismaService } from '../prisma/prisma.service';

export type CustomerActivityJson = {
  id: string;
  label: string;
  description?: string;
  timestamp: string;
  actorName?: string;
};

export const NOTE_UPDATED_LABEL = 'Note updated';
export const TAGS_UPDATED_LABEL = 'Tags updated';
export const STATUS_CHANGED_LABEL = 'Status changed';
export const ASSIGNED_LABEL = 'Assigned';
export const UNASSIGNED_LABEL = 'Unassigned';
export const FOLLOWUP_UPDATED_LABEL = 'Follow-up updated';
export const CUSTOMER_UPDATED_LABEL = 'Customer updated';
export const CUSTOMER_CREATED_LABEL = 'Customer created';

const ACTIVITY_CAP = 100;

export function parseCustomerActivities(value: unknown): CustomerActivityJson[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, index) => ({
      id: typeof item.id === 'string' ? item.id : `act-${index}`,
      label: typeof item.label === 'string' ? item.label : 'Activity',
      description: typeof item.description === 'string' ? item.description : undefined,
      timestamp:
        typeof item.timestamp === 'string' ? item.timestamp : new Date().toISOString(),
      actorName: typeof item.actorName === 'string' ? item.actorName : undefined,
    }));
}

export function appendCustomerActivity(
  existing: CustomerActivityJson[],
  entry: Omit<CustomerActivityJson, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
  },
): CustomerActivityJson[] {
  const next: CustomerActivityJson = {
    id: entry.id ?? `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: entry.label,
    description: entry.description,
    timestamp: entry.timestamp ?? new Date().toISOString(),
    actorName: entry.actorName,
  };
  return [...existing, next].slice(-ACTIVITY_CAP);
}

function tagCountMap(tags: string[]): Map<string, { label: string; count: number }> {
  const counts = new Map<string, { label: string; count: number }>();
  for (const tag of tags) {
    const key = tag.toLowerCase();
    const current = counts.get(key);
    if (current) current.count += 1;
    else counts.set(key, { label: tag, count: 1 });
  }
  return counts;
}

export function describeTagChange(prev: string[], next: string[]): string {
  const prevCounts = tagCountMap(prev);
  const nextCounts = tagCountMap(next);
  const added: string[] = [];
  const removed: string[] = [];
  for (const [key, nextEntry] of nextCounts) {
    const extra = nextEntry.count - (prevCounts.get(key)?.count ?? 0);
    for (let i = 0; i < extra; i += 1) added.push(nextEntry.label);
  }
  for (const [key, prevEntry] of prevCounts) {
    const missing = prevEntry.count - (nextCounts.get(key)?.count ?? 0);
    for (let i = 0; i < missing; i += 1) removed.push(prevEntry.label);
  }
  const parts: string[] = [];
  if (added.length) parts.push(`Added ${added.join(', ')}`);
  if (removed.length) parts.push(`Removed ${removed.join(', ')}`);
  if (parts.length) return parts.join(' · ');
  return next.length ? next.join(', ') : 'Cleared tags';
}

export function appendNoteActivity(
  existing: CustomerActivityJson[],
  note: string | null | undefined,
  actor?: ActorLabel,
): CustomerActivityJson[] {
  return appendCustomerActivity(existing, {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: NOTE_UPDATED_LABEL,
    description: note?.trim() || undefined,
    actorName: actor?.name,
  });
}

export function appendTagActivity(
  existing: CustomerActivityJson[],
  prev: string[],
  next: string[],
  actor?: ActorLabel,
): CustomerActivityJson[] {
  return appendCustomerActivity(existing, {
    id: `tags-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: TAGS_UPDATED_LABEL,
    description: describeTagChange(prev, next),
    actorName: actor?.name,
  });
}

export async function appendStoredCustomerActivity(
  db: Prisma.TransactionClient | PrismaService,
  organizationId: string,
  customerId: string,
  entry: Omit<CustomerActivityJson, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
  },
): Promise<void> {
  const row = await db.customer.findFirst({
    where: { id: customerId, organizationId },
    select: { activities: true },
  });
  if (!row) return;
  const next = appendCustomerActivity(parseCustomerActivities(row.activities), entry);
  await db.customer.update({
    where: { id: customerId },
    data: { activities: next as unknown as Prisma.InputJsonValue },
  });
}
