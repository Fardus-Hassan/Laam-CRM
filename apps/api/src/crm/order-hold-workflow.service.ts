import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import type { ActorLabel } from '../common/actor.util';
import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { OrdersService } from './orders.service';
import {
  addDaysToYmd,
  chunkArray,
  dhakaYmd,
  HOLD_IN_CHUNK,
  HOLD_SCAN_MS,
  shouldRunEodRevert,
  utcDateOnlyFromYmd,
} from './order-hold-workflow.util';

const SYSTEM_ACTOR: ActorLabel = { name: 'Hold workflow' };

@Injectable()
export class OrderHoldWorkflowService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderHoldWorkflowService.name);
  private scanTimer: ReturnType<typeof setInterval> | null = null;
  private lastEodYmd: string | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly orgOrderStatuses: OrgOrderStatusesService,
  ) {}

  onModuleInit() {
    this.scanTimer = setInterval(() => {
      void this.runScheduledTransitions();
    }, HOLD_SCAN_MS);
    if (typeof this.scanTimer.unref === 'function') this.scanTimer.unref();
    setTimeout(() => void this.runScheduledTransitions(), 60_000).unref?.();
  }

  onModuleDestroy() {
    if (this.scanTimer) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
  }

  /**
   * Same path as the background scanner.
   * One process at a time (`running`). Status changes are idempotent, so a
   * second API replica repeating a tick is safe. A long interactive transaction
   * used to sit open while each order was updated and then Prisma reported
   * "Transaction not found".
   */
  async runScheduledTransitions(): Promise<{
    promoted: number;
    reverted: number;
  }> {
    if (this.running) {
      return { promoted: 0, reverted: 0 };
    }
    if (!(await databaseIsWritable(this.prisma))) {
      return { promoted: 0, reverted: 0 };
    }
    this.running = true;
    try {
      const promoted = await this.promoteDueHoldOrders();
      let reverted = 0;
      const now = new Date();
      if (shouldRunEodRevert(now, this.lastEodYmd)) {
        const ymd = dhakaYmd(now);
        reverted = await this.revertUnresolvedHoldFollowup(ymd);
        this.lastEodYmd = ymd;
      }
      return { promoted, reverted };
    } catch (err) {
      this.logger.error(
        `Hold workflow tick failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { promoted: 0, reverted: 0 };
    } finally {
      this.running = false;
    }
  }

  /**
   * Due date reached: Hold → Hold Followup (call center queue for today).
   *
   * Start from Hold orders (usually small), then match due follow-ups in
   * chunks. Loading every open follow-up first blew past Postgres' 32767 bind
   * limit when tens of thousands of orphan rows existed.
   */
  private async promoteDueHoldOrders(): Promise<number> {
    const todayYmd = dhakaYmd();
    const dueOnOrBefore = utcDateOnlyFromYmd(todayYmd);
    let promoted = 0;

    try {
      const holdOrders = await this.prisma.order.findMany({
        where: {
          status: 'hold',
          deletedAt: null,
        },
        select: { id: true, organizationId: true, orderNumber: true },
      });
      if (holdOrders.length === 0) return 0;

      const holdIds = holdOrders.map((order) => order.id);
      const dueOrderIds = new Set<string>();
      for (const chunk of chunkArray(holdIds, HOLD_IN_CHUNK)) {
        const dueRows = await this.prisma.followup.findMany({
          where: {
            orderId: { in: chunk },
            skipped: false,
            followupStatus: { notIn: ['done', 'converted'] },
            scheduleDate: { lte: dueOnOrBefore },
          },
          select: { orderId: true },
        });
        for (const row of dueRows) {
          if (row.orderId) dueOrderIds.add(row.orderId);
        }
      }
      if (dueOrderIds.size === 0) return 0;

      const dueHoldOrders = holdOrders.filter((order) =>
        dueOrderIds.has(order.id),
      );

      const orgIds = [
        ...new Set(dueHoldOrders.map((order) => order.organizationId)),
      ];
      for (const organizationId of orgIds) {
        await this.orgOrderStatuses.ensureSeeded(organizationId);
      }

      for (const order of dueHoldOrders) {
        try {
          await this.orders.updateStatus(
            order.organizationId,
            order.id,
            'hold_followup',
            SYSTEM_ACTOR,
          );
          promoted += 1;
        } catch (err) {
          this.logger.warn(
            `Hold → Hold Followup skipped for ${order.orderNumber}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      this.logger.error(
        `Hold promotion scan failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (promoted > 0) {
      this.logger.log(`Promoted ${promoted} order(s) from Hold to Hold Followup`);
    }
    return promoted;
  }

  /**
   * Day end: unresolved Hold Followup → Hold with follow-up rescheduled for tomorrow.
   */
  private async revertUnresolvedHoldFollowup(todayYmd: string): Promise<number> {
    const tomorrowYmd = addDaysToYmd(todayYmd, 1);
    let reverted = 0;

    try {
      const stale = await this.prisma.order.findMany({
        where: {
          status: 'hold_followup',
          deletedAt: null,
        },
        select: { id: true, organizationId: true, orderNumber: true },
      });

      const orgIds = [...new Set(stale.map((order) => order.organizationId))];
      for (const organizationId of orgIds) {
        await this.orgOrderStatuses.ensureSeeded(organizationId);
      }

      for (const order of stale) {
        try {
          await this.orders.updateStatus(
            order.organizationId,
            order.id,
            'hold',
            SYSTEM_ACTOR,
            { followUpDate: tomorrowYmd },
          );
          reverted += 1;
        } catch (err) {
          this.logger.warn(
            `Hold Followup → Hold skipped for ${order.orderNumber}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      this.logger.error(
        `Hold Followup revert scan failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (reverted > 0) {
      this.logger.log(
        `Reverted ${reverted} unresolved Hold Followup order(s) to Hold (due ${tomorrowYmd})`,
      );
    }
    return reverted;
  }
}
