/** Inclusive YYYY-MM-DD walk (UTC noon to avoid DST edge cases). */
export function eachDateInclusive(fromYmd: string, toYmd: string): string[] {
  if (!fromYmd || !toYmd || fromYmd > toYmd) return [];
  const out: string[] = [];
  let cur = fromYmd;
  while (cur <= toYmd) {
    out.push(cur);
    const [y, m, d] = cur.split('-').map(Number);
    const next = new Date(Date.UTC(y!, m! - 1, d! + 1));
    cur = next.toISOString().slice(0, 10);
    if (out.length > 400) break; // safety for bad ranges
  }
  return out;
}

/** Credit for one calendar day of a leave request (half-day = 0.5). */
export function leaveDayCredit(dayPart: string | null | undefined): number {
  if (dayPart && dayPart !== 'full') return 0.5;
  return 1;
}
