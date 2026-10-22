import { BadRequestException } from '@nestjs/common';

import { OrderStatusChartService } from './order-status-chart.service';

describe('OrderStatusChartService', () => {
  function setup() {
    const groupBy = jest.fn(async () => [
      { status: 'pending', _count: { _all: 4 }, _sum: { amount: 400 } },
      { status: 'completed', _count: { _all: 2 }, _sum: { amount: 250 } },
    ]);
    const prisma = { order: { groupBy } };
    const orgStatuses = {
      list: jest.fn(async () => [
        { slug: 'pending', label: 'Pending', color: '#f59e0b' },
        { slug: 'completed', label: 'Completed', color: '#127A3B' },
      ]),
    };
    const service = new OrderStatusChartService(
      prisma as never,
      orgStatuses as never,
    );
    return { service, groupBy };
  }

  it('rejects a bad date range', async () => {
    const { service } = setup();
    await expect(
      service.get('org-1', '2026-10-15', '2026-10-01', []),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('filters by createdAt and website stores', async () => {
    const { service, groupBy } = setup();
    const result = await service.get(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [' store-a ', 'store-b'],
    );
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-1',
          deletedAt: null,
          websiteStoreId: { in: ['store-a', 'store-b'] },
        }),
      }),
    );
    const where = groupBy.mock.calls[0][0].where as {
      createdAt: { gte: Date; lte: Date };
    };
    expect(where.createdAt.gte.toISOString()).toBe(
      new Date('2026-10-01T00:00:00+06:00').toISOString(),
    );
    expect(where.createdAt.lte.toISOString()).toBe(
      new Date('2026-10-15T23:59:59.999+06:00').toISOString(),
    );
    expect(result.total).toBe(6);
    expect(result.amount).toBe(650);
    expect(result.rows.map((row) => row.slug)).toEqual(['pending', 'completed']);
  });

  it('groups by source with the same date and website filters', async () => {
    const { service, groupBy } = setup();
    groupBy.mockResolvedValueOnce([
      { source: 'facebook', _count: { _all: 5 }, _sum: { amount: 500 } },
      { source: 'call', _count: { _all: 2 }, _sum: { amount: 80 } },
    ]);
    const result = await service.getBySource(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      ['store-a'],
    );
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['source'],
        where: expect.objectContaining({
          organizationId: 'org-1',
          websiteStoreId: { in: ['store-a'] },
        }),
      }),
    );
    expect(result.rows.map((row) => row.slug)).toEqual(['facebook', 'call']);
    expect(result.total).toBe(7);
  });

  it('fills every day in the range for the trend', async () => {
    const findMany = jest.fn(async () => [
      { createdAt: new Date('2026-10-02T10:00:00+06:00'), amount: 100, courierConsignmentId: 'CN-1' },
      { createdAt: new Date('2026-10-02T18:00:00+06:00'), amount: 50, courierConsignmentId: null },
    ]);
    const prisma = { order: { groupBy: jest.fn(), findMany } };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(),
    } as never);
    const result = await service.getTrend('org-1', '2026-10-01', '2026-10-03', []);
    expect(result.grain).toBe('day');
    expect(result.points.map((row) => row.from)).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03',
    ]);
    expect(result.points[1]?.orders).toBe(2);
    expect(result.points[1]?.submitted).toBe(1);
    expect(result.points[0]?.orders).toBe(0);
    expect(result.total).toBe(2);
    expect(result.submitted).toBe(1);
    expect(findMany).toHaveBeenCalled();
  });

  it('buckets open orders by idle hours', async () => {
    const now = Date.now();
    const findMany = jest.fn(async () => [
      { status: 'pending', updatedAt: new Date(now - 3 * 60 * 60 * 1000) },
      { status: 'pending', updatedAt: new Date(now - 50 * 60 * 60 * 1000) },
      { status: 'confirmed', updatedAt: new Date(now - 80 * 60 * 60 * 1000) },
    ]);
    const prisma = { order: { groupBy: jest.fn(), findMany } };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(async () => [
        { slug: 'pending', label: 'Pending', color: '#f59e0b', isTerminal: false },
        { slug: 'confirmed', label: 'Confirmed', color: '#127A3B', isTerminal: false },
        { slug: 'cancelled', label: 'Cancelled', color: '#ef4444', isTerminal: true },
      ]),
    } as never);
    const result = await service.getAging('org-1', '2026-10-01', '2026-10-15', []);
    expect(result.open).toBe(3);
    expect(result.stuck).toBe(2);
    expect(result.buckets.find((row) => row.slug === 'fresh')?.count).toBe(1);
    expect(result.buckets.find((row) => row.slug === 'd2')?.count).toBe(1);
    expect(result.buckets.find((row) => row.slug === 'd3')?.count).toBe(1);
    expect(result.rows.map((row) => row.slug)).toEqual(['pending', 'confirmed']);
  });

  it('ranks products by quantity for the same order scope', async () => {
    const orderItemGroupBy = jest.fn(async () => [
      {
        productId: 'p2',
        productName: 'Oil',
        _sum: { quantity: 3, lineTotal: 90 },
      },
      {
        productId: 'p1',
        productName: 'Serum',
        _sum: { quantity: 10, lineTotal: 400 },
      },
    ]);
    const prisma = {
      order: { groupBy: jest.fn() },
      orderItem: { groupBy: orderItemGroupBy },
    };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(),
    } as never);
    const result = await service.getTopProducts(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [],
    );
    expect(orderItemGroupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['productId', 'productName'],
        where: expect.objectContaining({
          organizationId: 'org-1',
          order: expect.objectContaining({ organizationId: 'org-1' }),
        }),
      }),
    );
    expect(result.rows.map((row) => row.slug)).toEqual(['p1', 'p2']);
    expect(result.quantity).toBe(13);
  });

  it('counts COD that is not cancelled or returned', async () => {
    const aggregate = jest.fn(async () => ({
      _count: { _all: 4 },
      _sum: { amount: 400 },
    }));
    const prisma = { order: { groupBy: jest.fn(), aggregate } };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(async () => [
        { slug: 'pending', isTerminal: false },
        { slug: 'cancelled', isTerminal: true },
        { slug: 'returned', isTerminal: true },
      ]),
    } as never);
    const result = await service.getCodOutstanding(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [],
    );
    expect(aggregate).toHaveBeenCalled();
    const codWhere = aggregate.mock.calls[0][0].where as {
      paymentStatus: string;
      AND: Array<{ status: { notIn: string[] } }>;
    };
    expect(codWhere.paymentStatus).toBe('cod');
    expect(codWhere.AND[0].status.notIn).toEqual(
      expect.arrayContaining(['cancelled', 'returned']),
    );
    expect(result.count).toBe(4);
    expect(result.amount).toBe(400);
  });

  it('splits new vs repeat by prior phone', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValueOnce([
        { customerPhone: '01711111111', amount: 100 },
        { customerPhone: '01722222222', amount: 50 },
      ])
      .mockResolvedValueOnce([{ customerPhone: '01711111111' }]);
    const prisma = { order: { groupBy: jest.fn(), findMany } };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(),
    } as never);
    const result = await service.getRepeatMix(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [],
    );
    expect(result.repeatCount).toBe(1);
    expect(result.newCount).toBe(1);
    expect(result.repeatAmount).toBe(100);
  });

  it('scores booked courier success vs return', async () => {
    const findMany = jest.fn(async () => [
      { courierProvider: 'pathao', status: 'delivered' },
      { courierProvider: 'pathao', status: 'returned' },
      { courierProvider: 'pathao', status: 'cancelled' },
      { courierProvider: 'carrybee', status: 'completed' },
    ]);
    const prisma = { order: { groupBy: jest.fn(), findMany } };
    const service = new OrderStatusChartService(prisma as never, {
      list: jest.fn(async () => [
        { slug: 'delivered', isTerminal: true },
        { slug: 'completed', isTerminal: true },
        { slug: 'returned', isTerminal: true },
      ]),
    } as never);
    const result = await service.getCourierOutcome(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [],
    );
    expect(result.rows[0]?.slug).toBe('pathao');
    expect(result.rows[0]?.success).toBe(1);
    expect(result.rows[0]?.returned).toBe(1);
    expect(result.rows[0]?.cancelled).toBe(1);
    expect(result.rows[0]?.cancelPercent).toBe(33.3);
    expect(result.rows[1]?.slug).toBe('carrybee');
    expect(result.rows[1]?.success).toBe(1);
  });

  it('groups still-unbooked courier submit failures', async () => {
    const groupBy = jest.fn(async () => [
      { courierProvider: 'pathao', _count: { _all: 3 } },
      { courierProvider: null, _count: { _all: 1 } },
    ]);
    const findFirst = jest.fn(async () => ({
      courierSubmitError: 'Pathao: invalid city',
    }));
    const aggregate = jest.fn(async () => ({
      _count: { _all: 4 },
      _sum: { amount: 1200 },
    }));
    const service = new OrderStatusChartService(
      { order: { groupBy, findFirst, aggregate } } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getBookFail(
      'org-1',
      '2026-10-01',
      '2026-10-15',
      [],
    );
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['courierProvider'],
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({ courierConsignmentId: null }),
          ]),
        }),
      }),
    );
    expect(result.count).toBe(4);
    expect(result.rows.map((row) => row.slug)).toEqual(['pathao', 'unbooked']);
    expect(result.latestError).toBe('Pathao: invalid city');
  });

  it('splits due follow-ups into overdue vs due today', async () => {
    const today = new Date(Date.UTC(2026, 9, 17));
    const yesterday = new Date(Date.UTC(2026, 9, 16));
    const followupFindMany = jest.fn(async () => [
      {
        orderId: 'o1',
        orderNumber: 'DL-1',
        name: 'A',
        phone: '0171',
        scheduleDate: yesterday,
      },
      {
        orderId: 'o1',
        orderNumber: 'DL-1',
        name: 'A',
        phone: '0171',
        scheduleDate: today,
      },
      {
        orderId: 'o2',
        orderNumber: 'DL-2',
        name: 'B',
        phone: '0172',
        scheduleDate: today,
      },
      {
        orderId: 'o3',
        orderNumber: 'DL-3',
        name: 'C',
        phone: '0173',
        scheduleDate: yesterday,
      },
    ]);
    const orderFindMany = jest.fn(async () => [
      { id: 'o1', orderNumber: 'DL-1', amount: 100 },
      { id: 'o2', orderNumber: 'DL-2', amount: 200 },
      { id: 'o3', orderNumber: 'DL-3', amount: 300 },
    ]);
    const service = new OrderStatusChartService(
      {
        followup: { findMany: followupFindMany },
        order: { findMany: orderFindMany, groupBy: jest.fn() },
      } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getFollowupsDue('org-1', ['store-a'], {
      asOf: '2026-10-17',
    });
    expect(result).toEqual({ count: 3, overdue: 2, dueToday: 1 });
    expect(orderFindMany.mock.calls[0][0].where.createdAt).toBeUndefined();
  });

  it('lists next calls overdue first then due today', async () => {
    const today = new Date(Date.UTC(2026, 9, 17));
    const yesterday = new Date(Date.UTC(2026, 9, 16));
    const service = new OrderStatusChartService(
      {
        followup: {
          findMany: jest.fn(async () => [
            {
              orderId: 'o2',
              orderNumber: 'DL-2',
              name: 'Bina',
              phone: '01720000000',
              scheduleDate: today,
            },
            {
              orderId: 'o1',
              orderNumber: 'DL-1',
              name: 'Asha',
              phone: '01710000000',
              scheduleDate: yesterday,
            },
          ]),
        },
        order: {
          findMany: jest.fn(async () => [
            { id: 'o1', orderNumber: 'DL-1', amount: 900 },
            { id: 'o2', orderNumber: 'DL-2', amount: 400 },
          ]),
        },
      } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getNextCalls('org-1', [], {
      asOf: '2026-10-17',
    });
    expect(result.overdue).toBe(1);
    expect(result.dueToday).toBe(1);
    expect(result.rows.map((row) => row.orderNumber)).toEqual(['DL-1', 'DL-2']);
    expect(result.rows[0]?.bucket).toBe('overdue');
    expect(result.rows[1]?.bucket).toBe('today');
  });

  it('compares agent orders against the previous equal-length range', async () => {
    const findMany = jest.fn(async () => []);
    const service = new OrderStatusChartService(
      { order: { findMany } } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getAgentCompare(
      'org-1',
      'user-1',
      '2026-10-11',
      '2026-10-17',
      [],
    );
    expect(result.previousFrom).toBe('2026-10-04');
    expect(result.previousTo).toBe('2026-10-10');
    expect(result.currentTotal).toBe(0);
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('flags pending orders idle 2h+', async () => {
    const service = new OrderStatusChartService(
      {
        order: {
          findMany: jest.fn(async () => [
            {
              id: 'p1',
              orderNumber: 'DL-1',
              customerName: 'Asha',
              amount: 100,
              updatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
            },
            {
              id: 'p2',
              orderNumber: 'DL-2',
              customerName: 'Bina',
              amount: 80,
              updatedAt: new Date(Date.now() - 30 * 60 * 1000),
            },
          ]),
        },
      } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getPendingAging('org-1', []);
    expect(result.waiting).toBe(1);
    expect(result.stale).toBe(1);
    expect(result.rows.map((row) => row.orderNumber)).toEqual(['DL-1']);
  });

  it('counts today confirm cancel hold', async () => {
    const groupBy = jest.fn(async () => [
      { status: 'confirmed', _count: { _all: 5 } },
      { status: 'cancelled', _count: { _all: 2 } },
      { status: 'hold', _count: { _all: 1 } },
    ]);
    const service = new OrderStatusChartService(
      { order: { groupBy } } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getTodayOutcome('org-1', []);
    expect(result.confirmed).toBe(5);
    expect(result.cancelled).toBe(2);
    expect(result.hold).toBe(1);
  });

  it('lists unbooked courier book failures for retry', async () => {
    const count = jest.fn(async () => 1);
    const findMany = jest.fn(async () => [
      {
        id: 'f1',
        orderNumber: 'DL-9',
        customerName: 'Rafiq',
        courierProvider: 'pathao',
        courierSubmitError: 'invalid city',
        amount: 500,
      },
    ]);
    const service = new OrderStatusChartService(
      { order: { count, findMany } } as never,
      { list: jest.fn() } as never,
    );
    const result = await service.getBookFailRetry('org-1', []);
    expect(result.count).toBe(1);
    expect(result.rows[0]?.error).toBe('invalid city');
    expect(findMany.mock.calls[0][0].where.createdAt).toBeUndefined();
  });
});

