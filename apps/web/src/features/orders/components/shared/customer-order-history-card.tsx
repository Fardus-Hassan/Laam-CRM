'use client';

import * as React from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';

import { StatusBadge } from '@/components/dashboard/status-badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { ordersApi } from '@/features/orders/api/orders-api';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

const DELIVERED = new Set(['delivered', 'completed', 'partial_delivered']);

type CustomerOrderHistoryCardProps = {
  phone: string;
  currentOrderId: string;
  currentOrderNumber?: string;
  currentStatus?: string;
  currentAmount?: number;
  className?: string;
};

export function CustomerOrderHistoryCard({
  phone,
  currentOrderId,
  currentOrderNumber,
  currentStatus,
  currentAmount = 0,
  className,
}: CustomerOrderHistoryCardProps) {
  const [orders, setOrders] = React.useState<
    Awaited<ReturnType<typeof ordersApi.getOrdersByPhone>>
  >([]);
  const [shop, setShop] = React.useState({ orders: 0, delivered: 0, spent: 0 });
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([
      ordersApi.getOrdersByPhone(phone).catch(() => []),
      ordersApi.lookupCustomer(phone).catch(() => null),
    ]).then(([items, profile]) => {
      if (cancelled) return;
      setOrders(items);
      if (profile) {
        setShop({
          orders: profile.stats.totalOrders,
          delivered: profile.stats.completedDelivered,
          spent: profile.stats.totalSpent ?? 0,
        });
      } else {
        const others = items.filter((order) => order.status !== 'incomplete');
        const includeCurrent = currentStatus != null && currentStatus !== 'incomplete';
        const deliveredOthers = others.filter((order) => DELIVERED.has(order.status)).length;
        const spentOthers = others
          .filter((order) => DELIVERED.has(order.status))
          .reduce((sum, order) => sum + order.amount, 0);
        setShop({
          orders: others.length + (includeCurrent ? 1 : 0),
          delivered: deliveredOthers + (includeCurrent && DELIVERED.has(currentStatus) ? 1 : 0),
          spent: spentOthers + (includeCurrent && DELIVERED.has(currentStatus) ? currentAmount : 0),
        });
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [phone, currentOrderId, currentStatus, currentAmount]);

  const isCurrent = (order: { id: string; orderNumber: string }) =>
    order.id === currentOrderId || order.orderNumber === currentOrderNumber;
  const current = orders.find(isCurrent);
  const historyOrders = [
    ...(current ? [current] : []),
    ...orders.filter((order) => !isCurrent(order) && order.status !== 'incomplete'),
  ];

  return (
    <Card className={cn('gap-0 py-0 shadow-none', className)}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="flex items-center gap-2 text-sm">
          <History className="size-4 text-primary" />
          Customer history
        </CardTitle>
      </CardHeader>
      <CardContent className={cn('space-y-3', ORDER_SECTION_BODY_CLASS)}>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-8 animate-pulse rounded-md bg-muted/60" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-md border bg-muted/30 p-2">
                <p className="font-semibold tabular-nums">{shop.orders}</p>
                <p className="text-muted-foreground">Orders</p>
              </div>
              <div className="rounded-md border bg-muted/30 p-2">
                <p className="font-semibold tabular-nums text-primary">{shop.delivered}</p>
                <p className="text-muted-foreground">Delivered</p>
              </div>
              <div className="rounded-md border bg-muted/30 p-2">
                <p className="font-semibold tabular-nums">{formatCurrency(shop.spent)}</p>
                <p className="text-muted-foreground">Lifetime</p>
              </div>
            </div>
            {historyOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders on this phone.</p>
            ) : (
              <ul className="max-h-48 space-y-1.5 overflow-y-auto">
                {historyOrders.slice(0, 8).map((item) => {
                  const open = isCurrent(item);
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/dashboard/orders/${item.orderNumber}`}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-sm transition-colors hover:bg-muted/40',
                          open && 'border-primary/40 bg-primary/5',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <StatusBadge status={item.status} kind="order" />
                          <span className="truncate font-medium">{item.orderNumber}</span>
                          {open ? (
                            <span className="shrink-0 text-[10px] text-muted-foreground">This order</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {formatCurrency(item.amount)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
