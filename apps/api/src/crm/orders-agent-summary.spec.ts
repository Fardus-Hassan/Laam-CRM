import { OrdersService } from './orders.service';

type GroupRow = {
  assignedAgentName: string | null;
  logisticAssignedAgentName: string | null;
  status: string;
  _count: { _all: number };
  _sum: { amount: number; deliveryCharge: number };
};

function group(
  sales: string | null,
  status: string,
  count: number,
  amount: number,
  logistic: string | null = null,
): GroupRow {
  return {
    assignedAgentName: sales,
    logisticAssignedAgentName: logistic,
    status,
    _count: { _all: count },
    _sum: { amount, deliveryCharge: count * 100 },
  };
}

function setup(groups: GroupRow[], flagged: unknown[] = []) {
  const groupBy = jest.fn().mockResolvedValue(groups);
  const findMany = jest.fn().mockResolvedValue(flagged);
  const fake = {
    prisma: { order: { groupBy, findMany } },
    orgOrderStatuses: {
      listAll: jest.fn().mockResolvedValue([
        { slug: 'pending', label: 'Pending', color: '#aaa' },
        { slug: 'delivered', label: 'Delivered', color: '#0a0' },
        { slug: 'returned', label: 'Returned', color: '#a00' },
        { slug: 'cancelled', label: 'Cancelled', color: '#555' },
      ]),
    },
    buildListWhere: jest.fn().mockResolvedValue({ organizationId: 'org-1', deletedAt: null }),
  };
  const run = (query: Parameters<OrdersService['agentSummary']>[1]) =>
    OrdersService.prototype.agentSummary.call(fake as never, 'org-1', query);
  return { run, groupBy, findMany, fake };
}

describe('OrdersService.agentSummary', () => {
  it('splits orders per agent with status cells, rates and totals', async () => {
    const { run } = setup(
      [
        group('Rashad', 'pending', 2, 2000),
        group('Rashad', 'delivered', 3, 4500),
        group('Rashad', 'returned', 1, 1500),
        group('Nahid', 'cancelled', 1, 900),
        group(null, 'pending', 4, 4000),
      ],
      [
        {
          assignedAgentName: 'Rashad',
          logisticAssignedAgentName: null,
          amount: 1800,
          incentiveFlags: { upsell: true, crossSell: false },
          inboundOriginalSnapshot: { amount: 1500 },
        },
      ],
    );

    const summary = await run({});

    expect(summary.scope).toBe('team');
    expect(summary.rows.map((r) => r.agentName)).toEqual(['Rashad', 'Nahid', null]);
    const rashad = summary.rows[0]!;
    expect(rashad.orders).toBe(6);
    expect(rashad.amount).toBe(8000);
    expect(rashad.byStatus['delivered']).toEqual({ count: 3, amount: 4500, deliveryCharge: 300 });
    expect(rashad.delivered).toBe(3);
    expect(rashad.returned).toBe(1);
    expect(rashad.upsellCount).toBe(1);
    expect(rashad.addedValue).toBe(300);
    expect(summary.totals.orders).toBe(11);
    expect(summary.totals.cancelled).toBe(1);
    expect(summary.totals.byStatus['pending']?.count).toBe(6);
    expect(summary.statuses.map((s) => s.slug)).toEqual(['pending', 'delivered', 'returned', 'cancelled']);
  });

  it('groups by logistic assignee and scopes members to their own orders', async () => {
    const { run, groupBy } = setup([
      group('Rashad', 'pending', 2, 2000, 'Sayem'),
      group('Nahid', 'pending', 1, 1000, 'Sayem'),
    ]);

    const summary = await run({
      groupBy: 'logistic',
      self: { userId: 'u-sayem', name: 'Sayem' },
    });

    expect(summary.scope).toBe('self');
    expect(summary.rows).toHaveLength(1);
    expect(summary.rows[0]).toMatchObject({ agentName: 'Sayem', orders: 3 });
    const where = groupBy.mock.calls[0]![0].where;
    expect(where.AND[1]).toEqual({
      OR: [{ logisticAssignedUserId: 'u-sayem' }, { logisticAssignedAgentName: 'Sayem' }],
    });
  });
});
