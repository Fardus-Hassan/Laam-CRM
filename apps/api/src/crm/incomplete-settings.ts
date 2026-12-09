import type { IncompleteSettings, IncompleteWebsiteStatus } from '@laam/types';
import { incompleteSettingsSchema } from '@laam/types';
import { Prisma } from '@prisma/client';

import type { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_INCOMPLETE_EXCLUDE_STATUSES = ['cancelled'];

const PLUGIN_REASON = /^plugin_[a-z0-9_]{1,32}$/;

export function isPluginIncompleteReason(value: string | null | undefined): boolean {
  return PLUGIN_REASON.test(value?.trim() ?? '');
}

/** Stable Incomplete reason for a configured website status. */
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

export function normalizeWooSlug(value: string | null | undefined): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^wc-/, '')
    .replace(/[\s_]+/g, '-');
}

export function emptyIncompleteSettings(): IncompleteSettings {
  return {
    excludeStatusSlugs: [...DEFAULT_INCOMPLETE_EXCLUDE_STATUSES],
    underIncompleteSlugs: [],
    websiteStatuses: [],
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export function parseIncompleteSettings(raw: unknown): IncompleteSettings {
  const record = asRecord(raw);
  const parsed = incompleteSettingsSchema.safeParse(record.incomplete);
  if (!parsed.success) return emptyIncompleteSettings();
  const exclude = [
    ...new Set(
      parsed.data.excludeStatusSlugs
        .map((slug) => slug.trim().toLowerCase())
        .filter((slug) => slug && slug !== 'incomplete'),
    ),
  ];
  const underIncomplete = [
    ...new Set(
      parsed.data.underIncompleteSlugs
        .map((slug) => slug.trim().toLowerCase())
        .filter((slug) => slug && slug !== 'incomplete'),
    ),
  ];
  const seen = new Set<string>();
  const websiteStatuses: IncompleteWebsiteStatus[] = [];
  for (const row of parsed.data.websiteStatuses) {
    const wooSlug = normalizeWooSlug(row.wooSlug);
    if (!wooSlug || seen.has(wooSlug)) continue;
    seen.add(wooSlug);
    websiteStatuses.push({ wooSlug, label: row.label.trim() });
  }
  return { excludeStatusSlugs: exclude, underIncompleteSlugs: underIncomplete, websiteStatuses };
}

export async function readIncompleteSettings(
  prisma: PrismaService,
  organizationId: string,
): Promise<IncompleteSettings> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { settings: true },
  });
  return parseIncompleteSettings(org?.settings);
}

export async function writeIncompleteSettings(
  prisma: PrismaService,
  organizationId: string,
  next: IncompleteSettings,
): Promise<IncompleteSettings> {
  const saved = parseIncompleteSettings({ incomplete: next });
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { settings: true },
  });
  const current = asRecord(org?.settings);
  await prisma.organization.update({
    where: { id: organizationId },
    data: {
      settings: {
        ...current,
        incomplete: saved,
      } as Prisma.InputJsonValue,
    },
  });
  return saved;
}

/** Prisma fragment: `"status" IN (...)` or FALSE when the list is empty. */
export function statusInList(slugs: string[]): Prisma.Sql {
  const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
  if (!unique.length) return Prisma.sql`FALSE`;
  return Prisma.sql`"status" IN (${Prisma.join(unique)})`;
}
