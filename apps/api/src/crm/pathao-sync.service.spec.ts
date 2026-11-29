import { PathaoSyncService } from './pathao-sync.service';
import { OrderRealtimeService } from './order-realtime.service';

type Row = {
  id: string;
  orderNumber: string;
  status: string;
  amount?: number;
  paymentStatus?: string;
  courierConsignmentId: string;
  courierStatusSlug: string | null;
  courierStatus: string | null;
  courierInvoiceId?: string | null;
};

function setup(
  row: Row,
  mapped: { slug: string; crmStatus: string | null },
  invoiceId?: string,
) {
  let served = false;
  const prisma = {
    order: {
      findMany: jest.fn(async () => {
        if (served) return [];
        served = true;
        return [row];
      }),
      update: jest.fn(async () => ({})),
    },
  };
  const integrations = {
    resolveStatusMapping: jest.fn(async () => ({
      slug: mapped.slug,
      label: `Pathao - ${mapped.slug}`,
      crmStatus: mapped.crmStatus,
      isTerminal: mapped.slug === 'delivered',
    })),
  };
  const pathao = {
    getOrderInfo: jest.fn(async () => ({
      consignmentId: row.courierConsignmentId,
      orderStatus: mapped.slug,
      orderStatusSlug: mapped.slug,
      invoiceId,
    })),
  };
  const orders = {
    updateStatus: jest.fn(async () => ({})),
    update: jest.fn(async () => ({})),
  };
  const notifications = { notifySafe: jest.fn() };
  const service = new PathaoSyncService(
    prisma as never,
    integrations as never,
    pathao as never,
    orders as never,
    notifications as never,
    new OrderRealtimeService(),
  );
  return { service, prisma, orders };
}

const delivered: Row = {
  id: 'o1',
  orderNumber: 'ORD-1',
  status: 'delivered',
  amount: 1250,
  paymentStatus: 'unpaid',
  courierConsignmentId: 'DL1',
  courierStatusSlug: 'delivered',
  courierStatus: 'Pathao - Delivered',
  courierInvoiceId: null,
};

describe('PathaoSyncService settlement', () => {
  it('keeps a delivered order delivered when Pathao has no invoice', async () => {
    const { service, orders } = setup(
      delivered,
      { slug: 'delivered', crmStatus: 'delivered' },
    );
    await service.syncOrganization('org1');
    expect(orders.updateStatus).not.toHaveBeenCalled();
    expect(orders.update).not.toHaveBeenCalled();
  });

  it('moves delivered to completed and marks COD paid when an invoice id exists', async () => {
    const { service, orders, prisma } = setup(
      delivered,
      { slug: 'delivered', crmStatus: 'delivered' },
      'INV-9',
    );
    await service.syncOrganization('org1');
    expect(orders.updateStatus).toHaveBeenCalledWith('org1', 'o1', 'completed', {
      name: 'Pathao sync',
    });
    expect(orders.update).toHaveBeenCalledWith(
      'org1',
      'o1',
      { paymentStatus: 'paid', paidAmount: 1250 },
      { name: 'Pathao sync' },
    );
    expect(prisma.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { courierInvoiceId: 'INV-9' },
      }),
    );
  });

  it('stops the batch on Pathao rate limit and does not mark that order synced', async () => {
    const second = { ...delivered, id: 'o2', orderNumber: 'ORD-2', courierConsignmentId: 'DL2' };
    let served = false;
    const prisma = {
      order: {
        findMany: jest.fn(async () => {
          if (served) return [];
          served = true;
          return [delivered, second];
        }),
        update: jest.fn(async () => ({})),
      },
    };
    const pathao = {
      getOrderInfo: jest
        .fn()
        .mockRejectedValueOnce(new Error('Too Many Requests'))
        .mockResolvedValue({
          consignmentId: 'DL2',
          orderStatus: 'delivered',
          orderStatusSlug: 'delivered',
        }),
    };
    const service = new PathaoSyncService(
      prisma as never,
      { resolveStatusMapping: jest.fn() } as never,
      pathao as never,
      { updateStatus: jest.fn(), update: jest.fn() } as never,
      { notifySafe: jest.fn() } as never,
      new OrderRealtimeService(),
    );
    await service.syncOrganization('org1');
    expect(pathao.getOrderInfo).toHaveBeenCalledTimes(1);
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it('does not complete a paid return just because an invoice id exists', async () => {
    const { service, orders } = setup(
      delivered,
      { slug: 'paid_return', crmStatus: 'returned' },
      'INV-9',
    );
    await service.syncOrganization('org1');
    expect(orders.updateStatus).not.toHaveBeenCalledWith(
      'org1',
      'o1',
      'completed',
      expect.anything(),
    );
  });
});
