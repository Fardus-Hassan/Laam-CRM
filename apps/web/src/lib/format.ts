const BDT = '৳';

/** CRM display locale — dates always day/month/year (en-GB). */
const DATETIME_LOCALE = 'en-GB';

function toValidDate(value: Date | string | number): Date | null {
  // Date-only ISO (`YYYY-MM-DD`) must parse as local calendar day, not UTC midnight.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const local = new Date(y!, (m ?? 1) - 1, d ?? 1);
    return Number.isNaN(local.getTime()) ? null : local;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Time only — e.g. `3:45 PM` */
export function formatTime(value: Date | string | number): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return date.toLocaleTimeString(DATETIME_LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Date + time — e.g. `14/12/2026, 3:45 PM` */
export function formatDateTime(value: Date | string | number): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return date.toLocaleString(DATETIME_LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** Date only — e.g. `14/12/2026` */
export function formatDate(value: Date | string | number): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return date.toLocaleDateString(DATETIME_LOCALE, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatNumber(value: number, locale = 'en-BD'): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatCurrency(
  value: number,
  options?: { compact?: boolean; locale?: string },
): string {
  const locale = options?.locale ?? 'en-BD';

  if (options?.compact && value >= 100_000) {
    const lakhs = value / 100_000;
    return `${BDT} ${lakhs.toFixed(1)}L`;
  }

  return `${BDT} ${formatNumber(value, locale)}`;
}

export function formatUsd(value: number): string {
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export function formatPercent(value: number, digits = 1): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(digits)}%`;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return String(value);
}
