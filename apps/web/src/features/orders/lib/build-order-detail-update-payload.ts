import type { OrderDetail, OrderSource, UpdateOrderPayload } from '@laam/types';
import { districtForForm } from '@laam/types';

import type {
  CreateOrderFormState,
  CreateOrderTotals,
} from '@/features/orders/lib/create-order-types';

function trim(value: string | null | undefined): string {
  return (value ?? '').trim();
}

function sameText(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  return trim(a) === trim(b);
}

function sameNumber(
  a: number | null | undefined,
  b: number | null | undefined,
): boolean {
  const left = a ?? 0;
  const right = b ?? 0;
  return Math.abs(left - right) < 0.000_001;
}

function sameNullableNumber(
  a: number | null | undefined,
  b: number | null | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  return Math.abs(a - b) < 0.000_001;
}

function formDistrict(order: OrderDetail): string {
  return districtForForm(
    order.district,
    order.shippingAddress,
    order.shippingArea,
  );
}

/**
 * Build a PATCH with only fields the agent actually changed vs the loaded order.
 * Avoids Activity noise and accidental overwrites (Area ← District, null → normal).
 */
export function buildOrderDetailUpdatePayload(
  order: OrderDetail,
  state: CreateOrderFormState,
  totals: CreateOrderTotals,
  options?: { includeLineItems?: boolean },
): UpdateOrderPayload {
  const patch: UpdateOrderPayload = {};

  if (!sameText(state.name, order.customerName)) {
    patch.customerName = trim(state.name);
  }
  if (!sameText(state.mobile, order.customerPhone)) {
    patch.customerPhone = trim(state.mobile);
  }
  if (!sameText(state.email, order.customerEmail ?? '')) {
    patch.customerEmail = trim(state.email);
  }
  if (!sameText(state.altMobile, order.altMobile ?? '')) {
    patch.altMobile = trim(state.altMobile) || undefined;
  }
  if (!sameText(state.address, order.shippingAddress)) {
    patch.shippingAddress = trim(state.address);
  }

  const nextDistrict = trim(state.district);
  if (!sameText(nextDistrict, formDistrict(order))) {
    patch.district = nextDistrict || undefined;
    // Keep shippingArea in sync only when the agent changed District —
    // never overwrite a more specific saved area (e.g. Sylhet Sadar) on unrelated saves.
    if (!sameText(nextDistrict, order.shippingArea)) {
      patch.shippingArea =
        nextDistrict ||
        trim(state.pathaoLocation?.city) ||
        order.shippingArea;
    }
  }

  if (state.orderSource && state.orderSource !== order.source) {
    patch.source = state.orderSource as OrderSource;
  }

  if (state.orderStatus && state.orderStatus !== order.status) {
    patch.status = state.orderStatus as OrderDetail['status'];
    if (state.statusReason.trim()) {
      patch.statusReason = state.statusReason.trim();
    }
  }

  if (
    trim(state.orderStatus).toLowerCase() === 'hold' &&
    state.holdFollowUpDate
  ) {
    const y = state.holdFollowUpDate.getFullYear();
    const m = String(state.holdFollowUpDate.getMonth() + 1).padStart(2, '0');
    const d = String(state.holdFollowUpDate.getDate()).padStart(2, '0');
    const ymd = `${y}-${m}-${d}`;
    const prevDue = order.followUpDueAt
      ? order.followUpDueAt.slice(0, 10)
      : '';
    if (ymd !== prevDue) patch.followUpDate = ymd;
  }

  if (!sameText(state.paymentMethod, order.paymentMethod ?? '')) {
    patch.paymentMethod = trim(state.paymentMethod) || undefined;
  }
  if (!sameNumber(state.shipping, order.deliveryCharge)) {
    patch.deliveryCharge = state.shipping;
  }
  const nextDiscount = totals.orderDiscount + totals.couponDiscount;
  if (!sameNumber(nextDiscount, order.discount)) {
    patch.discount = nextDiscount;
  }
  if (!sameNumber(state.advancePayment, order.paidAmount ?? 0)) {
    patch.paidAmount = state.advancePayment;
  }
  if (!sameText(state.orderNote, order.notes ?? '')) {
    patch.notes = trim(state.orderNote) || undefined;
  }
  if (!sameText(state.customerNote, order.customerNote ?? '')) {
    patch.customerNote = trim(state.customerNote) || undefined;
  }
  if (!sameText(state.courierNote, order.courierNote ?? '')) {
    patch.courierNote = trim(state.courierNote) || undefined;
  }
  if (!sameText(state.packingNote, order.packingNote ?? '')) {
    patch.packingNote = trim(state.packingNote) || undefined;
  }
  if (!sameText(state.referenceNo, order.referenceNo ?? '')) {
    patch.referenceNo = trim(state.referenceNo) || undefined;
  }
  if (Boolean(state.skipFollowup) !== Boolean(order.skipFollowup)) {
    patch.skipFollowup = Boolean(state.skipFollowup);
  }

  const nextCoupon = state.couponApplied ? trim(state.couponCode) : '';
  if (!sameText(nextCoupon, order.couponCode ?? '')) {
    patch.couponCode = nextCoupon || undefined;
  }
  if (!sameText(state.customerTag, order.customerTag ?? '')) {
    patch.customerTag = trim(state.customerTag) || undefined;
  }
  if (!sameText(state.orderTag, order.orderTag ?? '')) {
    patch.orderTag = trim(state.orderTag) || undefined;
  }
  if (!sameText(state.utmSource, order.utmSource ?? '')) {
    patch.utmSource = trim(state.utmSource) || undefined;
  }
  if (!sameText(state.utmId, order.utmId ?? '')) {
    patch.utmId = trim(state.utmId) || undefined;
  }
  if (!sameText(state.utmContent, order.utmContent ?? '')) {
    patch.utmContent = trim(state.utmContent) || undefined;
  }
  if (!sameText(state.utmCampaign, order.utmCampaign ?? '')) {
    patch.utmCampaign = trim(state.utmCampaign) || undefined;
  }

  const nextWeight = trim(state.courierWeightKg)
    ? Number(state.courierWeightKg)
    : null;
  const prevWeight =
    order.courierWeightKg != null && order.courierWeightKg > 0
      ? order.courierWeightKg
      : null;
  if (!sameNullableNumber(nextWeight, prevWeight)) {
    patch.courierWeightKg = nextWeight;
  }

  // Form defaults null → "normal". Only persist when it differs from that default
  // or the order already had an explicit type.
  const prevDelivery = order.courierDeliveryType ?? null;
  const nextDelivery = state.courierDeliveryType || null;
  const deliveryChanged =
    prevDelivery == null
      ? nextDelivery != null && nextDelivery !== 'normal'
      : nextDelivery !== prevDelivery;
  if (deliveryChanged) {
    patch.courierDeliveryType = nextDelivery;
  }

  const prevPathao = {
    city: order.pathaoCity ?? '',
    zone: order.pathaoZone ?? '',
    area: order.pathaoArea ?? '',
    cityId: order.pathaoCityId ?? null,
    zoneId: order.pathaoZoneId ?? null,
    areaId: order.pathaoAreaId ?? null,
  };
  const nextPathao = state.pathaoLocation;
  if (nextPathao) {
    if (!sameText(nextPathao.city, prevPathao.city)) patch.pathaoCity = nextPathao.city;
    if (!sameText(nextPathao.zone, prevPathao.zone)) patch.pathaoZone = nextPathao.zone;
    if (!sameText(nextPathao.area, prevPathao.area)) patch.pathaoArea = nextPathao.area;
    if ((nextPathao.cityId || null) !== prevPathao.cityId) {
      patch.pathaoCityId = nextPathao.cityId || null;
    }
    if ((nextPathao.zoneId || null) !== prevPathao.zoneId) {
      patch.pathaoZoneId = nextPathao.zoneId || null;
    }
    if ((nextPathao.areaId || null) !== prevPathao.areaId) {
      patch.pathaoAreaId = nextPathao.areaId || null;
    }
  }

  const prevCarrybee = {
    city: order.carrybeeCity ?? '',
    zone: order.carrybeeZone ?? '',
    area: order.carrybeeArea ?? '',
    cityId: order.carrybeeCityId ?? null,
    zoneId: order.carrybeeZoneId ?? null,
    areaId: order.carrybeeAreaId ?? null,
  };
  const nextCarrybee = state.carrybeeLocation;
  if (nextCarrybee) {
    if (!sameText(nextCarrybee.city, prevCarrybee.city)) {
      patch.carrybeeCity = nextCarrybee.city;
    }
    if (!sameText(nextCarrybee.zone, prevCarrybee.zone)) {
      patch.carrybeeZone = nextCarrybee.zone;
    }
    if (!sameText(nextCarrybee.area ?? '', prevCarrybee.area)) {
      patch.carrybeeArea = nextCarrybee.area ?? '';
    }
    if ((nextCarrybee.cityId || null) !== prevCarrybee.cityId) {
      patch.carrybeeCityId = nextCarrybee.cityId || null;
    }
    if ((nextCarrybee.zoneId || null) !== prevCarrybee.zoneId) {
      patch.carrybeeZoneId = nextCarrybee.zoneId || null;
    }
    if ((nextCarrybee.areaId ?? null) !== prevCarrybee.areaId) {
      patch.carrybeeAreaId = nextCarrybee.areaId ?? null;
    }
  }

  const prevNames = (order.attachments ?? []).map((a) => a.name).join('\0');
  const prevUrls = (order.attachments ?? []).map((a) => a.url).join('\0');
  const nextNames = state.attachments.map((a) => a.name).join('\0');
  const nextUrls = state.attachments.map((a) => a.url).join('\0');
  if (prevNames !== nextNames || prevUrls !== nextUrls) {
    patch.attachmentNames = state.attachments.map((a) => a.name);
    patch.attachmentUrls = state.attachments.map((a) => a.url);
  }

  if (options?.includeLineItems) {
    patch.lineItems = state.lineItems.map((line) => ({
      productId: line.productId || undefined,
      variantId: line.variationId || undefined,
      productName: line.productName,
      variationLabel: line.variationLabel || undefined,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount,
    }));
  }

  return patch;
}

export function isEmptyUpdatePayload(patch: UpdateOrderPayload): boolean {
  return Object.keys(patch).length === 0;
}
