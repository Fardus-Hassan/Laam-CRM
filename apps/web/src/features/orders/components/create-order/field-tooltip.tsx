'use client';

import { InfoHint } from '@/components/ui/info-hint';

type FieldTooltipProps = {
  content: string;
};

/** @deprecated Prefer InfoHint — kept for create-order imports. */
export function FieldTooltip({ content }: FieldTooltipProps) {
  return <InfoHint content={content} />;
}
