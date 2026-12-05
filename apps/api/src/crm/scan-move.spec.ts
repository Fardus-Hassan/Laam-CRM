import { OrdersService } from './orders.service';
import { barcodePayloadForOrder } from '../../../web/src/features/orders/lib/barcode-code';
import { admitScan, judgeScan } from '../../../web/src/features/orders/lib/scan-move-decision';
import {
  BULK_ACTIONS_REGISTRY,
  DEFAULT_ORDER_BULK_ACTIONS,
} from '../../../web/src/features/orders/config/bulk-actions-registry';

const ready = {
  code: '2026-14704',
  orders: [] as never[],
  sourceStatus: 'pending_return',
  sourceLabel: 'Pending Return',
  targetStatus: 'returned',
  targetLabel: 'Returned',
  labelFor: (slug: string) =>
    ({ pending_return: 'Pending Return', returned: 'Returned', confirmed: 'Confirmed' })[
      slug
    ] ?? slug,
  needsWarehouse: false,
  warehouseId: '',
  needsHoldDate: false,
  hasHoldDate: true,
};

describe('parcel scan', () => {
  it('prints the order number in the barcode, not the mobile', () => {
    expect(
      barcodePayloadForOrder({
        id: 'order-1',
        orderNumber: '#2026-14704',
      }),
    ).toBe('2026-14704');
    expect(
      barcodePayloadForOrder({
        id: 'order-1',
        orderNumber: '2026-14704',
      }),
    ).not.toBe('01613743696');
  });

  it('stops when the scan cannot be moved', () => {
    expect(judgeScan({ ...ready, targetStatus: '', targetLabel: '' }).kind).toBe('stop');
    const missing = judgeScan({ ...ready, orders: [] });
    expect(missing).toMatchObject({
      kind: 'stop',
      detail: 'No order found for this barcode.',
    });

    const bin = judgeScan({
      ...ready,
      orders: [
        {
          id: 'a',
          orderNumber: '2026-1',
          customerName: 'A',
          status: 'pending_return',
          deleted: true,
        },
      ],
    });
    expect(bin).toMatchObject({
      kind: 'stop',
      detail: 'This order is in the recycle bin.',
    });

    const wrong = judgeScan({
      ...ready,
      orders: [
        {
          id: 'a',
          orderNumber: '2026-1',
          customerName: 'A',
          status: 'confirmed',
          deleted: false,
        },
      ],
    });
    expect(wrong).toMatchObject({
      kind: 'stop',
      detail: 'This order is in Confirmed, not Pending Return.',
    });

    const already = judgeScan({
      ...ready,
      orders: [
        {
          id: 'a',
          orderNumber: '2026-1',
          customerName: 'A',
          status: 'returned',
          deleted: false,
        },
      ],
    });
    expect(already).toMatchObject({
      kind: 'stop',
      detail: 'Already in Returned. Not moved again.',
    });

    const many = judgeScan({
      ...ready,
      orders: [
        {
          id: 'a',
          orderNumber: '2026-1',
          customerName: 'A',
          status: 'pending_return',
          deleted: false,
        },
        {
          id: 'b',
          orderNumber: '2026-2',
          customerName: 'B',
          status: 'pending_return',
          deleted: false,
        },
      ],
    });
    expect(many.kind).toBe('stop');
    if (many.kind === 'stop') {
      expect(many.detail).toContain('More than one order');
    }
  });

  it('moves the one order that is in the source status', () => {
    const verdict = judgeScan({
      ...ready,
      orders: [
        {
          id: 'old',
          orderNumber: '2026-9',
          customerName: 'Old',
          status: 'confirmed',
          deleted: false,
        },
        {
          id: 'here',
          orderNumber: '2026-14704',
          customerName: 'Karim',
          status: 'pending_return',
          deleted: false,
        },
      ],
    });
    expect(verdict).toEqual({
      kind: 'move',
      order: expect.objectContaining({ id: 'here', orderNumber: '2026-14704' }),
    });
  });

  it('adds only an order that is already in this status', () => {
    const base = {
      code: 'ORD-2026-13963',
      sourceStatus: 'pending_return',
      sourceLabel: 'Pending Return',
      alreadyIds: new Set<string>(),
      labelFor: (slug: string) => (slug === 'confirmed' ? 'Confirmed' : slug),
    };
    const here = {
      id: '1',
      orderNumber: 'ORD-2026-13963',
      customerName: 'Sohel',
      status: 'pending_return',
      deleted: false,
    };
    expect(admitScan({ ...base, orders: [here] })).toEqual({ kind: 'move', order: here });
    expect(
      admitScan({
        ...base,
        orders: [{ ...here, status: 'confirmed' }],
      }),
    ).toMatchObject({
      kind: 'stop',
      detail: 'This order is in Confirmed, not Pending Return.',
    });
    expect(admitScan({ ...base, orders: [here], alreadyIds: new Set(['1']) })).toMatchObject({
      kind: 'stop',
      detail: 'Already in the scan list.',
    });
  });

  it('keeps Scan parcels off the default selection bar', () => {
    expect(DEFAULT_ORDER_BULK_ACTIONS).not.toContain('scan_move');
    expect(BULK_ACTIONS_REGISTRY.scan_move.listToolbar).toBe(true);
  });
});

describe('lookupScanCode', () => {
  function serviceWith(findMany: jest.Mock) {
    const service = Object.create(OrdersService.prototype) as OrdersService;
    (service as unknown as { prisma: { order: { findMany: jest.Mock } } }).prisma = {
      order: { findMany },
    };
    return service;
  }

  it('finds the order number and does not search by phone', async () => {
    const findMany = jest.fn(async () => [
      {
        id: '1',
        orderNumber: '2026-14704',
        customerName: 'Abdul',
        customerPhone: '01613743696',
        status: 'pending_return',
        deletedAt: null,
        altMobile: null,
      },
    ]);
    const result = await serviceWith(findMany).lookupScanCode('org', ' #2026-14704 ');
    expect(result.orders).toEqual([
      expect.objectContaining({
        orderNumber: '2026-14704',
        deleted: false,
        status: 'pending_return',
      }),
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where.orderNumber.equals).toBe('2026-14704');
  });

  it('marks a recycle-bin order and falls back to the mobile for old stickers', async () => {
    const findMany = jest.fn(async (args: { where: { orderNumber?: unknown } }) => {
      if (args.where.orderNumber) return [];
      return [
        {
          id: '9',
          orderNumber: '2026-9',
          customerName: 'Bin',
          customerPhone: '01613743696',
          status: 'returned',
          deletedAt: new Date('2026-12-01'),
          altMobile: null,
        },
      ];
    });
    const gone = await serviceWith(findMany).lookupScanCode('org', '01613743696');
    expect(gone.orders[0]).toMatchObject({ deleted: true, orderNumber: '2026-9' });

    const skipped = jest.fn(async () => []);
    await serviceWith(skipped).lookupScanCode('org', '2026-14704');
    expect(skipped).toHaveBeenCalledTimes(1);
  });
});
