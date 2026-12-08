import { BadRequestException } from '@nestjs/common';

import { classifyWooStatus, mapWooCommercePayload, wooGmtDate } from './website-order-mapper';

describe('mapWooCommercePayload', () => {
  it('maps WooCommerce order payload to canonical shape', () => {
    const canonical = mapWooCommercePayload({
      id: 1042,
      status: 'processing',
      shipping_total: '80.00',
      discount_total: '0',
      payment_method_title: 'Cash on delivery',
      billing: {
        first_name: 'Rahim',
        last_name: 'Uddin',
        phone: '01711112222',
        email: 'rahim@example.com',
        address_1: 'House 1',
        city: 'Dhaka',
        state: 'Dhaka',
      },
      shipping: {},
      line_items: [
        { name: 'Jafran', sku: 'JF-1', quantity: 2, subtotal: '1000', total: '1000' },
      ],
      meta_data: [{ key: 'utm_source', value: 'facebook' }],
    });

    expect(canonical.externalOrderId).toBe('1042');
    expect(canonical.customerPhone).toBe('01711112222');
    expect(canonical.customerName).toBe('Rahim Uddin');
    expect(canonical.lineItems[0]?.sku).toBe('JF-1');
    expect(canonical.utmSource).toBe('facebook');
    expect(canonical.deliveryCharge).toBe(80);
    expect(canonical.paymentMethod).toBe('cod');
    expect(canonical.status).toBe('pending');
  });

  it('maps Laam plugin landing attribution and falls back to URL query', () => {
    const base = {
      id: 7,
      status: 'checkout-progress',
      billing: { first_name: 'Fahad', phone: '01711112222', address_1: 'X' },
      line_items: [{ name: 'P', quantity: 1, subtotal: '100', total: '100' }],
    };
    const landing = 'https://laambd.shop/?utm_source=fb&utm_medium=paid&utm_campaign=eid&fbclid=abc&x=1';

    const withMeta = mapWooCommercePayload({
      ...base,
      meta_data: [
        { key: 'laam_landing_url', value: landing },
        { key: 'laam_referrer', value: 'https://m.facebook.com/' },
        { key: 'laam_utm_campaign', value: 'eid-meta' },
      ],
    });
    expect(withMeta.landingUrl).toBe(landing);
    expect(withMeta.referrerUrl).toBe('https://m.facebook.com/');
    expect(withMeta.utmCampaign).toBe('eid-meta');
    expect(withMeta.utmSource).toBe('fb');
    expect(withMeta.utmMedium).toBe('paid');

    const unsafe = mapWooCommercePayload({
      ...base,
      meta_data: [{ key: 'laam_landing_url', value: 'javascript:alert(1)' }],
    });
    expect(unsafe.landingUrl).toBeUndefined();
  });

  it('normalizes Woo payment slug and Bangla COD title to CRM values', () => {
    expect(
      mapWooCommercePayload({
        id: 2,
        payment_method: 'cod',
        payment_method_title: 'ক্যাশ অন ডেলিভারি',
        billing: { first_name: 'A', phone: '01700000001', address_1: 'X' },
        shipping: {},
        line_items: [{ name: 'P', quantity: 1, subtotal: '10', total: '10' }],
      }).paymentMethod,
    ).toBe('cod');

    expect(
      mapWooCommercePayload({
        id: 3,
        payment_method: 'bkash',
        payment_method_title: 'bKash',
        billing: { first_name: 'A', phone: '01700000002', address_1: 'X' },
        shipping: {},
        line_items: [{ name: 'P', quantity: 1, subtotal: '10', total: '10' }],
      }).paymentMethod,
    ).toBe('bkash');
  });

  it('maps Woo pending payment → incomplete and processing → pending', () => {
    expect(
      mapWooCommercePayload({
        id: 133,
        status: 'pending',
        billing: { first_name: 'A', phone: '01700000010', address_1: 'X' },
        shipping: {},
        line_items: [{ name: 'Honey', quantity: 1, subtotal: '100', total: '100' }],
      }).status,
    ).toBe('incomplete');

    expect(
      mapWooCommercePayload({
        id: 134,
        status: 'processing',
        billing: { first_name: 'A', phone: '01700000010', address_1: 'X' },
        shipping: {},
        line_items: [{ name: 'Honey', quantity: 1, subtotal: '100', total: '100' }],
      }).status,
    ).toBe('pending');
  });

  it('parks every non-processing Woo status in Incomplete with a reason', () => {
    const cases: Array<[string, string, string | undefined]> = [
      ['processing', 'pending', undefined],
      ['completed', 'pending', undefined],
      ['checkout-in-progress', 'incomplete', 'checkout_in_progress'],
      ['wc-checkout_in_progress', 'incomplete', 'checkout_in_progress'],
      ['cip', 'incomplete', 'checkout_in_progress'],
      ['checkout-draft', 'incomplete', 'checkout_in_progress'],
      ['abandoned-checkout', 'incomplete', 'abandoned'],
      ['page-visit', 'incomplete', 'page_visit'],
      ['wc-page-visit', 'incomplete', 'page_visit'],
      ['blocked-repeat-order', 'incomplete', 'repeat_order'],
      ['blocked', 'incomplete', 'repeat_order'],
      ['blocked-origin', 'incomplete', 'blocked_origin'],
      ['blocked-noad', 'incomplete', 'blocked_noad'],
      ['blocked-bot', 'incomplete', 'blocked_bot'],
      ['blocked-ip', 'incomplete', 'blocked_ip'],
      ['ip-blocked', 'incomplete', 'blocked_ip'],
      ['cancelled', 'incomplete', 'cancelled'],
      ['failed', 'incomplete', 'cancelled'],
      ['pending', 'incomplete', 'pending_payment'],
      ['on-hold', 'incomplete', 'pending_payment'],
      ['some-new-status', 'pending', undefined],
    ];
    for (const [woo, status, reason] of cases) {
      const got = classifyWooStatus(woo);
      expect({ woo, status: got.status, reason: got.incompleteReason }).toEqual({
        woo,
        status,
        reason,
      });
    }
    expect(classifyWooStatus('')).toEqual({ status: 'pending' });
    expect(classifyWooStatus('wc-blocked-ip').externalStatus).toBe('blocked-ip');
  });

  it('carries reason + external status onto the canonical payload', () => {
    const canonical = mapWooCommercePayload({
      id: 77,
      status: 'checkout-in-progress',
      billing: { first_name: 'A', phone: '01700000011', address_1: 'X' },
      shipping: {},
      line_items: [{ name: 'Honey', quantity: 1, subtotal: '100', total: '100' }],
    });
    expect(canonical.status).toBe('incomplete');
    expect(canonical.incompleteReason).toBe('checkout_in_progress');
    expect(canonical.externalStatus).toBe('checkout-in-progress');
  });

  it('uses billing address when shipping fields are empty strings', () => {
    const canonical = mapWooCommercePayload({
      id: 55,
      customer_ip_address: '203.0.113.10',
      billing: {
        first_name: 'Aktarul',
        last_name: 'Naser',
        phone: '01713025848',
        address_1: 'c/o Abdul Karim, Companiganj, Noakhali',
        city: '',
        state: '',
      },
      shipping: {
        address_1: '',
        address_2: '',
        city: '',
        state: '',
        postcode: '',
        country: '',
      },
      line_items: [{ name: 'Honey', quantity: 1, subtotal: '980', total: '980' }],
    });

    expect(canonical.shippingAddress).toContain('Companiganj');
    expect(canonical.shippingAddress).not.toBe('Address not provided');
    expect(canonical.clientIp).toBe('203.0.113.10');
  });

  it('reads Woo GMT dates as UTC and takes submit time from date_paid', () => {
    const base = {
      id: 90,
      billing: { first_name: 'A', phone: '01700000012', address_1: 'X' },
      line_items: [{ name: 'Honey', quantity: 1, subtotal: '100', total: '100' }],
      date_created: '2026-09-30T08:00:00',
      date_created_gmt: '2026-09-30T02:00:00',
    };
    const processing = mapWooCommercePayload({
      ...base,
      status: 'processing',
      date_paid_gmt: '2026-09-30T18:30:00',
    });
    expect(processing.orderDate).toBe('2026-09-30T02:00:00.000Z');
    expect(processing.submittedAt).toBe('2026-09-30T18:30:00.000Z');

    const unpaid = mapWooCommercePayload({ ...base, status: 'completed' });
    expect(unpaid.submittedAt).toBeUndefined();

    const lead = mapWooCommercePayload({ ...base, status: 'checkout-in-progress' });
    expect(lead.submittedAt).toBeUndefined();
    expect(lead.orderDate).toBe('2026-09-30T02:00:00.000Z');
  });

  it('never marks COD as paid even though Woo stamps date_paid on processing', () => {
    const base = {
      id: 91,
      status: 'processing',
      total: '1150',
      date_paid: '2026-09-30T20:00:00',
      date_paid_gmt: '2026-09-30T14:00:00',
      billing: { first_name: 'A', phone: '01700000013', address_1: 'X' },
      line_items: [{ name: 'Honey', quantity: 1, subtotal: '1150', total: '1150' }],
    };
    const cod = mapWooCommercePayload({
      ...base,
      payment_method: 'cod',
      payment_method_title: 'Cash on delivery',
    });
    expect(cod.paymentMethod).toBe('cod');
    expect(cod.paidAmount).toBeUndefined();

    expect(mapWooCommercePayload(base).paidAmount).toBeUndefined();

    expect(mapWooCommercePayload({ ...base, payment_method: 'bkash' }).paidAmount).toBe(1150);
    expect(
      mapWooCommercePayload({ ...base, payment_method: 'bkash', date_paid: null, date_paid_gmt: null })
        .paidAmount,
    ).toBeUndefined();
  });

  it('wooGmtDate keeps explicit offsets and drops junk', () => {
    expect(wooGmtDate('2026-09-30T02:00:00+06:00')).toBe('2026-09-29T20:00:00.000Z');
    expect(wooGmtDate('nope')).toBeUndefined();
    expect(wooGmtDate(null)).toBeUndefined();
  });

  it('rejects WooCommerce payload without phone', () => {
    expect(() =>
      mapWooCommercePayload({
        id: 1,
        billing: { first_name: 'A' },
        line_items: [{ name: 'P', quantity: 1, subtotal: '10', total: '10' }],
      }),
    ).toThrow(BadRequestException);
  });
});
