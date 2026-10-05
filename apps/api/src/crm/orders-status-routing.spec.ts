import { OrdersService } from './orders.service';

type LeastLoad = (
  organizationId: string,
  scope: 'order' | 'courier',
  pool: Array<{ id: string; name: string; teamId: string | null }>,
  loadMemo?: Map<string, number>,
  extraWorkloadStatuses?: string[],
) => Promise<{ userId: string; userName: string } | null>;

describe('status routing workload', () => {
  it('counts the rule status (e.g. incomplete) so auto split rotates', async () => {
    const groupBy = jest.fn(async (args: { where: { status: { in: string[] } } }) =>
      args.where.status.in.includes('incomplete')
        ? [{ assignedUserId: 'a', _count: { _all: 3 } }]
        : [],
    );
    const ctx = { prisma: { order: { groupBy } } };
    const leastLoad = (
      OrdersService.prototype as unknown as { resolveLeastLoadUser: LeastLoad }
    ).resolveLeastLoadUser.bind(ctx);
    const pool = [
      { id: 'a', name: 'Alif', teamId: 't1' },
      { id: 'b', name: 'Bina', teamId: 't1' },
    ];

    await expect(leastLoad('org-1', 'order', pool)).resolves.toEqual({
      userId: 'a',
      userName: 'Alif',
    });
    await expect(
      leastLoad('org-1', 'order', pool, undefined, ['incomplete']),
    ).resolves.toEqual({ userId: 'b', userName: 'Bina' });
  });
});
