import type {
  CourierFloor,
  CourierOverview,
  CourierReadyListQuery,
  CourierReadyListResponse,
} from '@laam/types';

import {
  getCourierOverview,
  listReadyToSubmitMock,
  queueOrderForCourier,
} from '@/features/courier/data/mock-courier';
import { getOrderStore, updateMockOrder } from '@/features/orders/data/mock-orders';
import { onCourierSubmitted } from '@/features/ops-spine/domain-events';
import { apiRequest } from '@/lib/api/client';

export type CourierSubmitResult = {
  submitted: number;
  failed?: number;
  message?: string;
};

export type CourierApi = {
  getOverview: () => Promise<CourierOverview>;
  getFloor: (init?: RequestInit) => Promise<CourierFloor>;
  listReady: (query?: CourierReadyListQuery) => Promise<CourierReadyListResponse>;
  submitOrders: (orderIds: string[], provider: string) => Promise<CourierSubmitResult>;
  markInboxRead: (eventId: string) => Promise<void>;
  settleCod: (orderId: string) => Promise<void>;
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createMockCourierApi(): CourierApi {
  return {
    async getOverview() {
      await delay(100);
      return getCourierOverview();
    },
    async getFloor() {
      await delay(80);
      const overview = getCourierOverview();
      return {
        readyCount: overview.stats.readyCount ?? 0,
        submittedToday: overview.stats.submittedToday,
        inTransit: overview.stats.inTransit,
        deliveredToday: overview.stats.deliveredToday,
        failedToday: overview.stats.failedToday,
      };
    },
    async listReady(query) {
      await delay(80);
      return listReadyToSubmitMock(query);
    },
    async submitOrders(orderIds, provider) {
      await delay(200);
      const store = getOrderStore();
      for (const id of orderIds) {
        const order = store.find((o) => o.id === id || o.orderNumber === id);
        if (order) {
          queueOrderForCourier({
            orderId: order.id,
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            district: order.shippingArea,
            amountBdt: order.amount,
            status: 'ready',
          });
        }
      }
      onCourierSubmitted(orderIds, provider);
      for (const id of orderIds) {
        updateMockOrder(id, { status: 'in_courier' });
      }
      return { submitted: orderIds.length, failed: 0, message: `Booked ${orderIds.length}` };
    },
    async markInboxRead() {
      await delay(50);
    },
    async settleCod(orderId) {
      await delay(50);
      updateMockOrder(orderId, { paymentStatus: 'paid' });
    },
  };
}

export function createHttpCourierApi(): CourierApi {
  return {
    getOverview: () => apiRequest<CourierOverview>('/crm/courier/overview'),
    getFloor: (init) => apiRequest<CourierFloor>('/crm/courier/floor', init),
    listReady: (query = {}) => {
      const params = new URLSearchParams();
      if (query.page) params.set('page', String(query.page));
      if (query.pageSize) params.set('pageSize', String(query.pageSize));
      if (query.search?.trim()) params.set('search', query.search.trim());
      const qs = params.toString();
      return apiRequest<CourierReadyListResponse>(
        `/crm/courier/ready${qs ? `?${qs}` : ''}`,
      );
    },
    submitOrders: (orderIds, provider) =>
      apiRequest<CourierSubmitResult>('/crm/courier/submit', {
        method: 'POST',
        body: JSON.stringify({ orderIds, provider }),
      }),
    markInboxRead: (eventId) =>
      apiRequest(`/crm/courier/inbox/${encodeURIComponent(eventId)}/read`, {
        method: 'POST',
      }),
    settleCod: (orderId) =>
      apiRequest('/crm/courier/settle-cod', {
        method: 'POST',
        body: JSON.stringify({ orderId }),
      }),
  };
}

const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';
export const courierApi = useHttpApi ? createHttpCourierApi() : createMockCourierApi();
