export type PayrollIncentiveDetail = {
  planName: string;
  teamName: string | null;
  metricType: string;
  actualValue: number;
  matchedSlabLabel: string | null;
  incentiveBdt: number;
  specialBonusBdt: number;
  attendanceBonusBdt: number;
};

const METRIC_LABELS: Record<string, string> = {
  order_count: 'Order count',
  cross_sell_count: 'Cross-sell / upsell',
  return_ratio: 'Return ratio',
  recovery_count: 'Recovery',
  survey_count: 'Survey count',
  channel_activity: 'Channel activity',
  manual: 'Manual',
};

export function metricTypeLabel(metricType: string): string {
  return METRIC_LABELS[metricType] ?? metricType.replaceAll('_', ' ');
}

export function parseIncentiveDetails(
  breakdown: Record<string, unknown> | null | undefined,
): PayrollIncentiveDetail[] {
  if (!breakdown || !Array.isArray(breakdown.incentiveDetails)) return [];
  const out: PayrollIncentiveDetail[] = [];
  for (const raw of breakdown.incentiveDetails) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const planName = typeof row.planName === 'string' ? row.planName : '';
    if (!planName) continue;
    out.push({
      planName,
      teamName: typeof row.teamName === 'string' ? row.teamName : null,
      metricType: typeof row.metricType === 'string' ? row.metricType : '',
      actualValue:
        typeof row.actualValue === 'number' && Number.isFinite(row.actualValue)
          ? row.actualValue
          : 0,
      matchedSlabLabel:
        typeof row.matchedSlabLabel === 'string' ? row.matchedSlabLabel : null,
      incentiveBdt:
        typeof row.incentiveBdt === 'number' ? row.incentiveBdt : 0,
      specialBonusBdt:
        typeof row.specialBonusBdt === 'number' ? row.specialBonusBdt : 0,
      attendanceBonusBdt:
        typeof row.attendanceBonusBdt === 'number'
          ? row.attendanceBonusBdt
          : 0,
    });
  }
  return out;
}

export function hasIncentiveDetails(
  breakdown: Record<string, unknown> | null | undefined,
): boolean {
  return parseIncentiveDetails(breakdown).length > 0;
}
