import { UnauthorizedException } from '@nestjs/common';

import { encryptSecret } from './credentials-crypto.util';
import { CourierWebhookService } from './courier-webhook.service';
import { hashWebhookToken } from './courier-webhook.util';

const TOKEN = 'laam_cw_test_token';
const SECRET = 'webhook-secret-value';

function setup(opts?: { enabled?: boolean; provider?: 'pathao' | 'carrybee' }) {
  const row = {
    id: 'int1',
    organizationId: 'org1',
    provider: opts?.provider ?? 'pathao',
    enabled: opts?.enabled ?? true,
    webhookSecretEnc: encryptSecret(SECRET),
    webhookHandshakeEnc: null as string | null,
  };
  const prisma = {
    courierIntegration: {
      findUnique: jest.fn(async ({ where }: { where: { webhookTokenHash?: string } }) => {
        if (where.webhookTokenHash === hashWebhookToken(TOKEN)) return row;
        return null;
      }),
      update: jest.fn(async () => row),
    },
    order: {
      findFirst: jest.fn(async () => ({
        id: 'o1',
        orderNumber: '10011',
        courierConsignmentId: 'DL1',
      })),
    },
    courierWebhookLog: {
      create: jest.fn(async () => ({ id: 'log1' })),
      findMany: jest.fn(async () => []),
      deleteMany: jest.fn(async () => ({ count: 0 })),
    },
  };
  const pathaoSync = { syncOrder: jest.fn(async () => ({ updated: true, ok: true })) };
  const carrybeeSync = { syncOrder: jest.fn(async () => ({ updated: true, ok: true })) };
  const service = new CourierWebhookService(
    prisma as never,
    pathaoSync as never,
    carrybeeSync as never,
  );
  return { service, prisma, pathaoSync, carrybeeSync, row };
}

describe('CourierWebhookService', () => {
  it('answers Pathao handshake with 202 and the official reply header', async () => {
    const { service, pathaoSync } = setup();
    const result = await service.handle(
      'pathao',
      TOKEN,
      { 'x-pathao-signature': SECRET },
      { event: 'webhook_integration' },
    );
    expect(result.status).toBe(202);
    expect(result.headers['X-Pathao-Merchant-Webhook-Integration-Secret']).toBe(
      'f3992ecc-59da-4cbe-a049-a13da2018d51',
    );
    expect(pathaoSync.syncOrder).not.toHaveBeenCalled();
  });

  it('rejects a handshake with the wrong secret', async () => {
    const { service, pathaoSync } = setup();
    await expect(
      service.handle(
        'pathao',
        TOKEN,
        { 'x-pathao-signature': 'wrong' },
        { event: 'webhook_integration' },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(pathaoSync.syncOrder).not.toHaveBeenCalled();
  });

  it('rejects a status event with the wrong secret', async () => {
    const { service, pathaoSync } = setup();
    await expect(
      service.handle(
        'pathao',
        TOKEN,
        { 'x-pathao-signature': 'wrong' },
        { event: 'order.delivered', consignment_id: 'DL1' },
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(pathaoSync.syncOrder).not.toHaveBeenCalled();
  });

  it('re-reads Pathao instead of trusting the webhook payload', async () => {
    const { service, pathaoSync, prisma } = setup();
    const result = await service.handle(
      'pathao',
      TOKEN,
      { 'x-pathao-signature': SECRET },
      { event: 'order.delivered', consignment_id: 'DL1', collected_amount: 1 },
    );
    expect(result.status).toBe(202);
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          courierConsignmentId: 'DL1',
        }),
      }),
    );
    expect(pathaoSync.syncOrder).toHaveBeenCalledWith('org1', 'o1', {
      fromWebhook: true,
    });
  });

  it('records a failed live re-read instead of treating it as success', async () => {
    const { service, pathaoSync, prisma } = setup();
    pathaoSync.syncOrder.mockResolvedValueOnce({
      updated: false,
      ok: false,
      error: 'Pathao timeout',
    });
    const result = await service.handle(
      'pathao',
      TOKEN,
      { 'x-pathao-signature': SECRET },
      { event: 'order.delivered', consignment_id: 'DL1' },
    );
    expect(result.status).toBe(202);
    expect(prisma.courierIntegration.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ lastWebhookError: 'Pathao timeout' }),
      }),
    );
    expect(prisma.courierWebhookLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ result: 'failed' }),
      }),
    );
  });

  it('acks unknown consignments so the courier does not disable the webhook', async () => {
    jest.useFakeTimers();
    const { service, prisma, pathaoSync } = setup();
    prisma.order.findFirst.mockResolvedValue(null);
    const pending = service.handle(
      'pathao',
      TOKEN,
      { 'x-pathao-signature': SECRET },
      { event: 'order.delivered', consignment_id: 'MISSING' },
    );
    await jest.runAllTimersAsync();
    const result = await pending;
    jest.useRealTimers();
    expect(result.status).toBe(202);
    expect(result.body['accepted']).toBe(false);
    expect(pathaoSync.syncOrder).not.toHaveBeenCalled();
  });

  it('echoes Carrybee handshake header and syncs after a signed event', async () => {
    const { service, carrybeeSync } = setup({ provider: 'carrybee' });
    const handshake = await service.handle(
      'carrybee',
      TOKEN,
      {
        'x-cb-webhook-integration-header': 'cb-code',
        'x-carrybee-webhook-signature': SECRET,
      },
      { event: 'webhook_integration' },
    );
    expect(handshake.status).toBe(202);
    expect(handshake.headers['X-CB-Webhook-Integration-Header']).toBe('cb-code');

    const event = await service.handle(
      'carrybee',
      TOKEN,
      { 'x-carrybee-webhook-signature': SECRET },
      { event: 'order.paid', consignment_id: 'DL1' },
    );
    expect(event.status).toBe(202);
    expect(carrybeeSync.syncOrder).toHaveBeenCalledWith('org1', 'o1', {
      fromWebhook: true,
    });
  });
});
