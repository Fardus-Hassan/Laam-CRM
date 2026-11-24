const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** `HH:mm` → minutes from midnight. */
export function parseClockMinutes(value: string | undefined): number | undefined {
  const match = CLOCK.exec(value?.trim() ?? '');
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Inclusive minute window. When from > to, the range crosses midnight. */
export function isMinuteInClockWindow(
  minute: number,
  fromMin: number,
  toMin: number,
): boolean {
  if (fromMin <= toMin) return minute >= fromMin && minute <= toMin;
  return minute >= fromMin || minute <= toMin;
}

/** 24-hour `HH:mm` as 12-hour text. On-the-hour times drop `:00`. */
export function formatClockLabel(value: string | undefined): string {
  const match = CLOCK.exec(value?.trim() ?? '');
  if (!match) return value?.trim() || '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  if (minute === 0) return `${hour12} ${suffix}`;
  return `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function formatClockRange(from?: string, to?: string): string {
  const start = from ? formatClockLabel(from) : '12 AM';
  const end = to ? formatClockLabel(to) : '11:59 PM';
  return `${start} – ${end}`;
}
