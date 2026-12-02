const STORAGE_KEY = 'laam-bulk-print-ids';

/** Keep selected order ids off the print URL. Cleared when the print page reads them. */
export function stashBulkPrintIds(ids: string[]) {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
}

export function takeBulkPrintIds(): string[] {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  sessionStorage.removeItem(STORAGE_KEY);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}
