import { Injectable, Logger } from '@nestjs/common';
import type { IncompleteReason } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { OrdersService, type CreateOrderInput } from './orders.service';

const LEGACY_REASON: Record<string, IncompleteReason> = {
  duplicate: 'repeat_order',
  blocked: 'blocked',
  other: 'other',
};

/**
 * Legacy "Failed orders" queue → Incomplete orders.
 * Pending rows are moved once per org into real `incomplete` orders so the
 * team manages everything from one place. Rows are claimed atomically, so
 * concurrent calls never create the same order twice.
 */
@Injectable()
export class FailedOrdersService {
  private readonly logger = new Logger(FailedOrdersService.name);
  private readonly migratedOrgs = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
  ) {}

  async migratePendingToIncomplete(organizationId: string): Promise<number> {
    if (this.migratedOrgs.has(organizationId)) return 0;

    const rows = await this.prisma.failedOrder.findMany({
      where: { organizationId, queueStatus: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });

    let moved = 0;
    for (const row of rows) {
      const claimed = await this.prisma.failedOrder.updateMany({
        where: { id: row.id, queueStatus: 'pending' },
        data: { queueStatus: 'migrating' },
      });
      if (claimed.count !== 1) continue;

      const payload = (row.payload ?? {}) as unknown as Partial<CreateOrderInput>;
      try {
        if (!payload.lineItems?.length) throw new Error('Stored payload has no products');
        const created = await this.orders.create(
          organizationId,
          {
            ...payload,
            lineItems: payload.lineItems,
            customerName: payload.customerName || row.customerName,
            customerPhone: payload.customerPhone || row.customerPhone,
            shippingAddress: payload.shippingAddress || row.address,
            shippingArea: payload.shippingArea || payload.district || 'Unknown',
            source: payload.source || 'website',
            paymentMethod: payload.paymentMethod || 'cod',
            deliveryCharge: payload.deliveryCharge ?? 0,
            discount: payload.discount ?? 0,
            status: 'incomplete',
            incompleteReason: LEGACY_REASON[row.failedType] ?? 'other',
            notes: [payload.notes, row.lastUpdateNote, 'Moved from the old Failed orders queue.']
              .filter((part) => part?.trim())
              .join('\n'),
          },
          { name: row.website ? `Website · ${row.website}` : 'Failed orders (legacy)' },
          { allowBlockedAsIncomplete: true },
        );
        await this.prisma.failedOrder.update({
          where: { id: row.id },
          data: {
            queueStatus: 'recovered',
            recoveredOrderId: created.id,
            recoveredAt: new Date(),
            lastUpdateNote: `Moved to Incomplete as ${created.orderNumber}`,
          },
        });
        moved += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Legacy failed order ${row.id} not moved: ${message}`);
        await this.prisma.failedOrder.update({
          where: { id: row.id },
          data: {
            queueStatus: 'dismissed',
            dismissedAt: new Date(),
            lastUpdateNote: `Could not move to Incomplete: ${message}`.slice(0, 500),
          },
        });
      }
    }

    if (rows.length < 500) this.migratedOrgs.add(organizationId);
    return moved;
  }
}
