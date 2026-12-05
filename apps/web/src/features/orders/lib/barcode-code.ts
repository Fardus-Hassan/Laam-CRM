/** Value encoded in the parcel sticker. One scan must identify one order. */
export function barcodePayloadForOrder(order: {
  orderNumber?: string | null;
  id: string;
}): string {
  const number = (order.orderNumber ?? '').trim().replace(/^#/, '');
  return number || order.id;
}
