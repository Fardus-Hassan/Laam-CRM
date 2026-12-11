import { BadRequestException } from '@nestjs/common';

import type { WebsiteIngestLogService } from './website-ingest-log.service';
import { OrdersService, incompleteSubmitOrderTime } from './orders.service';
import { shopperTimestamp, WebsiteOrdersIngestService } from './website-orders-ingest.service';

const store = {
  id: 'store-1',
  organizationId: 'org-1',
  name: 'Laam Shop',
  slug: 'laam-shop',
  platform: 'woocommerce',
  storeUrl: null,
};

function setup() {
  const record = jest.fn().mockResolvedValue(undefined);
  const websites = { markIngestError: jest.fn(), markIngestSuccess: jest.fn() };
  const service = new WebsiteOrdersIngestService(
    {} as never,
    {} as never,
    websites as never,
    {} as never,
    {} as never,
    {} as never,
    { record } as unknown as WebsiteIngestLogService,
  );
  const inner = jest.fn();
  (service as unknown as { ingestCanonicalInner: jest.Mock }).ingestCanonicalInner = inner;
  return { service, record, inner, websites };
}

const body = {
  externalOrderId: '1042',
  customerName: 'Karim',
  customerPhone: '01711112222',
  externalStatus: 'processing',
};

describe('website ingest log', () => {
  it('logs a created order with identity + order id', async () => {
    const { service, record, inner } = setup();
    inner.mockResolvedValue({ ok: true, duplicate: false, action: 'created', orderId: 'o1', unmatchedSkus: [] });

    await service.ingestCanonical(store, body, { channel: 'webhook' });

    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        websiteStoreId: 'store-1',
        organizationId: 'org-1',
        channel: 'webhook',
        result: 'created',
        orderId: 'o1',
        externalOrderId: '1042',
        customerPhone: '01711112222',
        externalStatus: 'processing',
      }),
    );
  });

  it('skips sync re-reads that changed nothing, keeps webhook duplicates', async () => {
    const { service, record, inner } = setup();
    inner.mockResolvedValue({ ok: true, duplicate: true, action: 'duplicate', unmatchedSkus: [] });

    await service.ingestCanonical(store, body, { channel: 'auto_sync' });
    await service.ingestCanonical(store, body, { channel: 'manual_sync' });
    expect(record).not.toHaveBeenCalled();

    await service.ingestCanonical(store, body, { channel: 'webhook' });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ result: 'duplicate' }));
  });

  it('logs a rejection with the reason and rethrows', async () => {
    const { service, record, inner } = setup();
    inner.mockRejectedValue(new BadRequestException('Invalid phone'));

    await expect(service.ingestCanonical(store, body, { channel: 'auto_sync' })).rejects.toThrow(
      'Invalid phone',
    );
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ result: 'rejected', message: 'Invalid phone', channel: 'auto_sync' }),
    );
  });

  it('logs a Woo order that cannot be mapped (no phone) as rejected', async () => {
    const { service, record, inner, websites } = setup();

    await expect(
      service.ingestWooCommerce(
        store,
        {
          id: 555,
          status: 'processing',
          billing: { first_name: 'Rahim', last_name: 'Uddin' },
          line_items: [{ name: 'Honey', quantity: 1, subtotal: '10', total: '10' }],
        },
        { channel: 'webhook' },
      ),
    ).rejects.toThrow('missing billing phone');

    expect(inner).not.toHaveBeenCalled();
    expect(websites.markIngestError).toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        result: 'rejected',
        externalOrderId: '555',
        externalStatus: 'processing',
        customerName: 'Rahim Uddin',
      }),
    );
  });
});

describe('shopper submit time', () => {
  const now = new Date('2026-10-01T06:00:00.000Z');

  it('accepts past shop times and tolerates small clock skew', () => {
    expect(shopperTimestamp('2026-09-30T15:00:00.000Z', now)?.toISOString()).toBe(
      '2026-09-30T15:00:00.000Z',
    );
    expect(shopperTimestamp('2026-10-01T06:02:00.000Z', now)).toBe(now);
  });

  it('rejects junk, far-future and absurdly old times', () => {
    expect(shopperTimestamp(undefined, now)).toBeUndefined();
    expect(shopperTimestamp('not a date', now)).toBeUndefined();
    expect(shopperTimestamp('2026-10-01T09:00:00.000Z', now)).toBeUndefined();
    expect(shopperTimestamp('1999-01-01T00:00:00.000Z', now)).toBeUndefined();
  });

  it('incomplete → real moves order time to the submit time, clamped to the lead', () => {
    const patch = (
      OrdersService.prototype as unknown as {
        incompleteTrackingPatch: (
          existing: {
            incompleteAt: Date;
            incompleteResolvedAt: null;
            incompleteReason: null;
            createdAt?: Date;
          },
          status: string,
          reason?: string,
          via?: string,
          resolvedAt?: Date,
        ) => { createdAt?: Date; orderDate?: Date; incompleteResolvedAt?: Date };
      }
    ).incompleteTrackingPatch;
    const lead = { incompleteAt: new Date('2026-09-30T10:00:00Z'), incompleteResolvedAt: null, incompleteReason: null };

    const submitted = patch(lead, 'pending', undefined, 'customer', new Date('2026-09-30T15:00:00Z'));
    expect(submitted.createdAt?.toISOString()).toBe('2026-09-30T15:00:00.000Z');
    expect(submitted.orderDate?.toISOString()).toBe('2026-09-30T15:00:00.000Z');

    const sameAsLead = incompleteSubmitOrderTime(
      lead.incompleteAt,
      new Date('2026-09-30T10:00:00Z'),
      new Date('2026-10-01T04:57:00Z'),
    );
    expect(sameAsLead.toISOString()).toBe('2026-10-01T04:57:00.000Z');

    const beforeLead = patch(lead, 'pending', undefined, 'customer', new Date('2026-09-30T09:00:00Z'));
    expect(Date.now() - (beforeLead.createdAt?.getTime() ?? 0)).toBeLessThan(5_000);

    const team = patch(lead, 'confirmed');
    expect(Date.now() - (team.createdAt?.getTime() ?? 0)).toBeLessThan(5_000);

    // Prior conversion already dated the row — reopen cleared resolvedAt; do not restamp.
    const alreadyDated = patch(
      {
        ...lead,
        createdAt: new Date('2026-09-30T15:00:00Z'),
      },
      'pending',
      undefined,
      'customer',
      new Date('2026-10-01T12:00:00Z'),
    );
    expect(alreadyDated.createdAt).toBeUndefined();
    expect(alreadyDated.orderDate).toBeUndefined();
    expect(alreadyDated.incompleteResolvedAt?.toISOString()).toBe('2026-10-01T12:00:00.000Z');
  });
});
