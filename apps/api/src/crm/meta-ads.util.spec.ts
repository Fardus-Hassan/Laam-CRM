import { BadRequestException } from '@nestjs/common';

import {
  addDaysYmd,
  assertNotMaskedSecret,
  buildCapiPurchase,
  buildRealSalesRows,
  capiCountsSale,
  changePercent,
  metaPhoneDigits,
  metaActionValue,
  normalizeAdAccountId,
  rate,
  safeGraphNext,
  uniqueAdAccountIds,
} from './meta-ads.util';

describe('meta ads helpers', () => {
  it('normalizes and de-duplicates ad account ids', () => {
    expect(normalizeAdAccountId('act_123456')).toBe('123456');
    expect(uniqueAdAccountIds(['123456', 'act_123456', '999'])).toEqual(['123456', '999']);
  });

  it('rejects a paging URL that leaves the Graph host', () => {
    expect(safeGraphNext('https://evil.example/next')).toBeNull();
    expect(safeGraphNext('https://graph.facebook.com/v23.0/next')?.hostname).toBe(
      'graph.facebook.com',
    );
  });

  it('reads omni_purchase before purchase', () => {
    expect(
      metaActionValue([
        { action_type: 'purchase', value: '2' },
        { action_type: 'omni_purchase', value: '5' },
      ]),
    ).toBe(5);
    expect(metaActionValue(null)).toBe(0);
  });

  it('computes rates without dividing by zero', () => {
    expect(rate(10, 0)).toBe(0);
    expect(rate(25, 100, 100)).toBe(25);
  });

  it('compares a period against the previous one', () => {
    expect(changePercent(40, 36)).toBe(11.11);
    expect(changePercent(0, 0)).toBe(0);
    expect(changePercent(5, 0)).toBeNull();
  });

  it('refuses a masked token', () => {
    expect(() => assertNotMaskedSecret('abc***xyz', 'Access token')).toThrow(BadRequestException);
    expect(() => assertNotMaskedSecret('', 'Access token')).not.toThrow();
  });

  it('shifts a calendar date by whole days', () => {
    expect(addDaysYmd('2026-10-08', -29)).toBe('2026-09-09');
  });

  it('counts every status and keeps courier-submitted orders after delivery', () => {
    const [row] = buildRealSalesRows(
      [
        {
          status: 'incomplete',
          amount: 100,
          utmCampaign: '120000000000000001',
          utmId: null,
          courierConsignmentId: null,
        },
        {
          status: 'delivered',
          amount: 500,
          utmCampaign: 'summer-sale',
          utmId: '120000000000000001',
          courierConsignmentId: 'CB-1',
        },
        {
          status: 'returned',
          amount: 200,
          utmCampaign: '120000000000000001',
          utmId: null,
          courierConsignmentId: 'PA-9',
        },
      ],
      [
        {
          campaignId: '120000000000000001',
          campaignName: 'Eid',
          adAccountId: '99',
          status: 'ACTIVE',
          dailyBudget: 1000,
          spend: 300,
          purchases: 4,
        },
      ],
    );
    expect(row?.orders).toBe(3);
    expect(row?.metaOrders).toBe(4);
    expect(row?.statuses.incomplete).toBe(1);
    expect(row?.statuses.delivered).toBe(1);
    expect(row?.statuses.returned).toBe(1);
    expect(row?.courierSubmitted).toBe(2);
    expect(row?.courierSubmittedAmount).toBe(700);
    expect(row?.spend).toBe(300);
    const unmatched = buildRealSalesRows(
      [
        {
          status: 'pending',
          amount: 50,
          utmCampaign: 'eid-name',
          utmId: null,
          courierConsignmentId: null,
        },
      ],
      [],
    );
    expect(unmatched[0]?.metaOrders).toBe(0);
    expect(unmatched[0]?.matched).toBe(false);
    expect(unmatched[0]?.campaignName).toBe('eid-name');
  });

  it('sends a purchase only for the chosen sale status', () => {
    expect(capiCountsSale('delivered', 'delivered')).toBe(true);
    expect(capiCountsSale('delivered', 'completed')).toBe(true);
    expect(capiCountsSale('delivered', 'confirmed')).toBe(false);
    expect(capiCountsSale('confirm', 'confirmed_2')).toBe(true);
    expect(capiCountsSale('confirm', 'delivered')).toBe(false);
  });

  it('hashes the phone and keeps the raw number out of the payload', () => {
    expect(metaPhoneDigits('01712345678')).toBe('8801712345678');
    const event = buildCapiPurchase({
      eventId: 'purchase_ord',
      eventTimeSec: 1_700_000_000,
      orderNumber: 'ORD-1',
      amount: 1500,
      phone: '01712345678',
      email: 'A@Example.com',
      customerName: 'Nusrat Jahan',
      district: 'Dhaka',
      clientIp: '1.2.3.4',
      landingUrl: 'https://shop.example/p?fbclid=IwAR12345678',
      contentIds: ['SKU-1'],
      numItems: 2,
    });
    const encoded = JSON.stringify(event);
    expect(encoded).not.toContain('01712345678');
    expect(encoded).not.toContain('A@Example.com');
    expect(event['action_source']).toBe('website');
    expect((event['user_data'] as { fbc: string }).fbc).toContain('IwAR12345678');
    expect((event['custom_data'] as { currency: string }).currency).toBe('BDT');
  });
});
