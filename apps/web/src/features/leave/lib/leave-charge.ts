/** Shared leave charge (paid vs LWP) helpers for UI + print. */

export function quantizeHalfDay(days: number): number {
  return Math.round(days * 2) / 2;
}

/** Days charged to leave-type balance after without-pay (LWP). */
export function paidLeaveDays(
  totalDays: number,
  withoutPayDays: number | null | undefined,
): number {
  const total = quantizeHalfDay(Math.max(0, totalDays));
  const unpaid = quantizeHalfDay(Math.max(0, withoutPayDays ?? 0));
  return quantizeHalfDay(Math.max(0, total - Math.min(total, unpaid)));
}

/** Compact label for lists: " · 3d LWP" or empty when no LWP. */
export function leaveChargeSuffix(
  _totalDays: number,
  withoutPayDays: number | null | undefined,
): string {
  const unpaid = quantizeHalfDay(Math.max(0, withoutPayDays ?? 0));
  if (unpaid <= 0) return '';
  return ` · ${unpaid}d LWP`;
}

/** Human summary for print / tooltips. */
export function leaveChargeSummary(
  totalDays: number,
  withoutPayDays: number | null | undefined,
): string {
  const unpaid = quantizeHalfDay(Math.max(0, withoutPayDays ?? 0));
  const paid = paidLeaveDays(totalDays, unpaid);
  if (unpaid <= 0) return `${paid} day(s) from leave balance`;
  return `${paid} day(s) from leave balance · ${unpaid} day(s) without pay (LWP)`;
}
