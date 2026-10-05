import { firstValueFrom, take, toArray } from 'rxjs';

import {
  OrderRealtimeService,
  mergeOrderRealtimeEvents,
} from './order-realtime.service';

describe('OrderRealtimeService batching', () => {
  it('coalesces publishes inside a batch into one event', async () => {
    const service = new OrderRealtimeService();
    const received = firstValueFrom(
      service.watchOrganization('org-1').pipe(take(2), toArray()),
    );

    await service.batch('org-1', async () => {
      service.publish('org-1', { reason: 'status', orderId: 'a', status: 'delivered' });
      await Promise.resolve();
      service.publish('org-1', { reason: 'status', orderId: 'b', status: 'delivered' });
    });

    const [connected, event] = await received;
    expect(connected.data).toMatchObject({ type: 'connected' });
    expect(event.data).toMatchObject({
      type: 'orders_changed',
      reason: 'status',
      status: 'delivered',
      orderIds: ['a', 'b'],
    });
  });

  it('publishes immediately outside a batch and for other orgs', async () => {
    const service = new OrderRealtimeService();
    const received = firstValueFrom(
      service.watchOrganization('org-2').pipe(take(2), toArray()),
    );

    await service.batch('org-1', async () => {
      service.publish('org-2', { reason: 'created', orderId: 'x' });
    });

    const [, event] = await received;
    expect(event.data).toMatchObject({ reason: 'created', orderId: 'x' });
  });

  it('falls back to a generic update when reasons differ', () => {
    expect(
      mergeOrderRealtimeEvents([
        { reason: 'status', orderId: 'a', status: 'delivered' },
        { reason: 'updated', orderId: 'b' },
      ]),
    ).toEqual({ reason: 'updated', orderIds: ['a', 'b'] });
  });
});
