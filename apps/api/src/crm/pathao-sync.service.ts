import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { CourierIntegrationsService } from './courier-integrations.service';
import type { OrdersService } from './orders.service';
import { PathaoCourierService } from './pathao-courier.service';
import { NotificationsService } from './notifications.service';
import { OrderRealtimeService } from './order-realtime.service';

const TICK_MS = 60_000;
const BATCH_SIZE = 20;
/** Pause between Pathao info calls so a full batch stays under their rate limit. */
const REQUEST_GAP_MS = 400;
/** After HTTP 429, skip further Pathao calls until this window passes. */
const RATE_LIMIT_BACKOFF_MS = 5 * 60_000;
const TERMINAL_CRM = new Set([
  'delivered',
  'completed',
  'cancelled',
  'returned',
]);
/** Keep each org's pass short so one large org cannot starve the others. */
const SYNC_BUDGET_MS = 40_000;
/** Keep checking Delivered parcels until Pathao attaches a payment invoice. */
const SETTLE_WINDOW_DAYS = 45;

@Injectable()
export class PathaoSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PathaoSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private rateLimitedUntil = 0;
  private readonly lastOrgRun = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly integrations: CourierIntegrationsService,
    private readonly pathao: PathaoCourierService,
    @Inject(forwardRef(() => require('./orders.service').OrdersService))
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
    private readonly orderRealtime: OrderRealtimeService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, TICK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    // First pass shortly after boot
    setTimeout(() => void this.tick(), 15_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick() {
    if (this.running) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    if (Date.now() < this.rateLimitedUntil) return;
    this.running = true;
    try {
      const orgs = await this.integrations.listEnabledPathaoOrgs();
      const now = Date.now();
      for (const org of orgs) {
        const intervalMs = Math.max(60, org.syncIntervalSec || 180) * 1000;
        const last = this.lastOrgRun.get(org.organizationId) ?? 0;
        if (now - last < intervalMs) continue;
        this.lastOrgRun.set(org.organizationId, now);
        try {
          await this.syncOrganization(org.organizationId);
          await this.integrations.markSyncResult(org.organizationId, {
            ok: true,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `Pathao sync failed for ${org.organizationId}: ${message}`,
          );
          await this.integrations.markSyncResult(org.organizationId, {
            ok: false,
            error: message,
          });
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Sync one order (manual refresh / after book). */
  async syncOrder(
    organizationId: string,
    orderIdOrNumber: string,
  ): Promise<{ updated: boolean }> {
    const order = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }],
      },
    });
    if (!order?.courierConsignmentId || order.courierProvider !== 'pathao') {
      return { updated: false };
    }
    return this.syncOne(organizationId, order);
  }

  /** Status changes in one pass reach open browsers as one realtime event. */
  syncOrganization(organizationId: string): Promise<{ synced: number }> {
    return this.orderRealtime.batch(organizationId, () =>
      this.syncOrganizationPass(organizationId),
    );
  }

  private async syncOrganizationPass(
    organizationId: string,
  ): Promise<{ synced: number }> {
    const startedAt = Date.now();
    const staleBefore = new Date(startedAt - 90_000);
    const settleWindowStart = new Date(
      startedAt - SETTLE_WINDOW_DAYS * 86_400_000,
    );
    let synced = 0;
    // Synced rows get a fresh courierStatusSyncedAt, so each batch moves on.
    while (Date.now() - startedAt < SYNC_BUDGET_MS) {
      const rows = await this.prisma.order.findMany({
        where: {
          organizationId,
          courierProvider: 'pathao',
          courierConsignmentId: { not: null },
          AND: [
            {
              OR: [
                { status: { notIn: [...TERMINAL_CRM] } },
                // Delivered stays open until Pathao sends a payment invoice id.
                {
                  status: 'delivered',
                  courierBookedAt: { gte: settleWindowStart },
                  courierInvoiceId: null,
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
          amount: true,
          paymentStatus: true,
          courierConsignmentId: true,
          courierStatusSlug: true,
          courierStatus: true,
          courierInvoiceId: true,
        },
      });
      if (!rows.length) break;

      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        try {
          const result = await this.syncOne(organizationId, row);
          if (result.updated) synced += 1;
        } catch (err) {
          if (!this.isRateLimit(err)) throw err;
          this.rateLimitedUntil = Date.now() + RATE_LIMIT_BACKOFF_MS;
          this.logger.warn(
            'Pathao rate limit hit — pausing status sync for 5 minutes',
          );
          return { synced };
        }
        if (i < rows.length - 1) {
          await this.pause(REQUEST_GAP_MS);
        }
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
      amount?: number | null;
      paymentStatus?: string | null;
      courierConsignmentId: string | null;
      courierStatusSlug: string | null;
      courierStatus: string | null;
      courierInvoiceId?: string | null;
    },
  ): Promise<{ updated: boolean }> {
    if (!order.courierConsignmentId) return { updated: false };

    let info: Awaited<ReturnType<PathaoCourierService['getOrderInfo']>>;
    try {
      info = await this.pathao.getOrderInfo(
        organizationId,
        order.courierConsignmentId,
      );
    } catch (err) {
      if (this.isRateLimit(err)) throw err;
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Pathao sync skipped for ${order.orderNumber}: ${message}`,
      );
      // Avoid hammering the same missing/invalid consignment every tick.
      await this.prisma.order.update({
        where: { id: order.id },
        data: { courierStatusSyncedAt: new Date() },
      });
      return { updated: false };
    }
    const raw = info.orderStatusSlug || info.orderStatus;
    const mapped = await this.integrations.resolveStatusMapping(
      organizationId,
      'pathao',
      raw,
    );

    const statusChanged =
      order.courierStatusSlug !== mapped.slug ||
      order.courierStatus !== mapped.label;
    const invoiceId = info.invoiceId;
    const settles =
      order.status === 'delivered' &&
      Boolean(invoiceId) &&
      !order.courierInvoiceId &&
      mapped.slug !== 'paid_return';

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        courierStatus: mapped.label,
        courierStatusSlug: mapped.slug,
        courierStatusSyncedAt: new Date(),
      },
    });

    if (
      mapped.crmStatus &&
      mapped.crmStatus !== order.status &&
      !TERMINAL_CRM.has(order.status)
    ) {
      try {
        await this.orders.updateStatus(
          organizationId,
          order.id,
          mapped.crmStatus as Parameters<OrdersService['updateStatus']>[2],
          { name: 'Pathao sync' },
        );
      } catch (err) {
        this.logger.warn(
          `CRM status map skipped for ${order.orderNumber}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    if (settles && invoiceId) {
      try {
        await this.orders.updateStatus(
          organizationId,
          order.id,
          'completed',
          { name: 'Pathao sync' },
        );
        if (order.paymentStatus !== 'paid' && order.amount != null) {
          await this.orders.update(
            organizationId,
            order.id,
            { paymentStatus: 'paid', paidAmount: order.amount },
            { name: 'Pathao sync' },
          );
        }
        await this.prisma.order.update({
          where: { id: order.id },
          data: { courierInvoiceId: invoiceId },
        });
      } catch (err) {
        this.logger.warn(
          `Pathao invoice settle skipped for ${order.orderNumber}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    if (statusChanged || settles) {
      this.notifications.notifySafe({
        organizationId,
        type: 'courier_update',
        title: settles
          ? `${order.orderNumber}: Pathao invoice ${invoiceId}`
          : `${order.orderNumber}: ${mapped.label}`,
        body: settles
          ? `Pathao payment invoice ${invoiceId} → Completed`
          : `Pathao status → ${mapped.label}`,
        href: `/dashboard/orders/${order.orderNumber}`,
      });
    }

    return { updated: statusChanged || settles };
  }

  private isRateLimit(err: unknown): boolean {
    const message = err instanceof Error ? err.message : String(err);
    return /too many requests|\b429\b/i.test(message);
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
