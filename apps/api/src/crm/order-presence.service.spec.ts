import { OrderPresenceService } from './order-presence.service';
import type { OrderRealtimeService } from './order-realtime.service';

describe('OrderPresenceService', () => {
  function createService() {
    const published: Array<{
      organizationId: string;
      snapshot: { orderId: string; viewers: Array<{ userId: string; name: string }> };
    }> = [];
    const realtime = {
      publishPresence: (
        organizationId: string,
        snapshot: {
          orderId: string;
          viewers: Array<{ userId: string; name: string }>;
        },
      ) => {
        published.push({ organizationId, snapshot });
      },
    } as unknown as OrderRealtimeService;
    const service = new OrderPresenceService(realtime);
    return { service, published };
  }

  it('marks an order open on heartbeat and clears on leave', () => {
    const { service, published } = createService();
    const beat = service.heartbeat('org-1', 'ord-1', {
      userId: 'u1',
      name: 'Agent One',
    });
    expect(beat.viewers).toEqual([{ userId: 'u1', name: 'Agent One' }]);
    expect(service.listOpen('org-1')).toHaveLength(1);
    expect(published.at(-1)?.snapshot.viewers).toHaveLength(1);

    const left = service.leave('org-1', 'ord-1', 'u1');
    expect(left.viewers).toEqual([]);
    expect(service.listOpen('org-1')).toEqual([]);
  });

  it('keeps multiple viewers on the same order', () => {
    const { service } = createService();
    service.heartbeat('org-1', 'ord-1', { userId: 'u1', name: 'A' });
    const second = service.heartbeat('org-1', 'ord-1', {
      userId: 'u2',
      name: 'B',
    });
    expect(second.viewers.map((v) => v.userId).sort()).toEqual(['u1', 'u2']);
  });
});
