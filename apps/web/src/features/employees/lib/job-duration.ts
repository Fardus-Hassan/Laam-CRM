/** Human-readable tenure from joining date (YYYY-MM-DD) to today. */
export function formatJobDuration(
  joiningDate: string | null | undefined,
  asOf: Date = new Date(),
): string {
  if (!joiningDate || !/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) return '—';
  const [y, m, d] = joiningDate.split('-').map(Number);
  const start = new Date(Date.UTC(y!, m! - 1, d!));
  const end = new Date(
    Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()),
  );
  if (Number.isNaN(start.getTime()) || start > end) return '—';

  let years = end.getUTCFullYear() - start.getUTCFullYear();
  let months = end.getUTCMonth() - start.getUTCMonth();
  let days = end.getUTCDate() - start.getUTCDate();
  if (days < 0) {
    months -= 1;
    const prev = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0));
    days += prev.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}m`);
  if (parts.length === 0) parts.push(days > 0 ? `${days}d` : '0d');
  return parts.join(' ');
}
