export type AllowanceLineDetail = {
  allowanceTypeId: string;
  name: string;
  amountBdt: number;
};

export function parseAllowanceLines(
  breakdown: Record<string, unknown> | null | undefined,
): AllowanceLineDetail[] {
  if (!breakdown) return [];
  const raw = breakdown.allowanceLines;
  if (!Array.isArray(raw)) return [];
  const out: AllowanceLineDetail[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const amount =
      typeof row.amountBdt === 'number' && Number.isFinite(row.amountBdt)
        ? row.amountBdt
        : 0;
    if (amount <= 0) continue;
    out.push({
      allowanceTypeId: String(row.allowanceTypeId ?? ''),
      name: String(row.name ?? 'Allowance'),
      amountBdt: amount,
    });
  }
  return out;
}
