import { IncompleteOrdersService } from './incomplete-orders.service';
import { OrderRealtimeService } from './order-realtime.service';

describe('IncompleteOrdersService open lead re-check', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function setup(wooById: Record<string, { id: number; status: string }>) {
    const prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([
          { externalOrderId: '101', externalStatus: 'checkout-progress' },
          { externalOrderId: '102', externalStatus: 'checkout-progress' },
          { externalOrderId: '103', externalStatus: 'pending' },
        ]),
      },
    };
    const ingest = {
      ingestWooCommerce: jest.fn().mockResolvedValue({ action: 'updated' }),
    };
    const requested: string[] = [];
    global.fetch = jest.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      requested.push(url.search);
      const include = url.searchParams.get('include');
      const body = include
        ? include
            .split(',')
            .map((id) => wooById[id])
            .filter(Boolean)
        : [];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    const service = new IncompleteOrdersService(
      prisma as never,
      {} as never,
      ingest as never,
      {} as never,
      new OrderRealtimeService(),
    );
    const target = {
      store: { id: 's1', organizationId: 'org', name: 'Shop' },
      storeUrl: 'https://shop.example.com',
      consumerKey: 'ck',
      consumerSecret: 'cs',
      lastAutoSyncAt: null,
    };
    return { service, ingest, requested, target };
  }

  it('updates a lead whose Woo status moved on, skips unchanged ones', async () => {
    const { service, ingest, requested, target } = setup({
      '101': { id: 101, status: 'processing' },
      '102': { id: 102, status: 'checkout-progress' },
      '103': { id: 103, status: 'pending' },
    });

    const { summary } = await service.syncStore(target as never, new Date(), {
      channel: 'auto_sync',
      order: 'asc',
    });

    expect(requested.some((q) => q.includes('include=101%2C102%2C103'))).toBe(true);
    expect(ingest.ingestWooCommerce).toHaveBeenCalledTimes(1);
    expect(ingest.ingestWooCommerce.mock.calls[0][1]).toMatchObject({ id: 101 });
    expect(summary.updated).toBe(1);
    expect(summary.error).toBeUndefined();
  });
});
