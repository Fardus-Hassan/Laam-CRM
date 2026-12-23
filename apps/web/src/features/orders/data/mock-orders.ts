import {
  buildOrderSalesSummaryFromListSummary,
  type BulkActionResult,
  type CreateOrderPayload,
  type DuplicateCheckQuery,
  type DuplicateCheckResult,
  type OrderBulkActionPayload,
  type OrderDetail,
  type OrderListItem,
  type OrderListQuery,
  type OrderListResponse,
  type OrderListRow,
  type OrderListRowResponse,
  type OrderSalesSummary,
  type OrderTimelineEvent,
  type UpdateOrderPayload,
} from '@laam/types';

import { MOCK_PRODUCTS } from '@/features/orders/data/mock-products';
import { ORDER_SOURCE_LABELS } from '@/features/orders/config/order-status';
import { getStatusConfigBySlug } from '@/features/orders/data/mock-status-config';
import { isFollowUpDue } from '@/features/orders/lib/order-age';
import { parseClockMinutes } from '@/lib/clock-time';
import {
  calcOrderPaymentTotals,
  registerOrderPaidAmount,
  seedOrderPaidAmount,
} from '@/features/orders/lib/order-payment-totals';

function orderMatchesSearch(order: OrderDetail, rawSearch: string): boolean {
  const search = rawSearch.trim().toLowerCase();
  if (!search) {
    return true;
  }

  const statusLabel = getStatusConfigBySlug(order.status)?.label ?? order.status;
  const sourceLabel = ORDER_SOURCE_LABELS[order.source] ?? order.source;
  const productText = order.lineItems
    .map((line) => `${line.productName} ${line.sku ?? ''}`)
    .join(' ');

  const haystack = [
    order.id,
    order.orderNumber,
    order.customerName,
    order.customerPhone,
    order.shippingArea,
    order.shippingAddress,
    order.assignedAgentName,
    order.status,
    statusLabel,
    order.source,
    sourceLabel,
    productText,
    String(order.amount),
    order.notes,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(search);
}

const AGENTS = ['Sakib Ahmed (sakib@laamcrm.com)', 'Mitu Rahman (mitu@laamcrm.com)', 'Imran Hossain (imran@laamcrm.com)', 'Tania Sultana (tania@laamcrm.com)', 'Arif Mahmud (arif@laamcrm.com)'];
const AREAS = ['Gulshan', 'Banani', 'Dhanmondi', 'Mirpur', 'Uttara', 'Mohammadpur', 'Bashundhara'];

function buildOrder(
  index: number,
  overrides: Partial<OrderListItem> & Pick<OrderListItem, 'status' | 'customerName'>,
): OrderDetail {
  const orderNumber = `ORD-${1000 + index}`;
  const itemsCount = 1 + (index % 4);
  const subtotal = 2500 + index * 750;
  const deliveryCharge = index % 3 === 0 ? 0 : 120;
  const discount = index % 5 === 0 ? 200 : 0;
  const amount = subtotal + deliveryCharge - discount;
  const source = (
    ['facebook', 'campaign', 'website', 'landing_page', 'call', 'ecommerce'] as const
  )[index % 6];
  const paymentStatus = (['cod', 'paid', 'partial'] as const)[index % 3];
  const createdDay = 28 - (index % 14);

  const base: OrderListItem = {
    id: `order-${index}`,
    orderNumber,
    status: overrides.status,
    customerName: overrides.customerName,
    customerPhone: overrides.customerPhone ?? `01${String(700000000 + index).slice(0, 9)}`,
    source: overrides.source ?? source,
    itemsCount: overrides.itemsCount ?? itemsCount,
    amount: overrides.amount ?? amount,
    paymentStatus: overrides.paymentStatus ?? paymentStatus,
    assignedAgentName: overrides.assignedAgentName ?? AGENTS[index % AGENTS.length],
    shippingArea: overrides.shippingArea ?? AREAS[index % AREAS.length],
    createdAt:
      overrides.createdAt ??
      `2024-05-${String(createdDay).padStart(2, '0')}T10:${String(index % 60).padStart(2, '0')}:00.000Z`,
    courierSubmitFailed: overrides.courierSubmitFailed,
    courierSubmitError: overrides.courierSubmitError,
    courierProvider: overrides.courierProvider,
    courierStatus: overrides.courierStatus,
    courierStatusSlug: overrides.courierStatusSlug,
    courierConsignmentId: overrides.courierConsignmentId,
  };

  const lineItems = Array.from({ length: base.itemsCount }, (_, itemIndex) => {
    const quantity = 1 + (itemIndex % 2);
    const unitPrice = Math.round(subtotal / base.itemsCount / quantity);

    return {
      id: `${base.id}-line-${itemIndex}`,
      productName: [
        'Khejur (Dates) 500g',
        'Modhu (Honey) 350ml',
        'Modhu + Khejur Combo',
        'Ramadan Gift Box',
      ][itemIndex % 4],
      sku: `SKU-${100 + itemIndex}`,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
    };
  });

  const timeline: OrderTimelineEvent[] = [
    {
      id: `${base.id}-t1`,
      type: 'created',
      label: 'Order created',
      description: `Inbound via ${base.source}`,
      timestamp: base.createdAt,
      actorName: base.assignedAgentName,
    },
  ];

  if (['confirmed', 'delivered', 'hold'].includes(base.status)) {
    timeline.push({
      id: `${base.id}-t2`,
      type: 'confirmed',
      label: 'Order confirmed',
      timestamp: base.createdAt,
      actorName: base.assignedAgentName,
    });
  }

  if (base.status === 'hold') {
    timeline.push({
      id: `${base.id}-t3`,
      type: 'hold',
      label: 'Placed on hold',
      description: 'Customer requested callback',
      timestamp: base.createdAt,
      actorName: base.assignedAgentName,
    });
  }

  if (base.status === 'cancelled') {
    timeline.push({
      id: `${base.id}-t4`,
      type: 'cancelled',
      label: 'Order cancelled',
      description: 'Customer changed mind',
      timestamp: base.createdAt,
      actorName: base.assignedAgentName,
    });
  }

  if (base.status === 'delivered') {
    timeline.push({
      id: `${base.id}-t5`,
      type: 'delivered',
      label: 'Delivered',
      description: 'Handed to customer',
      timestamp: base.createdAt,
      actorName: 'Courier',
    });
  }

  return finalizeMockOrder(
    {
      ...base,
      customerEmail: `${base.customerName.split(' ')[0].toLowerCase()}@email.com`,
      shippingAddress: `House ${index + 2}, Road ${index % 12}, ${base.shippingArea}, Dhaka`,
      deliveryCharge,
      discount,
      subtotal,
      lineItems,
      timeline,
      notes: index % 4 === 0 ? 'Call before delivery.' : undefined,
      leadId: index % 3 === 0 ? `lead-${index}` : undefined,
      confirmedAt: ['confirmed', 'delivered', 'hold'].includes(base.status) ? base.createdAt : undefined,
      deliveredAt: base.status === 'delivered' ? base.createdAt : undefined,
    },
    index,
  );
}

function finalizeMockOrder(detail: OrderDetail, seedIndex: number): OrderDetail {
  seedOrderPaidAmount(detail.id, detail.amount, detail.paymentStatus, seedIndex);
  return detail;
}

export const MOCK_ORDERS: OrderDetail[] = [
  buildOrder(1, { status: 'pending', customerName: 'Rahim Uddin' }),
  buildOrder(2, { status: 'pending', customerName: 'Fatema Akter' }),
  buildOrder(3, { status: 'pending', customerName: 'Karim Hassan' }),
  buildOrder(4, { status: 'pending', customerName: 'Nusrat Jahan' }),
  buildOrder(5, {
    status: 'confirmed',
    customerName: 'Kabir Hossain',
    courierSubmitFailed: true,
    courierSubmitError: 'Pathao: store credentials not ready',
  }),
  buildOrder(6, { status: 'confirmed', customerName: 'Rokeya Begum' }),
  buildOrder(7, { status: 'confirmed', customerName: 'Shamim Ahmed' }),
  buildOrder(8, { status: 'confirmed', customerName: 'Farzana Akter' }),
  buildOrder(9, { status: 'confirmed', customerName: 'Arif Mahmud' }),
  buildOrder(10, { status: 'hold', customerName: 'Hasan Ali' }),
  buildOrder(11, { status: 'hold', customerName: 'Sabrina Khan' }),
  buildOrder(12, { status: 'hold', customerName: 'Rafiq Islam' }),
  buildOrder(13, { status: 'cancelled', customerName: 'Jannatul Ferdous' }),
  buildOrder(14, { status: 'cancelled', customerName: 'Omar Faruk' }),
  buildOrder(15, { status: 'cancelled', customerName: 'Priya Das' }),
  buildOrder(16, { status: 'delivered', customerName: 'Anika Rahman' }),
  buildOrder(17, { status: 'delivered', customerName: 'Tanvir Hossain' }),
  buildOrder(18, { status: 'delivered', customerName: 'Lamia Akter' }),
  buildOrder(19, { status: 'delivered', customerName: 'Shuvo Das' }),
  buildOrder(20, { status: 'delivered', customerName: 'Nadia Islam' }),
  buildOrder(21, { status: 'in_progress', customerName: 'Mehedi Hasan' }),
  buildOrder(22, { status: 'follow_up', customerName: 'Rubaiya Sultana' }),
  buildOrder(23, { status: 'pending', customerName: 'Asif Khan', source: 'facebook' }),
  buildOrder(24, { status: 'confirmed', customerName: 'Farhana Begum', source: 'call' }),
  buildOrder(25, { status: 'delivered', customerName: 'Kamal Uddin', source: 'ecommerce' }),
  buildOrder(26, { status: 'pending_2', customerName: 'Noman Ali' }),
  buildOrder(27, { status: 'pending_3', customerName: 'Salma Khatun' }),
  buildOrder(28, { status: 'in_courier', customerName: 'Ibrahim Hossain' }),
  buildOrder(29, { status: 'completed', customerName: 'Fatima Begum' }),
  buildOrder(30, { status: 'processing', customerName: 'Rashed Khan' }),
  buildOrder(31, { status: 'convert', customerName: 'Priya Saha' }),
  buildOrder(32, { status: 'cod_changed', customerName: 'Hasan Mahmud' }),
  ...Array.from({ length: 23 }, (_, offset) => {
    const index = 33 + offset;
    const statuses = ['pending', 'confirmed', 'in_courier', 'delivered', 'hold'] as const;
    const extraNames = [
      'Delwar Hossain',
      'Mousumi Akter',
      'Zahid Khan',
      'Papiya Sultana',
      'Enamul Haque',
      'Shirin Akter',
      'Biplob Das',
      'Nasrin Jahan',
      'Raju Ahmed',
      'Sumaiya Khatun',
      'Habibur Rahman',
      'Tasnim Akter',
      'Mizanur Rahman',
      'Joya Begum',
      'Alamgir Hossain',
      'Rina Das',
      'Sajib Islam',
      'Mahmuda Akter',
      'Parvez Khan',
      'Shahana Begum',
      'Liton Das',
      'Afroza Sultana',
      'Nayeem Hossain',
    ];
    return buildOrder(index, {
      status: statuses[index % statuses.length],
      customerName: extraNames[offset % extraNames.length],
    });
  }),
];

/** Mutable in-memory store — mock API mutations update this array. */
export const mockOrderStore: OrderDetail[] = [...MOCK_ORDERS];

export function getOrderStore(): OrderDetail[] {
  return mockOrderStore;
}

export function getMockOrderById(orderNumber: string): OrderDetail | undefined {
  return getOrderStore().find(
    (order) => order.orderNumber === orderNumber || order.id === orderNumber,
  );
}

function nextOrderIndex(): number {
  const store = getOrderStore();
  const maxNum = store.reduce((max, order) => {
    const num = Number.parseInt(order.orderNumber.replace(/\D/g, ''), 10) || 0;
    return Math.max(max, num);
  }, 1000);
  return maxNum - 1000 + 1;
}

function appendTimelineEvent(order: OrderDetail, event: Omit<OrderTimelineEvent, 'id'>): OrderTimelineEvent[] {
  return [
    ...order.timeline,
    { ...event, id: `${order.id}-t-${order.timeline.length + 1}` },
  ];
}

function normalizeFollowUpDate(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T00:00:00.000Z`;
}

export function createMockOrder(payload: CreateOrderPayload): OrderDetail {
  if (payload.status?.trim().toLowerCase() === 'hold' && !payload.followUpDate?.trim()) {
    throw new Error('followUpDate is required when status is Hold');
  }
  const createStatus = payload.status?.trim().toLowerCase() ?? '';
  if (
    (createStatus === 'hold' || createStatus === 'cancelled' || createStatus === 'canceled') &&
    !payload.statusReason?.trim()
  ) {
    throw new Error(
      createStatus === 'hold' ? 'Select a hold reason' : 'Select a cancel reason',
    );
  }
  const index = nextOrderIndex() + getOrderStore().length;
  const lineItems = payload.lineItems.map((line, itemIndex) => ({
    id: `order-new-${index}-line-${itemIndex}`,
    productName: line.productName,
    sku: line.sku,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    lineTotal: line.unitPrice * line.quantity,
  }));
  const subtotal = lineItems.reduce((sum, line) => sum + line.lineTotal, 0);
  const amount = subtotal + payload.deliveryCharge - payload.discount;

  const order = buildOrder(index, {
    status: payload.status as OrderDetail['status'],
    customerName: payload.customerName,
    customerPhone: payload.customerPhone,
    source: payload.source as OrderDetail['source'],
    paymentStatus: payload.paymentStatus,
    assignedAgentName: payload.assignedAgentName,
    shippingArea: payload.shippingArea,
    amount,
    itemsCount: lineItems.length,
  });

  const detail: OrderDetail = {
    ...order,
    customerEmail: payload.customerEmail,
    shippingAddress: payload.shippingAddress,
    deliveryCharge: payload.deliveryCharge,
    discount: payload.discount,
    subtotal,
    lineItems,
    notes: payload.notes,
    leadId: payload.leadId,
    timeline: [
      {
        id: `${order.id}-t1`,
        type: 'created',
        label: 'Order created manually',
        description: `Source: ${payload.source}`,
        timestamp: new Date().toISOString(),
        actorName: payload.assignedAgentName ?? 'Agent',
      },
    ],
    followUpDueAt:
      payload.status?.trim().toLowerCase() === 'hold'
        ? normalizeFollowUpDate(payload.followUpDate)
        : undefined,
    statusReason: payload.statusReason?.trim() || undefined,
    statusReasonLabel: payload.statusReason?.trim() || undefined,
  };

  mockOrderStore.unshift(detail);
  if (payload.paidAmount !== undefined && payload.paymentStatus === 'partial') {
    registerOrderPaidAmount(detail.id, payload.paidAmount);
  } else {
    finalizeMockOrder(detail, index);
  }

  // COD spine: customer, stock, follow-up, coupon
  void import('@/features/ops-spine/domain-events').then(({ onOrderCreated }) => {
    onOrderCreated(detail, payload);
  });

  return detail;
}

export function updateMockOrder(orderId: string, patch: UpdateOrderPayload): OrderDetail | null {
  const index = mockOrderStore.findIndex((o) => o.id === orderId || o.orderNumber === orderId);
  if (index < 0) {
    return null;
  }

  const current = mockOrderStore[index];
  if (
    patch.status &&
    patch.status !== current.status &&
    patch.status.trim().toLowerCase() === 'hold' &&
    !patch.followUpDate?.trim()
  ) {
    throw new Error('followUpDate is required when status is Hold');
  }
  const nextStatus = patch.status?.trim().toLowerCase() ?? '';
  if (
    patch.status &&
    patch.status !== current.status &&
    (nextStatus === 'hold' || nextStatus === 'cancelled' || nextStatus === 'canceled') &&
    !patch.statusReason?.trim()
  ) {
    throw new Error(
      nextStatus === 'hold' ? 'Select a hold reason' : 'Select a cancel reason',
    );
  }
  const lineItems = patch.lineItems
    ? patch.lineItems.map((line, itemIndex) => ({
        id: `${current.id}-line-${itemIndex}`,
        productName: line.productName,
        sku: line.sku,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.unitPrice * line.quantity,
      }))
    : current.lineItems;

  const subtotal = lineItems.reduce((sum, line) => sum + line.lineTotal, 0);
  const deliveryCharge = patch.deliveryCharge ?? current.deliveryCharge;
  const discount = patch.discount ?? current.discount;
  const amount = subtotal + deliveryCharge - discount;

  let timeline = current.timeline;
  if (patch.status && patch.status !== current.status) {
    timeline = appendTimelineEvent(current, {
      type: 'note',
      label: `Status changed to ${patch.status}`,
      timestamp: new Date().toISOString(),
      actorName: 'Agent',
    });
  }

  const updated: OrderDetail = {
    ...current,
    customerName: patch.customerName ?? current.customerName,
    customerPhone: patch.customerPhone ?? current.customerPhone,
    customerEmail: patch.customerEmail ?? current.customerEmail,
    altMobile: patch.altMobile ?? current.altMobile,
    shippingAddress: patch.shippingAddress ?? current.shippingAddress,
    shippingArea: patch.shippingArea ?? patch.district ?? current.shippingArea,
    district: patch.district ?? current.district,
    source: patch.source ?? current.source,
    status: patch.status ?? current.status,
    statusReason:
      patch.status && patch.status !== current.status
        ? patch.statusReason?.trim() || undefined
        : (patch.statusReason ?? current.statusReason),
    statusReasonLabel:
      patch.status && patch.status !== current.status
        ? patch.statusReason?.trim() || undefined
        : (current.statusReasonLabel ?? patch.statusReason),
    paymentStatus: patch.paymentStatus ?? current.paymentStatus,
    paymentMethod: patch.paymentMethod ?? current.paymentMethod,
    deliveryCharge,
    discount,
    subtotal,
    amount,
    paidAmount: patch.paidAmount ?? current.paidAmount,
    lineItems,
    itemsCount: lineItems.length,
    notes: patch.notes ?? current.notes,
    customerNote: patch.customerNote ?? current.customerNote,
    courierNote: patch.courierNote ?? current.courierNote,
    packingNote: patch.packingNote ?? current.packingNote,
    referenceNo: patch.referenceNo ?? current.referenceNo,
    skipFollowup: patch.skipFollowup ?? current.skipFollowup,
    couponCode: patch.couponCode ?? current.couponCode,
    customerTag: patch.customerTag ?? current.customerTag,
    orderTag: patch.orderTag ?? current.orderTag,
    pathaoCity: patch.pathaoCity ?? current.pathaoCity,
    pathaoZone: patch.pathaoZone ?? current.pathaoZone,
    pathaoArea: patch.pathaoArea ?? current.pathaoArea,
    assignedAgentName: patch.assignedAgentName ?? current.assignedAgentName,
    attachments:
      patch.attachmentUrls !== undefined
        ? (patch.attachmentUrls ?? []).map((url, index) => ({
            id: `${current.id}-att-${index}`,
            url,
            name: patch.attachmentNames?.[index] || url.split('/').pop() || `File ${index + 1}`,
          }))
        : current.attachments,
    timeline,
    followUpDueAt: patch.status
      ? ['hold', 'hold_followup'].includes(patch.status.trim().toLowerCase())
        ? (normalizeFollowUpDate(patch.followUpDate) ?? current.followUpDueAt)
        : undefined
      : ['hold', 'hold_followup'].includes(current.status.trim().toLowerCase()) &&
          patch.followUpDate
        ? (normalizeFollowUpDate(patch.followUpDate) ?? current.followUpDueAt)
        : current.followUpDueAt,
  };

  mockOrderStore[index] = updated;
  if (patch.paidAmount !== undefined) {
    registerOrderPaidAmount(updated.id, patch.paidAmount);
  } else if (patch.paymentStatus) {
    seedOrderPaidAmount(updated.id, updated.amount, updated.paymentStatus, index);
  }

  if (patch.status && patch.status !== current.status) {
    const next = patch.status.trim().toLowerCase();
    const prev = current.status.trim().toLowerCase();
    const holdCallback = new Set(['hold', 'hold_followup']);
    const closeStatuses = new Set([
      'confirmed',
      'processing',
      'in_courier',
      'delivered',
      'completed',
      'cancelled',
      'pending_return',
      'returned',
    ]);
    if (!holdCallback.has(next) && (holdCallback.has(prev) || closeStatuses.has(next))) {
      const outcome = next === 'cancelled' || next === 'returned' ? 'done' : 'converted';
      void import('@/features/followups/data/mock-followups').then(
        ({ closeOpenMockFollowupsForOrder }) => {
          closeOpenMockFollowupsForOrder(updated.id, outcome);
        },
      );
    }
    void import('@/features/ops-spine/domain-events').then(({ onOrderStatusChanged, onOrderPaid }) => {
      onOrderStatusChanged(updated, current.status, updated.status);
      if (patch.paymentStatus === 'paid') {
        onOrderPaid(updated);
      }
    });
  } else if (patch.paymentStatus === 'paid') {
    void import('@/features/ops-spine/domain-events').then(({ onOrderPaid }) => {
      onOrderPaid(updated);
    });
  }

  return updated;
}

export function checkMockDuplicate(query: DuplicateCheckQuery): DuplicateCheckResult {
  const phone = query.phone.replace(/\D/g, '');
  const windowHours = query.windowHours && query.windowHours > 0 ? query.windowHours : 72;
  const sinceMs = Date.now() - windowHours * 60 * 60 * 1000;
  const productIds = new Set(query.productIds ?? []);

  const existing = getOrderStore().find((order) => {
    if (order.customerPhone.replace(/\D/g, '') !== phone) return false;
    if (order.status === 'cancelled' || order.status === 'delivered' || order.status === 'completed') {
      return false;
    }
    const createdMs = new Date(order.createdAt).getTime();
    if (!Number.isFinite(createdMs) || createdMs < sinceMs) return false;
    if (productIds.size) {
      const orderProductIds = new Set(
        (order.lineItems ?? []).flatMap((line) =>
          [line.productId, line.variantId].filter((id): id is string => Boolean(id)),
        ),
      );
      let overlap = false;
      for (const id of productIds) {
        if (orderProductIds.has(id)) {
          overlap = true;
          break;
        }
      }
      if (!overlap) return false;
    }
    return true;
  });

  if (!existing) {
    return { isDuplicate: false };
  }

  return {
    isDuplicate: true,
    existingOrderId: existing.id,
    existingOrderNumber: existing.orderNumber,
    message: productIds.size
      ? `Similar order ${existing.orderNumber} exists for this phone + product(s) within the last ${windowHours} hours.`
      : `Similar order ${existing.orderNumber} exists for this phone within the last ${windowHours} hours.`,
  };
}

export function bulkSetFollowUp(
  orderIds: string[],
  followUpDate: string,
  statusReason: string,
): BulkActionResult {
  if (!statusReason?.trim()) {
    throw new Error('Select a hold reason');
  }
  let successCount = 0;
  const today = new Date();
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const dueNow = followUpDate.trim().slice(0, 10) <= todayYmd;

  for (const orderId of orderIds) {
    const order = getMockOrderById(orderId);
    if (!order) continue;

    const noteLine = `Follow-up due: ${followUpDate}`;
    const notes = order.notes ? `${order.notes}\n${noteLine}` : noteLine;

    const index = mockOrderStore.findIndex((o) => o.id === order.id);
    const current = mockOrderStore[index];
    const timeline = appendTimelineEvent(current, {
      type: 'note',
      label: 'Follow-up scheduled',
      description: noteLine,
      timestamp: new Date().toISOString(),
      actorName: 'Agent',
    });

    mockOrderStore[index] = {
      ...current,
      status: dueNow ? 'hold_followup' : 'hold',
      statusReason: statusReason.trim(),
      statusReasonLabel: statusReason.trim(),
      notes,
      followUpDueAt: new Date(`${followUpDate}T12:00:00`).toISOString(),
      followUpSetAt: new Date().toISOString(),
      timeline,
    };
    successCount += 1;
  }

  return {
    successCount,
    failedCount: orderIds.length - successCount,
    message: dueNow
      ? `Set follow-up for ${successCount} order(s) (due today → Hold Followup)`
      : `Moved ${successCount} order(s) to On Hold with scheduled follow-up`,
  };
}

export function bulkUpdateMockOrders(payload: OrderBulkActionPayload): BulkActionResult {
  if (
    payload.action === 'status_change' &&
    payload.status?.trim().toLowerCase() === 'hold' &&
    !payload.followUpDate?.trim()
  ) {
    throw new Error('followUpDate is required when status is Hold');
  }
  const bulkStatus = payload.status?.trim().toLowerCase() ?? '';
  if (
    payload.action === 'status_change' &&
    (bulkStatus === 'hold' || bulkStatus === 'cancelled' || bulkStatus === 'canceled') &&
    !payload.statusReason?.trim()
  ) {
    throw new Error(
      bulkStatus === 'hold' ? 'Select a hold reason' : 'Select a cancel reason',
    );
  }
  let successCount = 0;
  for (const orderId of payload.orderIds) {
    const order = getMockOrderById(orderId);
    if (!order) {
      continue;
    }

    if (payload.action === 'courier_unlink') {
      const hadLink = Boolean(
        order.courierProvider || order.courierConsignmentId || order.courierTrackingCode,
      );
      if (!hadLink) continue;
      const index = mockOrderStore.findIndex((o) => o.id === order.id);
      if (index < 0) continue;
      mockOrderStore[index] = {
        ...order,
        courierProvider: undefined,
        courierConsignmentId: undefined,
        courierTrackingCode: undefined,
        courierStatus: undefined,
        courierStatusSlug: undefined,
      };
      successCount += 1;
      continue;
    }

    if (payload.action === 'courier_cancel') {
      const hadLink = Boolean(order.courierConsignmentId);
      if (!hadLink) continue;
      updateMockOrder(order.id, {
        status: order.status === 'in_courier' ? 'confirmed' : order.status,
      });
      const index = mockOrderStore.findIndex((o) => o.id === order.id);
      if (index >= 0) {
        mockOrderStore[index] = {
          ...mockOrderStore[index],
          courierProvider: undefined,
          courierConsignmentId: undefined,
          courierTrackingCode: undefined,
          courierStatus: undefined,
          courierStatusSlug: undefined,
        };
      }
      successCount += 1;
      continue;
    }

    const patch: UpdateOrderPayload = {};
    if (payload.action === 'status_change' && payload.status) {
      patch.status = payload.status;
      if (payload.followUpDate) {
        patch.followUpDate = payload.followUpDate;
      }
      if (payload.statusReason) {
        patch.statusReason = payload.statusReason;
      }
    }
    if (payload.action === 'transfer_employee') {
      const ids = [
        ...new Set(
          [
            ...(payload.employeeUserIds ?? []),
            payload.employeeUserId,
          ].filter((id): id is string => Boolean(id?.trim())),
        ),
      ];
      if (ids.length === 0 && !payload.employeeName?.trim()) continue;
      const pickId =
        ids.length > 0
          ? ids[successCount % ids.length]!
          : undefined;
      patch.assignedAgentName =
        (pickId && pickId === payload.employeeUserId
          ? payload.employeeName
          : undefined) ??
        payload.employeeName ??
        `Assignee`;
      if (pickId) patch.assignedUserId = pickId;
    }
    if (Object.keys(patch).length > 0) {
      updateMockOrder(order.id, patch);
      successCount += 1;
    } else if (['sms', 'courier_submit', 'export', 'print', 'barcode'].includes(payload.action)) {
      successCount += 1;
    }
  }

  return {
    successCount,
    failedCount: payload.orderIds.length - successCount,
    message: `Bulk ${payload.action} completed for ${successCount} order(s)`,
  };
}

export function updateMockOrderNote(orderId: string, note: string): void {
  const order = getMockOrderById(orderId);
  if (order) {
    updateMockOrder(order.id, { notes: note });
  }
}

export function getOrdersByPhone(phone: string, excludeOrderId?: string): OrderDetail[] {
  const normalized = phone.replace(/\D/g, '');
  return getOrderStore()
    .filter(
      (order) =>
        order.customerPhone.replace(/\D/g, '') === normalized &&
        order.id !== excludeOrderId,
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function quickSearchMockOrders(query: string, limit = 8): OrderDetail[] {
  const q = query.trim();
  if (!q) return [];
  return getOrderStore()
    .filter((order) => orderMatchesSearch(order, q))
    .slice(0, limit);
}

function mockUtmField(
  property: string,
): 'utmId' | 'utmCampaign' | 'utmSource' | 'utmMedium' | 'utmContent' | undefined {
  const key = property.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'utm_id' || key === 'utmid') return 'utmId';
  if (key === 'utm_campaign' || key === 'utmcampaign') return 'utmCampaign';
  if (key === 'utm_source' || key === 'utmsource') return 'utmSource';
  if (key === 'utm_medium' || key === 'utmmedium') return 'utmMedium';
  if (key === 'utm_content' || key === 'utmcontent') return 'utmContent';
  return undefined;
}

function orderMatchesFilters(order: OrderDetail, query: OrderListQuery): boolean {
  if (query.status) {
    const match = order.status === query.status;
    if (query.excludeStatus ? match : !match) return false;
  }
  const incompleteQueue = query.status === 'incomplete' && !query.excludeStatus;
  if (!incompleteQueue && order.status === 'incomplete') return false;
  if (incompleteQueue && query.incompleteReason && order.incompleteReason !== query.incompleteReason) {
    return false;
  }
  if (query.utmProperty?.trim() && query.utmValue?.trim()) {
    const field = mockUtmField(query.utmProperty);
    const actual = field ? order[field]?.trim().toLowerCase() : undefined;
    if (actual !== query.utmValue.trim().toLowerCase()) return false;
  }
  if (query.source) {
    const match = order.source === query.source;
    if (query.excludeSource ? match : !match) return false;
  }
  if (query.paymentStatus && order.paymentStatus !== query.paymentStatus) {
    return false;
  }
  if (query.recoveredFromIncomplete && !order.recoveredFromIncomplete) {
    return false;
  }
  if (query.employee && order.assignedAgentName !== query.employee) {
    return false;
  }
  if (query.district) {
    const d = query.district.toLowerCase();
    const match =
      order.shippingArea.toLowerCase().includes(d) ||
      (order.district?.toLowerCase().includes(d) ?? false);
    if (query.excludeDistrict ? match : !match) return false;
  }
  if (query.pathaoCity) {
    const city = order.pathaoCity?.toLowerCase() ?? '';
    if (!city.includes(query.pathaoCity.toLowerCase())) return false;
  }
  if (query.pathaoZone) {
    const zone = order.pathaoZone?.toLowerCase() ?? '';
    if (!zone.includes(query.pathaoZone.toLowerCase())) return false;
  }
  if (query.noteStatus === 'has_note' && !order.notes?.trim()) return false;
  if (query.noteStatus === 'no_note' && order.notes?.trim()) return false;
  if (query.product) {
    const productMatch = order.lineItems.some((line) =>
      line.productName.toLowerCase().includes(query.product!.toLowerCase()),
    );
    if (!productMatch) {
      return false;
    }
  }
  if (query.search?.trim()) {
    if (!orderMatchesSearch(order, query.search)) {
      return false;
    }
  }
  if (query.dateFrom || query.dateTo) {
    const t = new Date(order.createdAt).getTime();
    const customClock = query.dateRange === 'custom';
    const fromClock = customClock
      ? parseClockMinutes(query.createdTimeFrom)
      : undefined;
    const toClock = customClock
      ? parseClockMinutes(query.createdTimeTo)
      : undefined;
    if (query.dateFrom) {
      const from = new Date(query.dateFrom);
      if (fromClock != null) {
        from.setHours(Math.floor(fromClock / 60), fromClock % 60, 0, 0);
      } else {
        from.setHours(0, 0, 0, 0);
      }
      if (t < from.getTime()) return false;
    }
    if (query.dateTo) {
      const to = new Date(query.dateTo);
      if (toClock != null) {
        to.setHours(Math.floor(toClock / 60), toClock % 60, 59, 999);
      } else {
        to.setHours(23, 59, 59, 999);
      }
      if (t > to.getTime()) return false;
    }
  } else if (query.dateRange && query.dateRange !== 'all_time' && query.dateRange !== 'custom') {
    // fallback for presets without ISO (legacy)
    if (query.dateRange === 'last_30') {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      if (new Date(order.createdAt).getTime() < cutoff) return false;
    }
    if (query.dateRange === 'this_month') {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      if (new Date(order.createdAt).getTime() < start) return false;
    }
  }
  if (query.courierDateFrom || query.courierDateTo) {
    if (!order.courierBookedAt) return false;
    const t = new Date(order.courierBookedAt).getTime();
    if (query.courierDateFrom) {
      const from = new Date(query.courierDateFrom);
      from.setHours(0, 0, 0, 0);
      if (t < from.getTime()) return false;
    }
    if (query.courierDateTo) {
      const to = new Date(query.courierDateTo);
      to.setHours(23, 59, 59, 999);
      if (t > to.getTime()) return false;
    }
  }
  const staleHours = Number(query.staleHours ?? 0);
  if (staleHours > 0) {
    const updated = new Date(order.updatedAt ?? order.createdAt).getTime();
    if (updated > Date.now() - staleHours * 60 * 60 * 1000) return false;
    if (
      !query.status &&
      ['cancelled', 'completed', 'delivered', 'returned', 'incomplete'].includes(
        order.status,
      )
    ) {
      return false;
    }
  }
  if (query.courier === 'unbooked') {
    if (order.courierProvider) return false;
  } else if (query.courier === 'pathao' || query.courier === 'carrybee') {
    const provider = order.courierProvider?.toLowerCase();
    const match = provider === query.courier;
    if (query.excludeCourier ? match : provider && !match) {
      if (!query.excludeCourier && provider && !match) return false;
      if (query.excludeCourier && match) return false;
    }
  }
  if (query.followUpDue && !isFollowUpDue(order.createdAt, order.status)) {
    return false;
  }
  if (query.repeatCustomer === true || query.repeatCustomer === false) {
    const start = query.dateFrom
      ? new Date(query.dateFrom).setHours(0, 0, 0, 0)
      : 0;
    const phone = order.customerPhone.replace(/\D/g, '');
    const hadPrior = getOrderStore().some(
      (other) =>
        other.id !== order.id &&
        other.status !== 'incomplete' &&
        other.customerPhone.replace(/\D/g, '') === phone &&
        new Date(other.createdAt).getTime() < start,
    );
    if (query.repeatCustomer === true ? !hadPrior : hadPrior) return false;
  }
  if (query.courierSubmitFailed === true && !order.courierSubmitFailed) {
    return false;
  }
  if (query.courierSubmitFailed === false && order.courierSubmitFailed) {
    return false;
  }
  if (query.outcome === 'returned' && !/return|rts/.test(order.status)) {
    return false;
  }
  if (query.outcome === 'cancelled' && !order.status.includes('cancel')) {
    return false;
  }
  if (
    query.outcome === 'success' &&
    !['delivered', 'completed'].includes(order.status)
  ) {
    return false;
  }
  return true;
}

export function getFollowUpDueCount(): number {
  return getOrderStore().filter((order) => isFollowUpDue(order.createdAt, order.status)).length;
}

export function orderDetailToListRow(order: OrderDetail, serialNumber?: number): OrderListRow {
  const { paid, due } = calcOrderPaymentTotals(order);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    source: order.source,
    itemsCount: order.itemsCount,
    amount: order.amount,
    paymentStatus: order.paymentStatus,
    assignedAgentName: order.assignedAgentName,
    shippingArea: order.shippingArea,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    followUpDueAt: undefined,
    followUpSetAt: undefined,
    courierBookedAt: order.courierBookedAt,
    serialNumber,
    hasNote: Boolean(order.notes),
    products: order.lineItems.map((line, idx) => ({
      name: line.productName,
      price: line.lineTotal,
      sku: line.sku,
      imageUrl: MOCK_PRODUCTS[idx % MOCK_PRODUCTS.length]?.imageUrl,
    })),
    shippingAddress: order.shippingAddress,
    landingUrl: order.landingUrl,
    subtotal: order.subtotal,
    discount: order.discount,
    paid,
    due,
    courierProvider: order.courierProvider,
    courierStatus: order.courierStatus,
    courierStatusSlug: order.courierStatusSlug,
    courierConsignmentId: order.courierConsignmentId,
    courierSubmitFailed: order.courierSubmitFailed,
    courierSubmitError: order.courierSubmitError,
    courier: buildMockCourierStats(
      order.status,
      serialNumber ?? (Number.parseInt(order.orderNumber.replace(/\D/g, ''), 10) || 0),
    ),
  };
}

function buildMockCourierStats(
  status: OrderDetail['status'],
  index: number,
): OrderListRow['courier'] {
  if (status === 'cancelled') {
    return undefined;
  }

  const labels = ['New', 'Regular', 'Express', 'Priority'];
  const percent =
    status === 'delivered' || status === 'completed'
      ? 100
      : status === 'in_courier'
        ? 45 + (index % 4) * 12
        : 20 + (index % 5) * 15;

  const su = status === 'delivered' || status === 'completed' ? 1 : 0;
  const fa = status === 'returned' ? 1 : 0;

  return {
    to: 1 + (index % 3),
    co: index % 2,
    su,
    fa,
    label: labels[index % labels.length],
    percent: Math.min(100, percent),
  };
}

function sortMockOrderRows(
  rows: OrderDetail[],
  sortBy?: string,
  sortDir?: 'asc' | 'desc',
  incompleteQueue = false,
): OrderDetail[] {
  const direction = sortDir === 'asc' ? 1 : -1;
  const key =
    sortBy === 'date'
      ? incompleteQueue
        ? 'updatedAt'
        : 'createdAt'
      : sortBy || (incompleteQueue ? 'updatedAt' : 'createdAt');

  return [...rows].sort((a, b) => {
    const getValue = (order: OrderDetail): string | number => {
      switch (key) {
        case 'status':
          return order.status;
        case 'customer':
        case 'customerName':
          return order.customerName;
        case 'updatedAt':
          return new Date(order.updatedAt ?? order.createdAt).getTime();
        case 'createdAt':
        case 'date':
          return new Date(order.createdAt).getTime();
        case 'amount':
          return order.amount ?? 0;
        case 'products':
        case 'orderNumber':
          return order.orderNumber;
        default:
          return order.orderNumber;
      }
    };

    const left = getValue(a);
    const right = getValue(b);
    if (typeof left === 'number' && typeof right === 'number') {
      return (left - right) * direction;
    }
    return String(left).localeCompare(String(right)) * direction;
  });
}

export function filterMockOrderRows(query: OrderListQuery): OrderListRowResponse {
  const allRows = getOrderStore().filter((order) => orderMatchesFilters(order, query));

  const total = allRows.length;
  const incompleteQueue = query.status === 'incomplete' && !query.excludeStatus;
  const sortedRows = sortMockOrderRows(
    allRows,
    query.sortBy,
    query.sortDir ?? (incompleteQueue ? 'desc' : undefined),
    incompleteQueue,
  );
  const start = (query.page - 1) * query.pageSize;
  const pageRows = sortedRows.slice(start, start + query.pageSize);

  return {
    items: pageRows.map((order, index) => orderDetailToListRow(order, start + index + 1)),
    total,
    page: query.page,
    pageSize: query.pageSize,
    summary: {
      count: total,
      totalAmount: allRows.reduce((sum, order) => sum + order.amount, 0),
      productTotal: allRows.reduce((sum, order) => sum + order.subtotal, 0),
      shippingCollected: allRows.reduce((sum, order) => sum + order.deliveryCharge, 0),
      discountTotal: allRows.reduce((sum, order) => sum + (order.discount ?? 0), 0),
      paidTotal: allRows.reduce((sum, order) => sum + (order.paidAmount ?? 0), 0),
      courierChargeTotal: 0,
    },
  };
}

export function buildMockSalesSummary(orderCount: number, totalAmount: number): OrderSalesSummary {
  return buildOrderSalesSummaryFromListSummary({
    count: orderCount,
    totalAmount,
    productTotal: totalAmount,
    shippingCollected: 0,
    courierChargeTotal: 0,
  });
}

export function filterMockOrders(query: OrderListQuery): OrderListResponse {
  let items = getOrderStore().filter((order) => orderMatchesFilters(order, query));

  const total = items.length;
  const totalAmount = items.reduce((sum, order) => sum + order.amount, 0);
  const productTotal = items.reduce((sum, order) => sum + order.subtotal, 0);
  const shippingCollected = items.reduce((sum, order) => sum + order.deliveryCharge, 0);
  const discountTotal = items.reduce((sum, order) => sum + (order.discount ?? 0), 0);
  const paidTotal = items.reduce((sum, order) => sum + (order.paidAmount ?? 0), 0);
  const start = (query.page - 1) * query.pageSize;
  items = items.slice(start, start + query.pageSize);

  return {
    items: items.map(({ lineItems: _lineItems, timeline: _timeline, ...listItem }) => listItem),
    total,
    page: query.page,
    pageSize: query.pageSize,
    summary: {
      count: total,
      totalAmount,
      productTotal,
      shippingCollected,
      discountTotal,
      paidTotal,
      courierChargeTotal: 0,
    },
  };
}
