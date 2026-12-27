import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeCourierService } from './carrybee-courier.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import type { OrdersService } from './orders.service';
import { NotificationsService } from './notifications.service';
import { OrderRealtimeService } from './order-realtime.service';

const BATCH_SIZE = 40;
const CONCURRENCY = 4;
const TERMINAL_CRM = new Set([
  'delivered',
  'completed',
  'cancelled',
  'returned',
]);
/** Keep each org's pass short so one large org cannot starve the others. */
const SYNC_BUDGET_MS = 40_000;
const CARRYBEE_SETTLED_SLUG = 'paid';
const SETTLE_WINDOW_DAYS = 45;

@Injectable()
export class CarrybeeSyncService {
  private readonly logger = new Logger(CarrybeeSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: CourierIntegrationsService,
    private readonly carrybee: CarrybeeCourierService,
    @Inject(forwardRef(() => require('./orders.service').OrdersService))
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
    private readonly orderRealtime: OrderRealtimeService,
  ) {}

  /** Sync one order (manual refresh / after book / webhook). */
  async syncOrder(
    organizationId: string,
    orderIdOrNumber: string,
    opts?: { fromWebhook?: boolean },
  ): Promise<{ updated: boolean; ok: boolean; error?: string }> {
    const order = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      },
    });
    if (!order?.courierConsignmentId || order.courierProvider !== 'carrybee') {
      return {
        updated: false,
        ok: false,
        error: 'Order has no Carrybee consignment',
      };
    }
    return this.syncOne(organizationId, order, opts);
  }

  /** Status changes in one pass reach open browsers as one realtime event. */
  syncOrganization(
    organizationId: string,
    staleMs = 90_000,
  ): Promise<{ synced: number }> {
    return this.orderRealtime.batch(organizationId, () =>
      this.syncOrganizationPass(organizationId, staleMs),
    );
  }

  private async syncOrganizationPass(
    organizationId: string,
    staleMs = 90_000,
  ): Promise<{ synced: number }> {
    const startedAt = Date.now();
    const staleBefore = new Date(startedAt - staleMs);
    const settleWindowStart = new Date(
      startedAt - SETTLE_WINDOW_DAYS * 86_400_000,
    );
    let synced = 0;
    // Synced rows get a fresh courierStatusSyncedAt, so each batch moves on.
    while (Date.now() - startedAt < SYNC_BUDGET_MS) {
      const rows = await this.prisma.order.findMany({
        where: {
          organizationId,
          courierProvider: 'carrybee',
          courierConsignmentId: { not: null },
          AND: [
            {
              OR: [
                { status: { notIn: [...TERMINAL_CRM] } },
                // Delivered → "Paid" (COD settled) still moves the order to Completed.
                {
                  status: 'delivered',
                  courierBookedAt: { gte: settleWindowStart },
                  OR: [
                    { courierStatusSlug: null },
                    { courierStatusSlug: { not: CARRYBEE_SETTLED_SLUG } },
                  ],
                },
              ],
            },
            {
              OR: [
                { courierStatusSyncedAt: null },
                { courierStatusSyncedAt: { lt: staleBefore } },
              ],
            },
          ],
        },
        orderBy: { courierStatusSyncedAt: 'asc' },
        take: BATCH_SIZE,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          courierConsignmentId: true,
          courierStatusSlug: true,
          courierStatus: true,
          amount: true,
          paymentStatus: true,
        },
      });
      if (!rows.length) break;

      for (let i = 0; i < rows.length; i += CONCURRENCY) {
        const chunk = rows.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          chunk.map((row) => this.syncOne(organizationId, row)),
        );
        synced += results.filter((r) => r.updated).length;
      }
      if (rows.length < BATCH_SIZE) break;
    }
    return { synced };
  }

  private async syncOne(
    organizationId: string,
    order: {
      id: string;
      orderNumber: string;
      status: string;
      courierConsignmentId: string | null;
      courierStatusSlug: string | null;
      courierStatus: string | null;
      amount?: number;
      paymentStatus?: string | null;
    },
    opts?: { fromWebhook?: boolean },
  ): Promise<{ updated: boolean; ok: boolean; error?: string }> {
    if (!order.courierConsignmentId) {
      return {
        updated: false,
        ok: false,
        error: 'Order has no Carrybee consignment',
      };
    }

    let info: Awaited<ReturnType<CarrybeeCourierService['getOrderDetails']>>;
    try {
      info = await this.carrybee.getOrderDetails(
        organizationId,
        order.courierConsignmentId,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Carrybee sync skipped for ${order.orderNumber}: ${message}`,
      );
      if (!opts?.fromWebhook) {
        await this.prisma.order.update({
          where: { id: order.id },
          data: { courierStatusSyncedAt: new Date() },
        });
      }
      return { updated: false, ok: false, error: message };
    }
    const raw = info.transferStatus;
    const mapped = await this.integrations.resolveStatusMapping(
      organizationId,
      'carrybee',
      raw,
    );

    const statusChanged =
      order.courierStatusSlug !== mapped.slug ||
      order.courierStatus !== mapped.label;

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        courierStatus: mapped.label,
        courierStatusSlug: mapped.slug,
        courierStatusSyncedAt: new Date(),
      },
    });

    const settles =
      order.status === 'delivered' && mapped.crmStatus === 'completed';
    if (
      mapped.crmStatus &&
      mapped.crmStatus !== order.status &&
      (!TERMINAL_CRM.has(order.status) || settles)
    ) {
      try {
        await this.orders.updateStatus(
          organizationId,
          order.id,
          mapped.crmStatus as Parameters<OrdersService['updateStatus']>[2],
          { name: 'Carrybee sync' },
        );
        // Carrybee "Paid" = COD settled to us; keep the payment record in step.
        if (
          mapped.crmStatus === 'completed' &&
          order.paymentStatus !== 'paid' &&
          order.amount != null
        ) {
          await this.orders.update(
            organizationId,
            order.id,
            { paymentStatus: 'paid', paidAmount: order.amount },
            { name: 'Carrybee sync' },
          );
        }
      } catch (err) {
        this.logger.warn(
          `CRM status map skipped for ${order.orderNumber}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    if (statusChanged) {
      this.orderRealtime.publish(organizationId, {
        reason: mapped.crmStatus && mapped.crmStatus !== order.status ? 'status' : 'updated',
        orderId: order.id,
        status: mapped.crmStatus ?? order.status,
      });
      this.notifications.notifySafe({
        organizationId,
        type: 'courier_update',
        title: `${order.orderNumber}: ${mapped.label}`,
        body: `Carrybee status → ${mapped.label}`,
        href: `/dashboard/orders/${order.orderNumber}`,
      });
    }

    return { updated: statusChanged, ok: true };
  }
}
