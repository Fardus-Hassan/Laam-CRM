import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { decryptSecret } from './credentials-crypto.util';
import {
  buildCapiPurchase,
  capiCountsSale,
  capiEventIsFresh,
  graphUrl,
  metaErrorMessage,
} from './meta-ads.util';

const MAX_ATTEMPTS = 8;

@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Called after an order status change. Never throws. */
  async onStatusChange(organizationId: string, orderId: string, status: string): Promise<void> {
    try {
      const settings = await this.prisma.metaAdsSettings.findUnique({
        where: { organizationId },
        select: { saleBasis: true },
      });
      const basis = settings?.saleBasis === 'confirm' ? 'confirm' : 'delivered';
      if (!capiCountsSale(basis, status)) return;
      const eventId = `purchase_${orderId}`;
      const existing = await this.prisma.metaCapiDelivery.findUnique({
        where: { organizationId_eventId: { organizationId, eventId } },
      });
      if (existing?.status === 'sent' || existing?.status === 'skipped') return;
      const row = existing
        ? existing
        : await this.prisma.metaCapiDelivery.create({
            data: {
              organizationId,
              orderId,
              eventId,
              eventName: 'Purchase',
              status: 'pending',
            },
          });
      await this.dispatch(row.id);
    } catch (error) {
      this.logger.warn(
        `CAPI queue failed for order ${orderId}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  async retryWaiting(): Promise<void> {
    const rows = await this.prisma.metaCapiDelivery.findMany({
      where: { status: { in: ['pending', 'waiting', 'failed'] }, attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { updatedAt: 'asc' },
      take: 30,
      select: { id: true },
    });
    for (const row of rows) {
      await this.dispatch(row.id);
    }
  }

  async testPixel(pixelId: string, tokenEnc: string): Promise<{ ok: boolean; name: string | null; error?: string }> {
    const token = this.readToken(tokenEnc);
    const url = graphUrl(pixelId);
    url.searchParams.set('fields', 'name');
    url.searchParams.set('access_token', token);
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const body = (await response.json().catch(() => null)) as { name?: string; error?: unknown } | null;
    if (!response.ok || body?.error) {
      return { ok: false, name: null, error: metaErrorMessage(body, 'Meta rejected this Pixel') };
    }
    return { ok: true, name: body?.name?.trim() || pixelId };
  }

  private async dispatch(id: string): Promise<void> {
    const row = await this.prisma.metaCapiDelivery.findUnique({ where: { id } });
    if (!row || row.status === 'sent' || row.status === 'skipped') return;
    if (!capiEventIsFresh(row.createdAt)) {
      await this.mark(row.id, 'skipped', row.attempts, 'Older than 6 days, so Meta would reject it');
      return;
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      await this.mark(row.id, 'skipped', row.attempts, 'Stopped after repeated Meta errors');
      return;
    }
    const settings = await this.prisma.metaAdsSettings.findUnique({
      where: { organizationId: row.organizationId },
      select: { pixelId: true, capiTokenEnc: true, saleBasis: true },
    });
    if (!settings?.pixelId || !settings.capiTokenEnc) {
      await this.mark(row.id, 'waiting', row.attempts, null);
      return;
    }
    const order = await this.prisma.order.findFirst({
      where: { id: row.orderId, organizationId: row.organizationId, deletedAt: null },
      select: {
        orderNumber: true,
        amount: true,
        customerPhone: true,
        customerEmail: true,
        customerName: true,
        district: true,
        clientIp: true,
        landingUrl: true,
        itemsCount: true,
        lineItems: { select: { sku: true, productId: true } },
      },
    });
    if (!order) {
      await this.mark(row.id, 'skipped', row.attempts, 'Order was deleted');
      return;
    }
    try {
      const token = this.readToken(settings.capiTokenEnc);
      const event = buildCapiPurchase({
        eventId: row.eventId,
        eventTimeSec: Math.floor(Date.now() / 1000),
        orderNumber: order.orderNumber,
        amount: order.amount,
        phone: order.customerPhone,
        email: order.customerEmail,
        customerName: order.customerName,
        district: order.district,
        clientIp: order.clientIp,
        landingUrl: order.landingUrl,
        contentIds: order.lineItems.map((line) => line.sku || line.productId || '').filter(Boolean),
        numItems: order.itemsCount,
      });
      const url = graphUrl(`${settings.pixelId}/events`);
      url.searchParams.set('access_token', token);
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [event] }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => null)) as { events_received?: number; error?: unknown } | null;
      if (!response.ok || body?.error || !body?.events_received) {
        await this.mark(
          row.id,
          'failed',
          row.attempts + 1,
          metaErrorMessage(body, 'Meta did not accept the purchase'),
        );
        return;
      }
      await this.prisma.metaCapiDelivery.update({
        where: { id: row.id },
        data: { status: 'sent', sentAt: new Date(), attempts: row.attempts + 1, lastError: null },
      });
    } catch (error) {
      await this.mark(
        row.id,
        'failed',
        row.attempts + 1,
        error instanceof Error ? error.message.slice(0, 300) : 'Could not reach Meta',
      );
    }
  }

  private readToken(tokenEnc: string): string {
    const token = decryptSecret(tokenEnc).trim();
    if (!token) throw new Error('Saved Conversions API token is empty');
    return token;
  }

  private mark(id: string, status: string, attempts: number, lastError: string | null) {
    return this.prisma.metaCapiDelivery.update({
      where: { id },
      data: { status, attempts, lastError },
    });
  }
}
