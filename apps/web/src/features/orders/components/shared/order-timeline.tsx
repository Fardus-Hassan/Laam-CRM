'use client';

import * as React from 'react';
import type { OrderTimelineEvent } from '@laam/types';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { ordersApi } from '@/features/orders/api/orders-api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 5;

type OrderTimelineProps = {
  events: OrderTimelineEvent[];
  /** When true, older pages can be fetched from the API. */
  hasMore?: boolean;
  /** Order id for paginated Activity fetch. */
  orderId?: string;
  title?: string;
  className?: string;
  bodyClassName?: string;
};

export function OrderTimeline({
  events,
  hasMore: initialHasMore = false,
  orderId,
  title = 'Activity',
  className,
  bodyClassName,
}: OrderTimelineProps) {
  const [items, setItems] = React.useState(events);
  const [hasMore, setHasMore] = React.useState(initialHasMore);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const loadingRef = React.useRef(false);

  React.useEffect(() => {
    setItems(events);
    setHasMore(initialHasMore);
  }, [events, initialHasMore]);

  const loadMore = React.useCallback(async () => {
    if (!orderId || !hasMore || loadingRef.current) return;
    const last = items[items.length - 1];
    if (!last) return;
    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const page = await ordersApi.listActivities(orderId, {
        before: last.timestamp,
        limit: PAGE_SIZE,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        const next = page.items.filter((e) => !seen.has(e.id));
        return [...prev, ...next];
      });
      setHasMore(page.hasMore);
    } catch {
      // Soft — keep what we already have.
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [orderId, hasMore, items]);

  React.useEffect(() => {
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !hasMore || !orderId) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void loadMore();
        }
      },
      { root, rootMargin: '40px', threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, orderId, loadMore, items.length]);

  if (!items.length) {
    return (
      <Card className={cn('gap-0 py-0 shadow-none', className)}>
        <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
          <CardTitle className="text-sm">{title}</CardTitle>
        </CardHeader>
        <CardContent className={ORDER_SECTION_BODY_CLASS}>
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        </CardContent>
      </Card>
    );
  }

  const scrollable = items.length >= PAGE_SIZE || hasMore;

  return (
    <Card className={cn('gap-0 py-0 shadow-none', className)}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, bodyClassName)}>
        <div
          ref={scrollRef}
          className={cn(
            scrollable && 'custom-scrollbar max-h-[17.5rem] overflow-y-auto pr-1',
          )}
        >
          <ol className="relative space-y-0">
            {items.map((event, index) => {
              const isLast = index === items.length - 1 && !hasMore;
              return (
                <li key={event.id} className="relative flex gap-3 pb-3 last:pb-0">
                  {!isLast ? (
                    <span className="absolute top-2.5 left-[5px] h-[calc(100%-4px)] w-px bg-border" />
                  ) : null}
                  <span
                    className={cn(
                      'relative z-[1] mt-1 size-2.5 shrink-0 rounded-full border-2 border-background',
                      index === 0 ? 'bg-primary' : 'bg-muted-foreground/40',
                    )}
                  />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-sm font-medium leading-snug">{event.label}</p>
                    {event.description ? (
                      <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">
                        {event.description}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatDateTime(event.timestamp)}
                      {event.actorName ? ` · ${event.actorName}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
          {hasMore ? (
            <div
              ref={sentinelRef}
              className="flex h-8 items-center justify-center text-[11px] text-muted-foreground"
            >
              {loadingMore ? 'Loading…' : 'Scroll for older activity'}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
