import type {
  BulkActionResult,
  CourierLiveTracking,
  CreateOrderPayload,
  DuplicateCheckQuery,
  DuplicateCheckResult,
  OrgRoutingConfig,
  OrderAgentSummary,
  OrderAgentSummaryGroupBy,
  OrderBulkActionPayload,
  OrderCourierTracking,
  OrderCustomerLookup,
  OrderDetail,
  OrderFormOptionsResponse,
  OrderListFilters,
  OrderListQuery,
  OrderListResponse,
  OrderListRow,
  OrderListRowResponse,
  OrderStatusTransitionShortcutsResponse,
  OrderTimelinePage,
  RecordOrderActivityPayload,
  ReturnOrderLinesPayload,
  UpdateOrderPayload,
} from '@laam/types';

import {
  bulkUpdateMockOrders,
  bulkSetFollowUp,
  checkMockDuplicate,
  createMockOrder,
  filterMockOrderRows,
  filterMockOrders,
  getMockOrderById,
  getOrdersByPhone,
  orderDetailToListRow,
  quickSearchMockOrders,
  updateMockOrder,
  updateMockOrderNote,
} from '@/features/orders/data/mock-orders';
import { buildMockCourierTracking } from '@/features/orders/data/mock-courier-tracking';

export type ScanLookupOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  status: string;
  deleted: boolean;
};

export type ScanLookupResult = {
  orders: ScanLookupOrder[];
};

export type OrdersApi = {
  listOrders: (query: OrderListQuery) => Promise<OrderListResponse>;
  listOrderRows: (query: OrderListQuery) => Promise<OrderListRowResponse>;
  /** Per-agent breakdown of the orders the list filters select. */
  getAgentSummary: (
    filters: OrderListFilters,
    groupBy: OrderAgentSummaryGroupBy,
  ) => Promise<OrderAgentSummary>;
  getOrder: (orderNumber: string) => Promise<OrderDetail | null>;
  scanLookup: (code: string) => Promise<ScanLookupResult>;
  createOrder: (payload: CreateOrderPayload) => Promise<OrderDetail>;
  updateOrder: (id: string, patch: UpdateOrderPayload) => Promise<OrderDetail>;
  checkDuplicate: (query: DuplicateCheckQuery) => Promise<DuplicateCheckResult>;
  bulkAction: (payload: OrderBulkActionPayload) => Promise<BulkActionResult>;
  bulkSetFollowUp: (
    orderIds: string[],
    followUpDate: string,
    statusReason: string,
  ) => Promise<BulkActionResult>;
  getCourierTracking: (orderId: string) => Promise<OrderCourierTracking>;
  getCourierLiveTracking: (orderId: string) => Promise<CourierLiveTracking>;
  updateOrderNote: (orderId: string, note: string) => Promise<void>;
  getOrdersByPhone: (
    phone: string,
    excludeOrderId?: string,
  ) => Promise<OrderDetail[]>;
  quickSearchOrders: (query: string, limit?: number) => Promise<OrderListRow[]>;
  /** Personal frequent to-statuses from a given from-status (Activity history). */
  getStatusTransitionShortcuts: (
    fromStatus: string,
    limit?: number,
  ) => Promise<OrderStatusTransitionShortcutsResponse>;
  getFormOptions: () => Promise<OrderFormOptionsResponse>;
  setCustomerCreateSource: (
    value: string,
  ) => Promise<{ customerCreateSource: string }>;
  getRoutingConfig: () => Promise<OrgRoutingConfig>;
  updateRoutingConfig: (
    patch: Partial<OrgRoutingConfig>,
  ) => Promise<OrgRoutingConfig>;
  lookupCustomer: (phone: string) => Promise<OrderCustomerLookup | null>;
  deleteOrder: (id: string) => Promise<void>;
  cancelCourier: (id: string, reason?: string) => Promise<OrderDetail>;
  unlinkCourier: (
    id: string,
    opts?: { confirmRemoteCancelled?: boolean },
  ) => Promise<OrderDetail>;
  returnLines: (
    id: string,
    payload: ReturnOrderLinesPayload,
  ) => Promise<OrderDetail>;
  recordActivity: (
    id: string,
    payload: RecordOrderActivityPayload,
  ) => Promise<OrderDetail>;
  /** Older Activity pages (newest-first). Pass `before` from previous page. */
  listActivities: (
    id: string,
    opts?: { before?: string; limit?: number },
  ) => Promise<OrderTimelinePage>;
};

export function createMockOrdersApi(): OrdersApi {
  return {
    async listOrders(query) {
      await delay(100);
      return filterMockOrders(query);
    },
    async listOrderRows(query) {
      await delay(100);
      return filterMockOrderRows(query);
    },
    async getAgentSummary() {
      throw new Error('Agent summary needs live data (API mode).');
    },
    async getOrder(orderNumber) {
      await delay(80);
      return getMockOrderById(orderNumber) ?? null;
    },
    async scanLookup(code) {
      await delay(80);
      const trimmed = code.trim().replace(/^#/, '');
      const byNumber = getMockOrderById(trimmed);
      const rows = byNumber ? [byNumber] : getOrdersByPhone(trimmed);
      return {
        orders: rows.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          status: order.status,
          deleted: false,
        })),
      };
    },
    async createOrder(payload) {
      await delay(200);
      return createMockOrder(payload);
    },
    async updateOrder(id, patch) {
      await delay(150);
      const updated = updateMockOrder(id, patch);
      if (!updated) {
        throw new Error('Order not found');
      }
      return updated;
    },
    async checkDuplicate(query) {
      await delay(100);
      return checkMockDuplicate(query);
    },
    async bulkAction(payload) {
      await delay(250);
      return bulkUpdateMockOrders(payload);
    },
    async bulkSetFollowUp(orderIds, followUpDate, statusReason) {
      await delay(200);
      return bulkSetFollowUp(orderIds, followUpDate, statusReason);
    },
    async getCourierTracking(orderId) {
      await delay(80);
      return buildMockCourierTracking(orderId);
    },
    async getCourierLiveTracking() {
      throw new Error('Live courier tracking is available in API mode only');
    },
    async updateOrderNote(orderId, note) {
      await delay(100);
      updateMockOrderNote(orderId, note);
    },
    async getOrdersByPhone(phone, excludeOrderId) {
      await delay(80);
      return getOrdersByPhone(phone, excludeOrderId);
    },
    async quickSearchOrders(query, limit = 8) {
      await delay(100);
      return quickSearchMockOrders(query, limit).map((order, index) =>
        orderDetailToListRow(order, index + 1),
      );
    },
    async getStatusTransitionShortcuts(fromStatus) {
      await delay(40);
      return { fromStatus: fromStatus.trim().toLowerCase(), items: [] };
    },
    async getFormOptions() {
      await delay(50);
      const {
        DEFAULT_COURIER_NOTE,
        MOCK_DISTRICTS,
        MOCK_ORDER_STATUSES,
        MOCK_ORDER_TAGS,
        MOCK_PAYMENT_METHODS,
        MOCK_SOURCES,
      } = await import('@/features/orders/data/mock-create-order');
      return {
        statuses: MOCK_ORDER_STATUSES,
        paymentMethods: MOCK_PAYMENT_METHODS,
        sources: MOCK_SOURCES,
        districts: MOCK_DISTRICTS.map((d) => ({ value: d, label: d })),
        orderTags: MOCK_ORDER_TAGS.map((t) => ({ value: t, label: t })),
        customerTags: MOCK_ORDER_TAGS.map((t) => ({ value: t, label: t })),
        cancelReasons: [
          { value: 'customer_cancelled', label: 'Customer cancelled' },
          { value: 'other', label: 'Other' },
        ],
        holdReasons: [
          { value: 'customer_unreachable', label: 'Customer not reachable' },
          { value: 'other', label: 'Other' },
        ],
        pathaoCities: [
          { value: 'Dhaka', label: 'Dhaka' },
          { value: 'Chittagong', label: 'Chittagong' },
        ],
        pathaoZones: [
          { value: 'Gulshan', label: 'Gulshan' },
          { value: 'Mirpur', label: 'Mirpur' },
        ],
        defaultCourierNote: DEFAULT_COURIER_NOTE,
        defaultShipping: 0,
        customerCreateSource: '',
      };
    },
    async setCustomerCreateSource(value) {
      await delay(50);
      return { customerCreateSource: value };
    },
    async getRoutingConfig() {
      await delay(50);
      return {
        orderRouting: { mode: 'auto_split' as const, teamIds: [], disabledUserIds: [] },
        courierRouting: { mode: 'auto_split' as const, teamIds: [], disabledUserIds: [] },
      };
    },
    async updateRoutingConfig(patch) {
      await delay(50);
      return {
        orderRouting: {
          mode: patch.orderRouting?.mode ?? 'auto_split',
          teamIds: patch.orderRouting?.teamIds ?? [],
          disabledUserIds: patch.orderRouting?.disabledUserIds ?? [],
          assigneeUserId: patch.orderRouting?.assigneeUserId,
        },
        courierRouting: {
          mode: patch.courierRouting?.mode ?? 'auto_split',
          teamIds: patch.courierRouting?.teamIds ?? [],
          disabledUserIds: patch.courierRouting?.disabledUserIds ?? [],
          assigneeUserId: patch.courierRouting?.assigneeUserId,
        },
      };
    },
    async lookupCustomer(phone) {
      await delay(50);
      const { lookupCustomerByMobile } = await import(
        '@/features/orders/data/mock-create-order'
      );
      const profile = lookupCustomerByMobile(phone);
      if (!profile) return null;
      return {
        mobile: profile.mobile,
        name: profile.name,
        email: profile.email,
        address: profile.address,
        district: profile.district,
        orderSource: profile.orderSource,
        customerTag: profile.customerTag,
        stats: profile.stats,
      };
    },
    async deleteOrder(id) {
      await delay(120);
      const store = await import('@/features/orders/data/mock-orders');
      const index = store.mockOrderStore.findIndex(
        (order) => order.id === id || order.orderNumber === id,
      );
      if (index >= 0) store.mockOrderStore.splice(index, 1);
    },
    async cancelCourier(id) {
      await delay(120);
      const store = await import('@/features/orders/data/mock-orders');
      const order = store.getMockOrderById(id);
      if (!order) throw new Error('Order not found');
      if (!order.courierConsignmentId)
        throw new Error('No courier booking to cancel');
      const index = store.mockOrderStore.findIndex((o) => o.id === order.id);
      if (index < 0) throw new Error('Order not found');
      store.mockOrderStore[index] = {
        ...order,
        status: order.status === 'in_courier' ? 'confirmed' : order.status,
        courierProvider: undefined,
        courierConsignmentId: undefined,
        courierTrackingCode: undefined,
        courierStatus: undefined,
        courierStatusSlug: undefined,
      };
      return store.mockOrderStore[index];
    },
    async unlinkCourier(id, _opts) {
      return this.cancelCourier(id);
    },
    async returnLines(id, payload) {
      await delay(120);
      const order = getMockOrderById(id);
      if (!order) throw new Error('Order not found');
      const nextLines = order.lineItems.map((line) => {
        const add =
          payload.lines.find((l) => l.lineItemId === line.id)?.quantity ?? 0;
        const returnedQuantity = Math.min(
          line.quantity,
          (line.returnedQuantity ?? 0) + add,
        );
        return { ...line, returnedQuantity };
      });
      const allReturned = nextLines.every(
        (l) => (l.returnedQuantity ?? 0) >= l.quantity,
      );
      return (
        updateMockOrder(order.id, {
          status: allReturned ? 'returned' : 'pending_return',
        }) ?? order
      );
    },
    async recordActivity(id, payload) {
      await delay(80);
      const order = getMockOrderById(id);
      if (!order) throw new Error('Order not found');
      const labels: Record<RecordOrderActivityPayload['action'], string> = {
        whatsapp_opened: 'WhatsApp opened',
        phone_copied: 'Phone copied',
        print_invoice: 'Invoice printed',
        print_packing: 'Packing slip printed',
        print_barcode: 'Barcode printed',
      };
      // Demo mode: return updated timeline without mutating shared store helpers.
      return {
        ...order,
        timeline: [
          ...order.timeline,
          {
            id: `${order.id}-act-${Date.now()}`,
            type: 'note',
            label: labels[payload.action],
            description: payload.description,
            timestamp: new Date().toISOString(),
            actorName: 'You',
          },
        ],
      };
    },
    async listActivities(id, opts) {
      await delay(80);
      const order = getMockOrderById(id);
      if (!order) throw new Error('Order not found');
      const limit = opts?.limit ?? 5;
      const sorted = [...order.timeline].sort(
        (a, b) => +new Date(b.timestamp) - +new Date(a.timestamp),
      );
      const start = opts?.before
        ? sorted.findIndex((e) => e.timestamp === opts.before) + 1
        : 0;
      const from = start > 0 ? start : opts?.before ? sorted.length : 0;
      const page = sorted.slice(from, from + limit);
      const hasMore = from + limit < sorted.length;
      return {
        items: page,
        hasMore,
        nextBefore: hasMore ? page[page.length - 1]?.timestamp : undefined,
      };
    },
  };
}

export function createHttpOrdersApi(): OrdersApi {
  function listParams(query: Record<string, unknown>): URLSearchParams {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        params.set(key, String(value));
      }
    }
    if (!params.has('tz')) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) params.set('tz', tz);
    }
    return params;
  }

  async function fetchList(
    query: OrderListQuery,
  ): Promise<OrderListRowResponse> {
    const { apiRequest } = await import('@/lib/api/client');
    const { crmEndpoints } = await import('@/lib/api/endpoints');
    const params = listParams(query);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const response = await apiRequest<OrderListResponse>(
      `${crmEndpoints.orders}${suffix}`,
    );
    return {
      ...response,
      items: response.items.map((item) => {
        const paid = item.paidAmount ?? 0;
        const discount = item.discount ?? 0;
        const subtotal = item.subtotal ?? item.amount;
        return {
          ...item,
          hasNote: item.hasNote ?? false,
          products: item.products ?? [],
          shippingAddress: item.shippingAddress || item.shippingArea,
          subtotal,
          discount,
          paid,
          due: Math.max(0, item.amount - paid),
        };
      }),
    };
  }

  return {
    async listOrders(query) {
      return fetchList(query);
    },
    async listOrderRows(query) {
      return fetchList(query);
    },
    async getAgentSummary(filters, groupBy) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = listParams({ ...filters, groupBy });
      return apiRequest<OrderAgentSummary>(
        `${crmEndpoints.orders}/meta/agent-summary?${params.toString()}`,
      );
    },
    async getOrder(orderNumber) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      try {
        return await apiRequest<OrderDetail>(
          `${crmEndpoints.orders}/${orderNumber}`,
        );
      } catch {
        return null;
      }
    },
    async scanLookup(code) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams({ code });
      return apiRequest<ScanLookupResult>(
        `${crmEndpoints.orders}/scan-lookup?${params.toString()}`,
      );
    },
    async createOrder(payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(crmEndpoints.orders, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async updateOrder(id, patch) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(`${crmEndpoints.orders}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },
    async checkDuplicate(query) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams({ phone: query.phone });
      if (query.windowHours)
        params.set('windowHours', String(query.windowHours));
      if (query.productIds?.length)
        params.set('productIds', query.productIds.join(','));
      return apiRequest<DuplicateCheckResult>(
        `${crmEndpoints.orders}/check-duplicate?${params}`,
      );
    },
    async bulkAction(payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<BulkActionResult>(`${crmEndpoints.orders}/bulk`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async bulkSetFollowUp(orderIds, followUpDate, statusReason) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<BulkActionResult>(
        `${crmEndpoints.orders}/bulk/follow-up`,
        {
          method: 'POST',
          body: JSON.stringify({ orderIds, followUpDate, statusReason }),
        },
      );
    },
    async getCourierTracking(orderId) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderCourierTracking>(
        `${crmEndpoints.orders}/${orderId}/courier`,
      );
    },
    async getCourierLiveTracking(orderId) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<CourierLiveTracking>(
        `${crmEndpoints.orders}/${encodeURIComponent(orderId)}/courier/live`,
      );
    },
    async updateOrderNote(orderId, note) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      await apiRequest(`${crmEndpoints.orders}/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: note }),
      });
    },
    async getOrdersByPhone(phone, excludeOrderId) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams({ phone });
      if (excludeOrderId) params.set('exclude', excludeOrderId);
      return apiRequest<OrderDetail[]>(
        `${crmEndpoints.orders}/by-phone?${params}`,
      );
    },
    async quickSearchOrders(query, limit = 8) {
      const response = await fetchList({
        search: query,
        page: 1,
        pageSize: limit,
      });
      return response.items;
    },
    async getStatusTransitionShortcuts(fromStatus, limit = 6) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams({
        fromStatus: fromStatus.trim().toLowerCase(),
      });
      if (limit) params.set('limit', String(limit));
      return apiRequest<OrderStatusTransitionShortcutsResponse>(
        `${crmEndpoints.orders}/meta/status-transition-shortcuts?${params}`,
        { timeoutMs: 12_000 },
      );
    },
    async getFormOptions() {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderFormOptionsResponse>(
        `${crmEndpoints.orders}/meta/form-options`,
      );
    },
    async setCustomerCreateSource(value: string) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<{ customerCreateSource: string }>(
        `${crmEndpoints.orders}/meta/customer-create-source`,
        {
          method: 'PATCH',
          body: JSON.stringify({ value }),
        },
      );
    },
    async getRoutingConfig() {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrgRoutingConfig>(
        `${crmEndpoints.orders}/meta/routing-config`,
      );
    },
    async updateRoutingConfig(patch) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrgRoutingConfig>(
        `${crmEndpoints.orders}/meta/routing-config`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        },
      );
    },
    async lookupCustomer(phone) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams({ phone });
      return apiRequest<OrderCustomerLookup | null>(
        `${crmEndpoints.orders}/meta/customer-lookup?${params}`,
      );
    },
    async deleteOrder(id) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      await apiRequest(`${crmEndpoints.orders}/${id}`, { method: 'DELETE' });
    },
    async cancelCourier(id, reason) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(
        `${crmEndpoints.orders}/${encodeURIComponent(id)}/courier/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: reason || 'Cancelled from CRM' }),
        },
      );
    },
    async unlinkCourier(id, opts) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(
        `${crmEndpoints.orders}/${encodeURIComponent(id)}/courier/unlink`,
        {
          method: 'POST',
          body: JSON.stringify({
            confirmRemoteCancelled: Boolean(opts?.confirmRemoteCancelled),
          }),
        },
      );
    },
    async returnLines(id, payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(
        `${crmEndpoints.orders}/${id}/return-lines`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    },
    async recordActivity(id, payload) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      return apiRequest<OrderDetail>(
        `${crmEndpoints.orders}/${encodeURIComponent(id)}/activities`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    },
    async listActivities(id, opts) {
      const { apiRequest } = await import('@/lib/api/client');
      const { crmEndpoints } = await import('@/lib/api/endpoints');
      const params = new URLSearchParams();
      if (opts?.before) params.set('before', opts.before);
      if (opts?.limit) params.set('limit', String(opts.limit));
      const qs = params.toString();
      return apiRequest<OrderTimelinePage>(
        `${crmEndpoints.orders}/${encodeURIComponent(id)}/activities${qs ? `?${qs}` : ''}`,
      );
    },
  };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const ordersApi =
  process.env.NEXT_PUBLIC_USE_API === 'true'
    ? createHttpOrdersApi()
    : createMockOrdersApi();
