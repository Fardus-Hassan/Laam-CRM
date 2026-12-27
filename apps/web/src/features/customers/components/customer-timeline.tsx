'use client';

import * as React from 'react';
import Link from 'next/link';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { customersApi } from '@/features/customers/api/customers-api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

const TIMELINE_PAGE_SIZE = 5;

type TimelineItem = {
  id: string;
  label: string;
  description?: string;
  timestamp: string;
  href?: string;
  actorName?: string;
};

type CustomerTimelineProps = {
  customerId: string;
  phone: string;
  refreshKey: string;
};

function orderHrefFromLabel(label: string): string | undefined {
  const match = label.match(/#?([A-Z]{0,4}-?\d{3,}|\d{4,})/i);
  if (!match?.[1]) return undefined;
  return `/dashboard/orders?search=${encodeURIComponent(match[1])}`;
}

function isOrderLabel(label: string): boolean {
  const lower = label.toLowerCase();
  return lower.startsWith('order') || lower.includes('order #');
}

function toTimelineItem(
  item: {
    id: string;
    label: string;
    description?: string;
    timestamp: string;
    actorName?: string;
  },
  phone: string,
): TimelineItem {
  const href = isOrderLabel(item.label)
    ? orderHrefFromLabel(item.label)
    : item.id.startsWith('tk-')
      ? `/dashboard/support?search=${encodeURIComponent(phone)}`
      : undefined;
  return { ...item, href };
}

/** Order-detail style feed of customer orders, follow-ups, tickets, and changes. */
export function CustomerTimeline({ customerId, phone, refreshKey }: CustomerTimelineProps) {
  const [items, setItems] = React.useState<TimelineItem[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const loadingMoreRef = React.useRef(false);
  const nextCursorRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setItems([]);
    setNextCursor(null);
    nextCursorRef.current = null;
    loadingMoreRef.current = false;
    void customersApi
      .getCustomerTimeline(customerId, { limit: TIMELINE_PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items.map((item) => toTimelineItem(item, phone)));
        setNextCursor(res.nextCursor);
        nextCursorRef.current = res.nextCursor;
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setNextCursor(null);
          nextCursorRef.current = null;
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customerId, phone, refreshKey]);

  const hasMore = Boolean(nextCursor);
  const scrollable = items.length >= TIMELINE_PAGE_SIZE;

  const loadMore = React.useCallback(() => {
    const cursor = nextCursorRef.current;
    if (!cursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    void customersApi
      .getCustomerTimeline(customerId, { cursor, limit: TIMELINE_PAGE_SIZE })
      .then((res) => {
        setItems((current) => {
          const seen = new Set(current.map((item) => item.id));
          const extra = res.items
            .filter((item) => !seen.has(item.id))
            .map((item) => toTimelineItem(item, phone));
          return [...current, ...extra];
        });
        setNextCursor(res.nextCursor);
        nextCursorRef.current = res.nextCursor;
      })
      .catch(() => {
        setNextCursor(null);
        nextCursorRef.current = null;
      })
      .finally(() => {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      });
  }, [customerId, phone]);

  const onScroll = React.useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!hasMore) return;
      const el = event.currentTarget;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 16) loadMore();
    },
    [hasMore, loadMore],
  );

  React.useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !hasMore || loading) return;
    if (root.scrollHeight <= root.clientHeight + 4) loadMore();
  }, [hasMore, loadMore, loading, items.length]);

  return (
    <Card className="gap-0 py-0 shadow-none">
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm font-semibold">Timeline</CardTitle>
      </CardHeader>
      <CardContent className={ORDER_SECTION_BODY_CLASS}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !items.length ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <div
            ref={scrollerRef}
            onScroll={onScroll}
            className={cn(
              scrollable && 'custom-scrollbar max-h-[17.5rem] overflow-y-auto pr-1',
            )}
          >
            <ol className="relative space-y-0">
              {items.map((item, index) => {
                const isLast = index === items.length - 1 && !hasMore;
                return (
                  <li key={item.id} className="relative flex gap-3 pb-3 last:pb-0">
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
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="text-sm font-medium leading-snug text-primary hover:underline"
                        >
                          {item.label}
                        </Link>
                      ) : (
                        <p className="text-sm font-medium leading-snug">{item.label}</p>
                      )}
                      {item.description ? (
                        <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {formatDateTime(item.timestamp)}
                        {item.actorName ? ` · ${item.actorName}` : ''}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {hasMore || loadingMore ? (
              <p className="pt-2 text-[11px] text-muted-foreground">
                {loadingMore ? 'Loading…' : ''}
              </p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
