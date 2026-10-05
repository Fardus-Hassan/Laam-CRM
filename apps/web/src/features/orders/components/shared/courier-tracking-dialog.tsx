'use client';

import * as React from 'react';
import type { CourierLiveTracking } from '@laam/types';
import {
  AlertTriangle,
  Banknote,
  Bike,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ReceiptText,
  RefreshCw,
  User,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ordersApi } from '@/features/orders/api/orders-api';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

export const COURIER_BRAND: Record<
  'pathao' | 'carrybee',
  { label: string; chip: string; dot: string }
> = {
  pathao: {
    label: 'Pathao',
    chip: 'bg-red-500/10 text-red-600 ring-red-500/20 dark:text-red-400',
    dot: 'bg-red-500',
  },
  carrybee: {
    label: 'Carrybee',
    chip: 'bg-amber-400/15 text-amber-700 ring-amber-500/25 dark:text-amber-300',
    dot: 'bg-amber-400',
  },
};

function displayWhen(value?: string): string {
  if (!value) return '';
  return /^\d{4}-\d{2}-\d{2}T/.test(value) ? formatDateTime(value) : value;
}

function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function copyText(text: string, message: string) {
  void navigator.clipboard.writeText(text);
  toast.success(message);
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  orderNumber?: string;
  provider: 'pathao' | 'carrybee';
  consignmentId: string;
};

export function useCourierLiveTracking(orderId: string, enabled: boolean) {
  const [data, setData] = React.useState<CourierLiveTracking | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await ordersApi.getCourierLiveTracking(orderId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load courier tracking',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  React.useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  return { data, error, loading, load };
}

export function CourierTrackingDialog({
  open,
  onOpenChange,
  orderId,
  orderNumber,
  provider,
  consignmentId,
}: Props) {
  const { data, error, loading, load } = useCourierLiveTracking(orderId, open);
  const brand = COURIER_BRAND[provider];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="space-y-0 border-b px-5 py-4 pr-12 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                brand.chip,
              )}
            >
              <span className={cn('size-1.5 rounded-full', brand.dot)} />
              {brand.label}
            </span>
            <DialogTitle className="font-mono text-base tracking-tight">
              {consignmentId}
            </DialogTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              onClick={() => copyText(consignmentId, 'Consignment ID copied')}
              aria-label="Copy consignment ID"
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
          <DialogDescription className="mt-1 text-xs">
            Live from {brand.label}
            {orderNumber ? ` · Order #${orderNumber}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading && !data ? (
            <TrackingSkeleton />
          ) : error ? (
            <TrackingError message={error} onRetry={() => void load()} />
          ) : data ? (
            <CourierLiveTrackingView data={data} />
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
          <div className="flex gap-2">
            {data?.trackingUrl ? (
              <Button type="button" variant="outline" size="sm" asChild>
                <a
                  href={data.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="size-3.5" />
                  Open in {brand.label}
                </a>
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TrackingError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-8 text-center">
      <AlertTriangle className="size-7 text-amber-500" />
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>
        <RefreshCw className="size-3.5" />
        Try again
      </Button>
    </div>
  );
}

export function TrackingSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="space-y-4">
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <div className={cn('grid gap-3', !compact && 'sm:grid-cols-2')}>
        <Skeleton className="h-20 rounded-lg" />
        <Skeleton className="h-20 rounded-lg" />
      </div>
      <Skeleton className="h-32 w-full rounded-lg" />
    </div>
  );
}

export function CourierLiveTrackingView({
  data,
  compact = false,
  maxEvents,
  onShowAllEvents,
}: {
  data: CourierLiveTracking;
  /** Narrow sidebar layout: progress bar instead of stepper, single-column cards. */
  compact?: boolean;
  maxEvents?: number;
  onShowAllEvents?: () => void;
}) {
  const currentStepIdx = data.steps.reduce(
    (acc, step, i) => (step.done ? i : acc),
    -1,
  );
  const allEvents = [...data.events].reverse();
  const events =
    maxEvents !== undefined ? allEvents.slice(0, maxEvents) : allEvents;
  const hiddenEvents = allEvents.length - events.length;
  const collectable = data.collectableAmount;
  const collected = data.collectedAmount;

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 px-4 py-3 ring-1 ring-primary/10">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Current status
          </p>
          <p className="text-lg font-semibold text-foreground">
            {data.currentStatus}
          </p>
        </div>
        {data.estimatedDate ? (
          <div className="flex items-center gap-2 rounded-md bg-background px-3 py-1.5 text-sm shadow-xs ring-1 ring-border">
            <CalendarClock className="size-4 text-primary" />
            <span className="text-muted-foreground">ETA</span>
            <span className="font-medium">{data.estimatedDate}</span>
          </div>
        ) : null}
      </div>

      {compact && data.steps.length ? (
        <div aria-label="Delivery progress">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-foreground">
              {data.steps[currentStepIdx]?.label ?? 'Not started'}
            </span>
            <span className="tabular-nums text-muted-foreground">
              Step {currentStepIdx + 1} of {data.steps.length}
            </span>
          </div>
          <div className="flex gap-1">
            {data.steps.map((step, i) => (
              <span
                key={`${step.label}-${i}`}
                title={`${step.label}${step.at ? ` · ${displayWhen(step.at)}` : ''}`}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  step.done ? 'bg-primary' : 'bg-muted',
                )}
              />
            ))}
          </div>
        </div>
      ) : data.steps.length ? (
        <ol
          className="flex items-start overflow-x-auto pb-1"
          aria-label="Delivery progress"
        >
          {data.steps.map((step, i) => {
            const isCurrent = i === currentStepIdx;
            return (
              <li
                key={`${step.label}-${i}`}
                className="flex min-w-[76px] flex-1 flex-col items-center"
              >
                <div className="flex w-full items-center">
                  <span
                    className={cn(
                      'h-0.5 flex-1',
                      i === 0
                        ? 'invisible'
                        : step.done
                          ? 'bg-primary'
                          : 'bg-border',
                    )}
                  />
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold transition-colors',
                      step.done
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground',
                      isCurrent && 'ring-4 ring-primary/20',
                    )}
                  >
                    {step.done ? (
                      <Check className="size-3.5" strokeWidth={3} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      'h-0.5 flex-1',
                      i === data.steps.length - 1
                        ? 'invisible'
                        : data.steps[i + 1]?.done
                          ? 'bg-primary'
                          : 'bg-border',
                    )}
                  />
                </div>
                <p
                  className={cn(
                    'mt-1.5 px-1 text-center text-[11px] leading-tight',
                    step.done
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {step.label}
                </p>
                {step.at ? (
                  <p className="mt-0.5 px-1 text-center text-[10px] leading-tight text-muted-foreground">
                    {displayWhen(step.at)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}

      <div className={cn('grid gap-3', !compact && 'sm:grid-cols-2')}>
        <InfoCard icon={User} title="Receiver">
          <p className="font-medium">{data.receiver?.name || '—'}</p>
          {data.receiver?.phone ? (
            <p className="text-xs tabular-nums text-muted-foreground">
              {data.receiver.phone}
            </p>
          ) : null}
          {data.receiver?.address ? (
            <p className="mt-1 flex gap-1 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 size-3 shrink-0" />
              <span className="line-clamp-2">{data.receiver.address}</span>
            </p>
          ) : null}
        </InfoCard>

        <InfoCard icon={Banknote} title="Cash on delivery">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">Collectable</span>
            <span className="font-semibold tabular-nums">
              {collectable !== undefined ? formatCurrency(collectable) : '—'}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">Collected</span>
            <span
              className={cn(
                'font-semibold tabular-nums',
                collected && collected > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : '',
              )}
            >
              {collected !== undefined ? formatCurrency(collected) : '—'}
            </span>
          </div>
          {collectable && collectable > 0 && collected !== undefined ? (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.min(100, (collected / collectable) * 100)}%`,
                }}
              />
            </div>
          ) : null}
        </InfoCard>

        {data.charges || data.attempt !== undefined ? (
          <InfoCard icon={ReceiptText} title="Charges">
            {data.charges ? (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span>
                  <span className="text-muted-foreground">Delivery </span>
                  <span className="font-medium tabular-nums">
                    {formatCurrency(data.charges.delivery ?? 0)}
                  </span>
                </span>
                <span>
                  <span className="text-muted-foreground">COD </span>
                  <span className="font-medium tabular-nums">
                    {formatCurrency(data.charges.cod ?? 0)}
                  </span>
                </span>
                <span>
                  <span className="text-muted-foreground">Total </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(data.charges.total ?? 0)}
                  </span>
                </span>
              </div>
            ) : null}
            {data.attempt !== undefined ? (
              <p className="mt-1 text-xs">
                <span className="text-muted-foreground">
                  Delivery attempts{' '}
                </span>
                <span className="font-medium tabular-nums">{data.attempt}</span>
              </p>
            ) : null}
          </InfoCard>
        ) : null}

        {data.parcel?.description ||
        data.parcel?.weightGrams ||
        data.parcel?.bookedAt ? (
          <InfoCard icon={Package} title="Parcel">
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
              {data.parcel.quantity !== undefined ? (
                <span>
                  <span className="text-muted-foreground">Qty </span>
                  <span className="font-medium">{data.parcel.quantity}</span>
                </span>
              ) : null}
              {data.parcel.weightGrams !== undefined ? (
                <span>
                  <span className="text-muted-foreground">Weight </span>
                  <span className="font-medium">
                    {data.parcel.weightGrams} g
                  </span>
                </span>
              ) : null}
              {data.parcel.bookedAt ? (
                <span>
                  <span className="text-muted-foreground">Booked </span>
                  <span className="font-medium">
                    {displayWhen(data.parcel.bookedAt)}
                  </span>
                </span>
              ) : null}
            </div>
            {data.parcel.description ? (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {data.parcel.description}
              </p>
            ) : null}
          </InfoCard>
        ) : null}

        {data.deliveryAgent ? (
          <InfoCard
            icon={Bike}
            title="Delivery man"
            className={compact ? undefined : 'sm:col-span-2'}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">{data.deliveryAgent.name}</p>
                {data.deliveryAgent.phone ? (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {data.deliveryAgent.phone}
                  </p>
                ) : null}
              </div>
              {data.deliveryAgent.phone ? (
                <AgentActions phone={data.deliveryAgent.phone} />
              ) : null}
            </div>
          </InfoCard>
        ) : null}
      </div>

      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Tracking history
        </h3>
        {events.length ? (
          <ol className="relative space-y-0">
            {events.map((event, i) => (
              <li
                key={`${event.at}-${i}`}
                className="relative flex gap-3 pb-4 last:pb-0"
              >
                {i < events.length - 1 ? (
                  <span
                    className="absolute left-[7px] top-4 h-full w-px bg-border"
                    aria-hidden
                  />
                ) : null}
                <span
                  className={cn(
                    'relative mt-1 size-[15px] shrink-0 rounded-full border-2',
                    i === 0
                      ? 'border-primary bg-primary ring-4 ring-primary/15'
                      : 'border-border bg-background',
                  )}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'text-sm',
                      i === 0 ? 'font-medium' : 'text-foreground/90',
                    )}
                  >
                    {event.description}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {displayWhen(event.at)}
                  </p>
                  {event.note ? (
                    <p className="mt-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                      Rider note: {event.note}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            No tracking events yet.
          </p>
        )}
        {hiddenEvents > 0 && onShowAllEvents ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="mt-1 h-auto px-0 text-xs"
            onClick={onShowAllEvents}
          >
            View all {allEvents.length} updates
          </Button>
        ) : null}
      </section>
    </div>
  );
}

function InfoCard({
  icon: Icon,
  title,
  className,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn('rounded-lg border bg-card px-3.5 py-3 text-sm', className)}
    >
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3.5" />
        {title}
      </p>
      {children}
    </div>
  );
}

function AgentActions({ phone }: { phone: string }) {
  const digits = phoneDigits(phone);
  return (
    <div className="flex gap-1.5">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8 text-emerald-600"
        aria-label="WhatsApp delivery man"
        onClick={() =>
          window.open(
            `https://wa.me/${digits}`,
            '_blank',
            'noopener,noreferrer',
          )
        }
      >
        <MessageCircle className="size-4" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8 text-primary"
        aria-label="Call delivery man"
        asChild
      >
        <a href={`tel:${digits.startsWith('0') ? digits : `+${digits}`}`}>
          <Phone className="size-4" />
        </a>
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="size-8"
        aria-label="Copy delivery man phone"
        onClick={() => copyText(phone, 'Phone copied')}
      >
        <Copy className="size-4" />
      </Button>
    </div>
  );
}
