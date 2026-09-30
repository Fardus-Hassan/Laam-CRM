import { BadRequestException } from '@nestjs/common';

import type { WebsiteIngestLogService } from './website-ingest-log.service';
import { WebsiteOrdersIngestService } from './website-orders-ingest.service';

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
