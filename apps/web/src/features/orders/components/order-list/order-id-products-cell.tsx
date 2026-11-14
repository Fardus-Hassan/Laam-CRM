'use client';

import type { OrderListProductPreview } from '@laam/types';

import { DataTableProductList } from '@/components/data-table/cells';
import { useOrderViewers } from '@/features/orders/hooks/use-order-presence-map';

/** ID + products with live soft-lock when someone has the order open. */
export function OrderIdProductsCell({
  orderId,
  orderNumber,
  products,
  courierLocked,
}: {
  orderId: string;
  orderNumber: string;
  products: OrderListProductPreview[];
  courierLocked: boolean;
}) {
  const viewers = useOrderViewers(orderId);
  return (
    <DataTableProductList
      orderNumber={orderNumber}
      orderHref={`/dashboard/orders/${orderNumber}`}
      products={products}
      maxItems={2}
      compact
      locked={courierLocked}
      viewingBy={viewers.map((v) => v.name)}
    />
  );
}
