'use client';

import * as React from 'react';
import type {
  BulkActionResult,
  CreateOrderPayload,
  DuplicateCheckResult,
  OrderBulkActionPayload,
  OrderDetail,
  UpdateOrderPayload,
} from '@laam/types';
import {
  hasUsableDistrict,
  isInboundEcommerceOrder,
  isPendingLikeStatus,
} from '@laam/types';
import { toast } from 'sonner';

import {
  assertBulkItem,
  useBulkProgress,
} from '@/components/bulk-progress/bulk-progress-provider';
import { ordersApi } from '@/features/orders/api/orders-api';
import { invalidateOrderQueryCaches } from '@/features/orders/data/order-query-cache';
import { requestOrderNavCountsRefresh } from '@/features/orders/data/order-status-counts-store';

function orderBulkTitle(action: string) {
  switch (action) {
    case 'status_change':
      return 'Changing status';
    case 'transfer_employee':
      return 'Transferring orders';
    case 'courier_submit':
      return 'Booking courier';
    case 'courier_cancel':
      return 'Cancelling courier';
    case 'courier_unlink':
      return 'Unlinking courier';
    case 'update_courier_status':
      return 'Updating courier status';
    case 'delete':
      return 'Moving to recycle bin';
    default:
      return 'Updating orders';
  }
}

function afterOrderMutation() {
  invalidateOrderQueryCaches();
  requestOrderNavCountsRefresh();
}

export function useOrderMutations() {
  const [isLoading, setIsLoading] = React.useState(false);
  const { run } = useBulkProgress();

  const createOrder = React.useCallback(async (payload: CreateOrderPayload) => {
    setIsLoading(true);
    try {
      const order = await ordersApi.createOrder(payload);
      toast.success(`Order ${order.orderNumber} created`);
      afterOrderMutation();
      return order;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create order');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateOrder = React.useCallback(async (id: string, patch: UpdateOrderPayload) => {
    setIsLoading(true);
    try {
      const order = await ordersApi.updateOrder(id, patch);
      toast.success('Order updated');
      afterOrderMutation();
      return order;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update order');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const checkDuplicate = React.useCallback(
    async (phone: string, productIds?: string[]): Promise<DuplicateCheckResult> => {
      return ordersApi.checkDuplicate({ phone, productIds, windowHours: 72 });
    },
    [],
  );

  const bulkAction = React.useCallback(async (payload: OrderBulkActionPayload) => {
    const ids = [...new Set(payload.orderIds.map((id) => id.trim()).filter(Boolean))];
    setIsLoading(true);
    try {
      if (ids.length > 1) {
        const progress = await run({
          title: orderBulkTitle(payload.action),
          items: ids,
          work: (id) => assertBulkItem(ordersApi.bulkAction({ ...payload, orderIds: [id] })),
        });
        afterOrderMutation();
        return {
          successCount: progress.successCount,
          failedCount: progress.failedCount,
          message: progress.summary,
        } satisfies BulkActionResult;
      }
      const result: BulkActionResult = await ordersApi.bulkAction({ ...payload, orderIds: ids });
      const msg = result.message ?? `Updated ${result.successCount} order(s)`;
      if (result.failedCount > 0) {
        toast.warning(msg);
      } else {
        toast.success(msg);
      }
      afterOrderMutation();
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk action failed');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [run]);

  const bulkSetFollowUp = React.useCallback(async (orderIds: string[], followUpDate: string) => {
    const ids = [...new Set(orderIds.map((id) => id.trim()).filter(Boolean))];
    setIsLoading(true);
    try {
      if (ids.length > 1) {
        const progress = await run({
          title: 'Setting follow-up',
          items: ids,
          work: (id) => assertBulkItem(ordersApi.bulkSetFollowUp([id], followUpDate)),
        });
        afterOrderMutation();
        return {
          successCount: progress.successCount,
          failedCount: progress.failedCount,
          message: progress.summary,
        } satisfies BulkActionResult;
      }
      const result: BulkActionResult = await ordersApi.bulkSetFollowUp(ids, followUpDate);
      toast.success(result.message ?? `Follow-up set for ${result.successCount} order(s)`);
      afterOrderMutation();
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to set follow-up');
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [run]);

  const updateNote = React.useCallback(async (orderId: string, note: string) => {
    await ordersApi.updateOrderNote(orderId, note);
    invalidateOrderQueryCaches();
    toast.success('Note saved');
  }, []);

  return { isLoading, createOrder, updateOrder, checkDuplicate, bulkAction, bulkSetFollowUp, updateNote };
}

export function useOrderDetailMutations(order: OrderDetail | null, onUpdated?: (order: OrderDetail) => void) {
  const { updateOrder, isLoading } = useOrderMutations();

  const confirmOrder = React.useCallback(async () => {
    if (!order) return;
    // Confirm does not cut stock — FG decreases only when sent to courier.
    const updated = await updateOrder(order.id, {
      status: 'confirmed',
      ...(order.fulfillmentWarehouseId
        ? { fulfillmentWarehouseId: order.fulfillmentWarehouseId }
        : {}),
    });
    onUpdated?.(updated);
  }, [order, onUpdated, updateOrder]);

  const cancelOrder = React.useCallback(async () => {
    if (!order) return;
    const updated = await updateOrder(order.id, { status: 'cancelled' });
    onUpdated?.(updated);
  }, [order, onUpdated, updateOrder]);

  const deleteOrder = React.useCallback(async () => {
    if (!order) return;
    await ordersApi.deleteOrder(order.id);
    afterOrderMutation();
  }, [order]);

  const changeStatus = React.useCallback(
    async (status: string, fulfillmentWarehouseId?: string, followUpDate?: string) => {
      if (!order) return;
      if (
        isPendingLikeStatus(order.status) &&
        !isPendingLikeStatus(status) &&
        !isInboundEcommerceOrder({
          source: order.source,
          websiteStoreId: order.websiteStoreId,
        }) &&
        !hasUsableDistrict(order.district, order.shippingArea)
      ) {
        toast.error(
          'District is required before leaving Pending. Set District on the order, then change status.',
        );
        throw new Error('District is required before leaving Pending');
      }
      const updated = await updateOrder(order.id, {
        status: status as OrderDetail['status'],
        ...(followUpDate ? { followUpDate } : {}),
        ...(fulfillmentWarehouseId
          ? { fulfillmentWarehouseId }
          : order.fulfillmentWarehouseId
            ? { fulfillmentWarehouseId: order.fulfillmentWarehouseId }
            : {}),
      });
      onUpdated?.(updated);
    },
    [order, onUpdated, updateOrder],
  );

  return { isLoading, confirmOrder, cancelOrder, deleteOrder, changeStatus, updateOrder };
}
