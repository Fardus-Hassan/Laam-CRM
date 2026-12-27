import {
  extractConsignmentId,
  extractMerchantOrderId,
  isCourierWebhookHandshake,
  secretsEqual,
} from './courier-webhook.util';

describe('courier webhook util', () => {
  it('reads consignment from Pathao and nested Carrybee payloads', () => {
    expect(extractConsignmentId({ consignment_id: 'DL1' })).toBe('DL1');
    expect(extractConsignmentId({ data: { consignment_id: 'CB9' } })).toBe('CB9');
    expect(extractMerchantOrderId({ merchant_order_id: '10011' })).toBe('10011');
    expect(extractMerchantOrderId({ invoice: '10011' })).toBe('');
    expect(extractMerchantOrderId({ data: { merchant_order_id: '10012' } })).toBe(
      '10012',
    );
  });

  it('detects Pathao and Carrybee handshake events', () => {
    expect(
      isCourierWebhookHandshake('pathao', { event: 'webhook_integration' }, {}),
    ).toBe(true);
    expect(
      isCourierWebhookHandshake(
        'carrybee',
        {},
        { 'x-cb-webhook-integration-header': 'abc' },
      ),
    ).toBe(true);
    expect(
      isCourierWebhookHandshake(
        'carrybee',
        { consignment_id: 'CB1', event: 'order.delivered' },
        { 'x-cb-webhook-integration-header': 'abc' },
      ),
    ).toBe(false);
  });

  it('compares webhook secrets without leaking length via early throw', () => {
    expect(secretsEqual('same-secret', 'same-secret')).toBe(true);
    expect(secretsEqual('same-secret', 'other-secret')).toBe(false);
    expect(secretsEqual('short', 'longer-secret')).toBe(false);
  });

});
