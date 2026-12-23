import type { OrderFormOption } from '@laam/types';

export function statusReasonKind(
  status: string,
): 'hold' | 'cancel' | null {
  const slug = status.trim().toLowerCase();
  if (slug === 'hold') return 'hold';
  if (slug === 'cancelled' || slug === 'canceled') return 'cancel';
  return null;
}

export function statusReasonOptions(
  status: string,
  options: {
    holdReasons?: OrderFormOption[];
    cancelReasons?: OrderFormOption[];
  },
): OrderFormOption[] {
  const kind = statusReasonKind(status);
  if (kind === 'hold') return options.holdReasons ?? [];
  if (kind === 'cancel') return options.cancelReasons ?? [];
  return [];
}

export function statusReasonLabel(status: string): string {
  return statusReasonKind(status) === 'hold' ? 'Hold reason' : 'Cancel reason';
}
