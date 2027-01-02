import { normalizeBdPhone } from './phone.util';

export const CUSTOMER_SYNC_BATCH = 50;
export const CUSTOMER_TAG_MAX = 20;
export const CUSTOMER_TAG_LEN = 40;
export const CUSTOMER_STATUS_LEN = 64;

const STATUS_COLORS = [
  'hsl(174 58% 42%)',
  'hsl(221 70% 50%)',
  'hsl(262 60% 52%)',
  'hsl(330 65% 48%)',
  'hsl(24 80% 48%)',
  'hsl(142 50% 38%)',
  'hsl(199 70% 42%)',
  'hsl(45 80% 42%)',
];

export type BizCustomerHit = {
  phone: string;
  status: string;
  tags: string[];
};

export function statusSlug(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, CUSTOMER_STATUS_LEN);
  if (slug) return slug;
  let hash = 0;
  for (const ch of label.trim()) {
    hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return `biz_${hash.toString(36)}`.slice(0, CUSTOMER_STATUS_LEN);
}

export function nextStatusColor(used: number): string {
  return STATUS_COLORS[used % STATUS_COLORS.length]!;
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const row = value as Record<string, unknown>;
    return textOf(row.name ?? row.label ?? row.title ?? row.status ?? row.value);
  }
  return '';
}

export function parseBizTags(raw: unknown): string[] {
  const source = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;|]/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    const tag = textOf(item).replace(/\s+/g, ' ').slice(0, CUSTOMER_TAG_LEN);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= CUSTOMER_TAG_MAX) break;
  }
  return out;
}

export function parseBizStatus(raw: unknown): string {
  return textOf(raw).replace(/\s+/g, ' ').slice(0, CUSTOMER_STATUS_LEN);
}

export function readBizCustomer(row: unknown): BizCustomerHit | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const rec = row as Record<string, unknown>;
  const phone = normalizeBdPhone(String(rec.mobile ?? rec.phone ?? ''));
  if (!/^01\d{9}$/.test(phone)) return null;
  return {
    phone,
    status: parseBizStatus(rec.status),
    tags: parseBizTags(rec.tags),
  };
}

export function mergeCustomerTags(existing: string[], incoming: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const tag of [...existing, ...incoming]) {
    const clean = tag.trim().replace(/\s+/g, ' ').slice(0, CUSTOMER_TAG_LEN);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= CUSTOMER_TAG_MAX) break;
  }
  return out;
}

export function sameTags(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((tag, index) => tag.toLowerCase() === b[index]?.toLowerCase());
}
