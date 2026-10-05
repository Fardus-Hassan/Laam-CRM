import { CarrybeeSyncService } from './carrybee-sync.service';
import { OrderRealtimeService } from './order-realtime.service';

type Row = {
  id: string;
  orderNumber: string;
  status: string;
  courierConsignmentId: string;
  courierStatusSlug: string | null;
  courierStatus: string | null;
  amount?: number;
  paymentStatus?: string;
};

function setup(row: Row, mapped: { slug: string; crmStatus: string | null }) {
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
      label: mapped.slug,
      crmStatus: mapped.crmStatus,
      isTerminal: true,
    })),
  };
  const carrybee = {
    getOrderDetails: jest.fn(async () => ({ transferStatus: mapped.slug })),
  };
  const orders = {
    updateStatus: jest.fn(async () => ({})),
    update: jest.fn(async () => ({})),
  };
  const notifications = { notifySafe: jest.fn() };
  const service = new CarrybeeSyncService(
    prisma as never,
    integrations as never,
    carrybee as never,
    orders as never,
    notifications as never,
    new OrderRealtimeService(),
  );
  return { service, prisma, orders };
}

const base: Row = {
  id: 'o1',
  orderNumber: 'ORD-1',
  status: 'delivered',
  courierConsignmentId: 'CB1',
  courierStatusSlug: 'delivered',
  courierStatus: 'Delivered',
  amount: 1250,
  paymentStatus: 'unpaid',
};

describe('CarrybeeSyncService', () => {
  it('moves a delivered order to completed when Carrybee reports paid', async () => {
    const { service, orders } = setup(base, {
      slug: 'paid',
      crmStatus: 'completed',
    });
    await service.syncOrganization('org1');
    expect(orders.updateStatus).toHaveBeenCalledWith(
      'org1',
      'o1',
      'completed',
      { name: 'Carrybee sync' },
    );
  });

  it('marks COD paid when Carrybee settles the order', async () => {
    const { service, orders } = setup(base, {
      slug: 'paid',
      crmStatus: 'completed',
    });
    await service.syncOrganization('org1');
    expect(orders.update).toHaveBeenCalledWith(
      'org1',
      'o1',
      { paymentStatus: 'paid', paidAmount: 1250 },
      { name: 'Carrybee sync' },
    );

    const alreadyPaid = setup(
      { ...base, paymentStatus: 'paid' },
      { slug: 'paid', crmStatus: 'completed' },
    );
    await alreadyPaid.service.syncOrganization('org1');
    expect(alreadyPaid.orders.update).not.toHaveBeenCalled();
  });

  it('does not reopen a delivered order for other courier statuses', async () => {
    const { service, orders } = setup(base, {
      slug: 'on_hold',
      crmStatus: 'hold',
    });
    await service.syncOrganization('org1');
    expect(orders.updateStatus).not.toHaveBeenCalled();
  });

  it('includes delivered-but-unpaid orders in the sync query', async () => {
    const { service, prisma } = setup(base, {
      slug: 'paid',
      crmStatus: 'completed',
    });
    await service.syncOrganization('org1');
    const where = (
      prisma.order.findMany.mock.calls[0] as unknown as [{ where: unknown }]
    )[0].where;
    expect(JSON.stringify(where)).toContain('"status":"delivered"');
  });
});
