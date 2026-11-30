import { BadRequestException } from '@nestjs/common';

import { SmsFollowupService } from './sms-followup.service';

const ORG = 'org-1';
const RULE = {
  id: 'rule-1',
  statusSlug: 'delivered',
  daysAfter: 15,
  message: 'Hello {customer_name}',
  enabled: true,
  sortOrder: 0,
};

function harness() {
  const sendFollowupToOrder = jest.fn(async () => undefined);
  const prisma = {
    isWritable: jest.fn(async () => true),
    smsFollowupConfig: {
      findMany: jest.fn(async () => [
        {
          organizationId: ORG,
          enabled: true,
          sendHour: 10,
          rules: [RULE],
        },
      ]),
    },
    smsIntegration: {
      findUnique: jest.fn(async () => ({ enabled: true, credentialsEnc: 'enc' })),
    },
    orderActivity: { findMany: jest.fn(async () => []) },
    order: { findMany: jest.fn(async () => []) },
    smsFollowupSend: {
      findUnique: jest.fn(async () => null),
      create: jest.fn(async () => ({ id: 'send-1', createdAt: new Date('2026-10-24T04:30:00.000Z') })),
      update: jest.fn(async () => ({})),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
  };
  const service = new SmsFollowupService(prisma as never, {
    sendFollowupToOrder,
  } as never);
  return { service, prisma, sendFollowupToOrder };
}

describe('SmsFollowupService tick', () => {
  const entered = new Date('2026-10-09T04:00:00.000Z');
  const dueNow = new Date('2026-10-24T04:30:00.000Z');

  it('does not text anyone while this database is a replica', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.isWritable.mockResolvedValue(false);
    await service.tick(dueNow);
    expect(prisma.smsFollowupConfig.findMany).not.toHaveBeenCalled();
    expect(sendFollowupToOrder).not.toHaveBeenCalled();
  });

  it('sends once when the order is due and records the send', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);

    await service.tick(dueNow);

    expect(sendFollowupToOrder).toHaveBeenCalledWith(
      ORG,
      'order-1',
      RULE.message,
      new Date('2026-10-24T04:30:00.000Z'),
    );
    expect(prisma.smsFollowupSend.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orderId: 'order-1',
          statusSlug: 'delivered',
          daysAfter: 15,
          status: 'sending',
          statusEnteredAt: entered,
        }),
      }),
    );
    expect(prisma.smsFollowupSend.findUnique).toHaveBeenCalledWith({
      where: {
        sms_followup_send_once: {
          organizationId: ORG,
          statusSlug: 'delivered',
          daysAfter: 15,
          orderId: 'order-1',
          statusEnteredAt: entered,
        },
      },
    });
    expect(prisma.smsFollowupSend.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'sent' }) }),
    );
    const activityWhere = prisma.orderActivity.findMany.mock.calls[0][0].where;
    expect(activityWhere.order).toMatchObject({ status: 'delivered', deletedAt: null });
    expect(activityWhere.order.activities.none.label).toBe('Status changed to delivered');
    expect(activityWhere.order.activities.none.createdAt.gte).toEqual(
      new Date('2026-10-09T18:00:00.000Z'),
    );
  });

  it('does not text again after a successful send', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);
    prisma.smsFollowupSend.findUnique.mockResolvedValue({
      id: 'send-1',
      status: 'sent',
      updatedAt: dueNow,
    });

    await service.tick(dueNow);

    expect(sendFollowupToOrder).not.toHaveBeenCalled();
    expect(prisma.smsFollowupSend.create).not.toHaveBeenCalled();
  });

  it('waits until the send hour', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);

    await service.tick(new Date('2026-10-23T20:00:00.000Z'));

    expect(sendFollowupToOrder).not.toHaveBeenCalled();
  });

  it('skips a bad phone without retrying it later', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);
    sendFollowupToOrder.mockRejectedValue(new BadRequestException('Invalid mobile number'));

    await service.tick(dueNow);

    expect(prisma.smsFollowupSend.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'skipped' }),
      }),
    );
  });

  it('retries a failed send', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);
    prisma.smsFollowupSend.findUnique.mockResolvedValue({
      id: 'send-1',
      status: 'failed',
      updatedAt: dueNow,
    });

    await service.tick(dueNow);

    expect(prisma.smsFollowupSend.updateMany).toHaveBeenCalled();
    expect(sendFollowupToOrder).toHaveBeenCalledTimes(1);
  });

  it('does not send when another process already claimed the row', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.orderActivity.findMany.mockResolvedValue([
      { orderId: 'order-1', createdAt: entered },
    ]);
    prisma.smsFollowupSend.create.mockRejectedValue({ code: 'P2002' });

    await service.tick(dueNow);

    expect(sendFollowupToOrder).not.toHaveBeenCalled();
  });

  it('does not send when the SMS gateway is off', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.smsIntegration.findUnique.mockResolvedValue({
      enabled: false,
      credentialsEnc: null,
    });

    await service.tick(dueNow);

    expect(prisma.orderActivity.findMany).not.toHaveBeenCalled();
    expect(sendFollowupToOrder).not.toHaveBeenCalled();
  });

  it('uses the create time when the order was born in that status', async () => {
    const { service, prisma, sendFollowupToOrder } = harness();
    prisma.order.findMany.mockResolvedValue([{ id: 'order-2', createdAt: entered }]);

    await service.tick(dueNow);

    expect(sendFollowupToOrder).toHaveBeenCalledWith(
      ORG,
      'order-2',
      RULE.message,
      new Date('2026-10-24T04:30:00.000Z'),
    );
    const bornWhere = prisma.order.findMany.mock.calls[0][0].where;
    expect(bornWhere.activities).toEqual({
      none: { label: 'Status changed to delivered' },
    });
  });
});
