'use client';

import * as React from 'react';
import { ExternalLink, Maximize2, RefreshCw, Truck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { courierTrackingPageUrl } from '@/features/orders/components/order-list/courier-consignment-inline';
import {
  COURIER_BRAND,
  CourierLiveTrackingView,
  CourierTrackingDialog,
  TrackingError,
  TrackingSkeleton,
  useCourierLiveTracking,
} from '@/features/orders/components/shared/courier-tracking-dialog';
import { cn } from '@/lib/utils';

/** Order detail sidebar: live Pathao / Carrybee tracking for a booked parcel. */
export function CourierLiveCard({
  orderId,
  orderNumber,
  provider,
  consignmentId,
  customerPhone,
  className,
}: {
  orderId: string;
  orderNumber?: string;
  provider: 'pathao' | 'carrybee';
  consignmentId: string;
  customerPhone: string;
  className?: string;
}) {
  const { data, error, loading, load } = useCourierLiveTracking(orderId, true);
  const [expanded, setExpanded] = React.useState(false);
  const brand = COURIER_BRAND[provider];

  return (
    <Card className={cn('gap-0 py-0 shadow-none', className)}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Truck className="size-4 text-primary" />
            Courier tracking
          </CardTitle>
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Refresh tracking"
            >
              <RefreshCw
                className={cn('size-3.5', loading && 'animate-spin')}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              onClick={() => setExpanded(true)}
              aria-label="Open full tracking"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </div>
        </div>
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-px text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset',
              brand.chip,
            )}
          >
            {brand.label}
          </span>
          <a
            href={courierTrackingPageUrl(
              provider,
              consignmentId,
              customerPhone,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-0 items-center gap-1 font-mono text-xs font-semibold text-primary underline-offset-2 hover:underline"
            title={`Open in ${brand.label}`}
          >
            <span className="truncate">{consignmentId}</span>
            <ExternalLink className="size-3 shrink-0" />
          </a>
        </div>
      </CardHeader>
      <CardContent className={ORDER_SECTION_BODY_CLASS}>
        {loading && !data ? (
          <TrackingSkeleton compact />
        ) : error ? (
          <TrackingError message={error} onRetry={() => void load()} />
        ) : data ? (
          <CourierLiveTrackingView
            data={data}
            compact
            maxEvents={4}
            onShowAllEvents={() => setExpanded(true)}
          />
        ) : null}
      </CardContent>
      {expanded ? (
        <CourierTrackingDialog
          open={expanded}
          onOpenChange={setExpanded}
          orderId={orderId}
          orderNumber={orderNumber}
          provider={provider}
          consignmentId={consignmentId}
        />
      ) : null}
    </Card>
  );
}
