'use client';

import * as React from 'react';
import { Eye } from 'lucide-react';

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  COURIER_BRAND,
  openCourierTracking,
} from '@/features/orders/components/shared/courier-tracking-dialog';
import { cn } from '@/lib/utils';

function formatCourierStatus(value: string): string {
  if (!value.includes('_')) return value;
  const match = value.match(/^(Pathao|Carrybee)\s*-\s*(.*)$/i);
  const prefix = match?.[1];
  const rest = match?.[2] ?? value;
  const words = rest.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const titled = words.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
  return prefix ? `${prefix} - ${titled}` : titled;
}

function toLocalBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880')) return `0${digits.slice(3)}`;
  if (digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
  return digits;
}

export function courierTrackingPageUrl(
  provider: 'pathao' | 'carrybee',
  consignmentId: string,
  customerPhone: string,
): string {
  if (provider === 'carrybee') {
    return `https://merchant.carrybee.com/order-track/${encodeURIComponent(consignmentId)}`;
  }
  const qs = new URLSearchParams({
    consignment_id: consignmentId,
    phone: toLocalBdPhone(customerPhone),
  });
  return `https://merchant.pathao.com/tracking?${qs.toString()}`;
}

/** Consignment link (opens courier site) + eye → in-app live tracking popup. */
export function CourierConsignmentInline({
  orderId,
  orderNumber,
  provider: rawProvider,
  consignmentId,
  courierStatus,
  customerPhone,
  className,
}: {
  orderId: string;
  orderNumber?: string;
  provider?: string;
  consignmentId?: string;
  courierStatus?: string;
  customerPhone: string;
  className?: string;
}) {
  const provider = rawProvider?.toLowerCase();
  const known = provider === 'pathao' || provider === 'carrybee';

  if (!consignmentId) {
    if (!rawProvider && !courierStatus) return null;
    return (
      <p
        className={cn('truncate text-[10px] text-muted-foreground', className)}
      >
        {[rawProvider, courierStatus ? formatCourierStatus(courierStatus) : ''].filter(Boolean).join(' · ')}
      </p>
    );
  }

  const brand = known ? COURIER_BRAND[provider] : null;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className={cn('min-w-0 space-y-0.5', className)} onClick={stop}>
      <div className="flex min-w-0 items-center gap-1">
        {brand ? (
          <span
            className={cn(
              'shrink-0 rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide ring-1 ring-inset',
              brand.chip,
            )}
          >
            {brand.label}
          </span>
        ) : rawProvider ? (
          <span className="shrink-0 text-[9px] font-semibold uppercase text-muted-foreground">
            {rawProvider}
          </span>
        ) : null}
        {known ? (
          <a
            href={courierTrackingPageUrl(
              provider,
              consignmentId,
              customerPhone,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 truncate font-mono text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
            title={`Open in ${brand?.label}`}
          >
            {consignmentId}
          </a>
        ) : (
          <span className="min-w-0 truncate font-mono text-[11px] font-semibold">
            {consignmentId}
          </span>
        )}
        {known ? (
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() =>
                    openCourierTracking({
                      orderId,
                      orderNumber,
                      provider,
                      consignmentId,
                    })
                  }
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="View live tracking"
                >
                  <Eye className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Live tracking</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : null}
      </div>
      {courierStatus ? (
        <p
          className="truncate text-[10px] text-muted-foreground"
          title={formatCourierStatus(courierStatus)}
        >
          {formatCourierStatus(courierStatus)}
        </p>
      ) : null}
    </div>
  );
}
