import { encryptSecret } from './credentials-crypto.util';
import { normalizeBdLocalMobile, SmsService } from './sms.service';

function setup(
  secrets: Record<string, unknown>,
  opts: { alreadySent?: boolean } = {},
) {
  const integration = {
    organizationId: 'org1',
    enabled: true,
    credentialsEnc: encryptSecret(JSON.stringify(secrets)),
    autoSmsOnStatusChange: true,
    statusSmsMap: { in_courier: 'in_courier' },
  };
  const prisma = {
    smsIntegration: {
      findUnique: jest.fn(async () => integration),
      update: jest.fn(async () => ({})),
    },
    smsTemplate: {
      count: jest.fn(async () => 1),
      findFirst: jest.fn(async () => ({
        message: 'Hi {customer_name} & co, {invoice_id}',
      })),
    },
    smsLog: {
      findFirst: jest.fn(async () => (opts.alreadySent ? { id: 'l0' } : null)),
      create: jest.fn(async () => ({ id: 'l1' })),
    },
    order: {
      findFirst: jest.fn(async ({ where }: { where: { id: string } }) => ({
        id: where.id,
        orderNumber: `ORD-${where.id}`,
        customerName: 'Rahim',
        customerPhone: '01712345678',
        courierConsignmentId: null,
        courierTrackingCode: null,
        referenceNo: null,
      })),
    },
    organization: { findUnique: jest.fn(async () => ({ name: 'Laam' })) },
    orderActivity: { create: jest.fn(async () => ({})) },
  };
  return { service: new SmsService(prisma as never), prisma };
}

describe('normalizeBdLocalMobile', () => {
  it.each([
    ['01712345678', '01712345678'],
    ['+8801712345678', '01712345678'],
    ['8801712345678', '01712345678'],
    ['1712345678', '01712345678'],
    ['017-1234-5678', '01712345678'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeBdLocalMobile(raw)).toBe(expected);
  });

  it.each(['0171234567', '01212345678', '12345'])('rejects %s', (raw) => {
    expect(normalizeBdLocalMobile(raw)).toBeNull();
  });
});

describe('SmsService dispatch', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeAll(() => {
    process.env['CREDENTIALS_ENCRYPTION_KEY'] ??= 'a'.repeat(64);
  });
  beforeEach(() => {
    fetchMock = jest.fn(
      async () => new Response('{"status":"SUCCESS"}', { status: 200 }),
    );
    global.fetch = fetchMock as never;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('URL-encodes the text in form POST bodies so "&" does not split params', async () => {
    const { service } = setup({
      apiUrl: 'https://sms.example/api',
      httpMethod: 'POST',
      paramsTemplate: 'to={mobile_number}&msg={sms_text}',
    });
    await service.sendToOrder('org1', 'o1', 'Tom & Jerry + 50%');
    const body = fetchMock.mock.calls[0][1].body as string;
    expect(new URLSearchParams(body).get('msg')).toBe('Tom & Jerry + 50%');
    expect(new URLSearchParams(body).get('to')).toBe('01712345678');
  });

  it('JSON-escapes the text when the gateway expects a JSON body', async () => {
    const { service } = setup({
      apiUrl: 'https://sms.example/api',
      httpMethod: 'POST',
      paramsTemplate: '{"to":"{mobile_number}","msg":"{sms_text}"}',
      headersJson: '{"Content-Type":"application/json"}',
    });
    await service.sendToOrder('org1', 'o1', 'Say "hi"');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.msg).toBe('Say "hi"');
  });

  it('skips an auto status SMS that was already sent for the order', async () => {
    const { service } = setup(
      {
        apiUrl: 'https://sms.example/api',
        httpMethod: 'GET',
        paramsTemplate: 'to={mobile_number}&msg={sms_text}',
      },
      { alreadySent: true },
    );
    await service.tryAutoSmsOnStatusChange('org1', 'o1', 'in_courier');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends bulk SMS and counts successes', async () => {
    const { service } = setup({
      apiUrl: 'https://sms.example/api',
      httpMethod: 'GET',
      paramsTemplate: 'to={mobile_number}&msg={sms_text}',
    });
    const res = await service.sendBulkToOrders(
      'org1',
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
      'Hi',
    );
    expect(res).toMatchObject({ successCount: 7, failedCount: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });
});
