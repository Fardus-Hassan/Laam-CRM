import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { SmsFollowupSettings, UpsertSmsFollowupPayload } from '@laam/types';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { SmsService } from './sms.service';
import {
  SMS_FOLLOWUP_SEND_CAP,
  SMS_FOLLOWUP_TICK_MS,
  followupEntryWindow,
  followupShouldSend,
  smsFollowupEnabled,
} from './sms-followup.util';

const STALE_CLAIM_MS = 15 * 60_000;

type DueOrder = { orderId: string; statusEnteredAt: Date };

/**
 * Sends one SMS per rule when an order has been in a chosen status for N days.
 * The gateway path is the same as a manual send. A unique send row stops a retry
 * or a second API process from texting the customer twice.
 */
@Injectable()
export class SmsFollowupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsFollowupService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
  ) {}

  onModuleInit() {
    if (!smsFollowupEnabled()) {
      this.logger.log('Delayed SMS follow-up disabled');
      return;
    }
    this.timer = setInterval(() => void this.tick(), SMS_FOLLOWUP_TICK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    setTimeout(() => void this.tick(), 60_000).unref?.();
    this.logger.log('Delayed SMS follow-up every 15 min');
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async getSettings(organizationId: string): Promise<SmsFollowupSettings> {
    const config = await this.prisma.smsFollowupConfig.findUnique({
      where: { organizationId },
      include: { rules: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!config) return { enabled: false, sendHour: 10, rules: [] };
    return {
      enabled: config.enabled,
      sendHour: config.sendHour,
      rules: config.rules.map((rule) => ({
        id: rule.id,
        statusSlug: rule.statusSlug,
        daysAfter: rule.daysAfter,
        message: rule.message,
        enabled: rule.enabled,
      })),
    };
  }

  async saveSettings(
    organizationId: string,
    input: UpsertSmsFollowupPayload,
  ): Promise<SmsFollowupSettings> {
    await this.prisma.$transaction(async (tx) => {
      const config = await tx.smsFollowupConfig.upsert({
        where: { organizationId },
        create: {
          organizationId,
          enabled: input.enabled,
          sendHour: input.sendHour,
        },
        update: { enabled: input.enabled, sendHour: input.sendHour },
      });
      const existing = await tx.smsFollowupRule.findMany({
        where: { organizationId },
        select: { id: true },
      });
      const slugs = [...new Set(input.rules.map((rule) => rule.statusSlug))];
      if (slugs.length) {
        const known = await tx.orgOrderStatus.findMany({
          where: { organizationId, slug: { in: slugs } },
          select: { slug: true },
        });
        const knownSlugs = new Set(known.map((row) => row.slug));
        const missing = slugs.find((slug) => !knownSlugs.has(slug));
        if (missing) {
          throw new BadRequestException(`Unknown order status: ${missing}`);
        }
      }
      const existingIds = new Set(existing.map((rule) => rule.id));
      const keep = new Set<string>();
      for (const [index, rule] of input.rules.entries()) {
        const data = {
          statusSlug: rule.statusSlug,
          daysAfter: rule.daysAfter,
          message: rule.message.trim(),
          enabled: rule.enabled,
          sortOrder: index,
        };
        if (rule.id && existingIds.has(rule.id)) {
          keep.add(rule.id);
          const updated = await tx.smsFollowupRule.updateMany({
            where: { id: rule.id, organizationId },
            data,
          });
          if (!updated.count) {
            throw new BadRequestException('Delayed SMS rule was not found');
          }
        } else {
          await tx.smsFollowupRule.create({
            data: { ...data, organizationId, configId: config.id },
          });
        }
      }
      const remove = [...existingIds].filter((id) => !keep.has(id));
      if (remove.length) {
        await tx.smsFollowupRule.deleteMany({
          where: { organizationId, id: { in: remove } },
        });
      }
    });
    return this.getSettings(organizationId);
  }

  async tick(now = new Date()): Promise<void> {
    if (this.running) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    this.running = true;
    try {
      const configs = await this.prisma.smsFollowupConfig.findMany({
        where: { enabled: true, organization: { status: { not: 'suspended' } } },
        include: { rules: { where: { enabled: true }, orderBy: { sortOrder: 'asc' } } },
      });
      for (const config of configs) {
        if (!config.rules.length) continue;
        try {
          await this.runOrg(config.organizationId, config.sendHour, config.rules, now);
        } catch (error) {
          this.logger.error(
            `Delayed SMS org ${config.organizationId} failed: ${errorText(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error(`Delayed SMS tick failed: ${errorText(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async runOrg(
    organizationId: string,
    sendHour: number,
    rules: Array<{
      id: string;
      statusSlug: string;
      daysAfter: number;
      message: string;
    }>,
    now: Date,
  ) {
    const gateway = await this.prisma.smsIntegration.findUnique({
      where: { organizationId },
      select: { enabled: true, credentialsEnc: true },
    });
    if (!gateway?.enabled || !gateway.credentialsEnc) {
      this.logger.warn(
        `Delayed SMS skipped for org ${organizationId}: SMS gateway is off`,
      );
      return;
    }

    let sent = 0;
    let failed = 0;
    for (const rule of rules) {
      const due = await this.dueOrders(organizationId, rule, sendHour, now);
      const batch = due.slice(0, SMS_FOLLOWUP_SEND_CAP);
      if (due.length > batch.length) {
        this.logger.warn(
          `Delayed SMS rule ${rule.id}: ${due.length - batch.length} left for the next pass`,
        );
      }
      for (const item of batch) {
        const outcome = await this.sendOne(organizationId, rule, item, now);
        if (outcome === 'sent') sent += 1;
        else if (outcome === 'failed') failed += 1;
      }
    }
    if (sent || failed) {
      this.logger.log(`Delayed SMS org ${organizationId}: ${sent} sent, ${failed} failed`);
    }
  }

  private async dueOrders(
    organizationId: string,
    rule: { id: string; statusSlug: string; daysAfter: number },
    sendHour: number,
    now: Date,
  ): Promise<DueOrder[]> {
    const label = statusLabel(rule.statusSlug);
    const window = followupEntryWindow(now, rule.daysAfter);
    const [activities, born] = await Promise.all([
      this.prisma.orderActivity.findMany({
        where: {
          organizationId,
          label,
          createdAt: { gte: window.start, lt: window.end },
          order: {
            organizationId,
            status: rule.statusSlug,
            deletedAt: null,
            // A later return to this status starts a new clock. The old stay is cancelled.
            activities: { none: { label, createdAt: { gte: window.end } } },
          },
        },
        select: { orderId: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.findMany({
        where: {
          organizationId,
          status: rule.statusSlug,
          deletedAt: null,
          createdAt: { gte: window.start, lt: window.end },
          activities: { none: { label } },
        },
        select: { id: true, createdAt: true },
      }),
    ]);

    const byOrder = new Map<string, Date>();
    for (const row of activities) {
      if (!byOrder.has(row.orderId)) byOrder.set(row.orderId, row.createdAt);
    }
    for (const row of born) {
      if (!byOrder.has(row.id)) byOrder.set(row.id, row.createdAt);
    }

    const due: DueOrder[] = [];
    for (const [orderId, statusEnteredAt] of byOrder) {
      if (
        followupShouldSend({
          statusEnteredAt,
          daysAfter: rule.daysAfter,
          sendHour,
          now,
        })
      ) {
        due.push({ orderId, statusEnteredAt });
      }
    }
    return due;
  }

  private async sendOne(
    organizationId: string,
    rule: { id: string; statusSlug: string; daysAfter: number; message: string },
    item: DueOrder,
    now: Date,
  ): Promise<'sent' | 'failed' | 'skipped' | 'busy'> {
    const claim = await this.claim(organizationId, rule, item, now);
    if (!claim) return 'busy';
    try {
      await this.sms.sendFollowupToOrder(
        organizationId,
        item.orderId,
        rule.message,
        claim.createdAt,
      );
      await this.prisma.smsFollowupSend.update({
        where: { id: claim.id },
        data: { status: 'sent', error: null, sentAt: new Date() },
      });
      return 'sent';
    } catch (error) {
      const message = errorText(error).slice(0, 500);
      const skipped = isPermanentSkip(error);
      await this.prisma.smsFollowupSend.update({
        where: { id: claim.id },
        data: { status: skipped ? 'skipped' : 'failed', error: message },
      });
      if (!skipped) {
        this.logger.warn(`Delayed SMS order ${item.orderId}: ${message}`);
      }
      return skipped ? 'skipped' : 'failed';
    }
  }

  /** Returns the send row when this process owns the send. */
  private async claim(
    organizationId: string,
    rule: { id: string; statusSlug: string; daysAfter: number },
    item: DueOrder,
    now: Date,
  ): Promise<{ id: string; createdAt: Date } | null> {
    const where = {
      sms_followup_send_once: {
        organizationId,
        statusSlug: rule.statusSlug,
        daysAfter: rule.daysAfter,
        orderId: item.orderId,
        statusEnteredAt: item.statusEnteredAt,
      },
    };
    const existing = await this.prisma.smsFollowupSend.findUnique({ where });
    if (!existing) {
      try {
        const created = await this.prisma.smsFollowupSend.create({
          data: {
            organizationId,
            ruleId: rule.id,
            statusSlug: rule.statusSlug,
            daysAfter: rule.daysAfter,
            orderId: item.orderId,
            statusEnteredAt: item.statusEnteredAt,
            status: 'sending',
          },
        });
        return { id: created.id, createdAt: created.createdAt };
      } catch (error) {
        if (isUniqueConflict(error)) return null;
        throw error;
      }
    }
    if (existing.status === 'sent' || existing.status === 'skipped') return null;
    const stale =
      existing.status === 'sending' &&
      now.getTime() - existing.updatedAt.getTime() >= STALE_CLAIM_MS;
    if (existing.status !== 'failed' && !stale) return null;
    const taken = await this.prisma.smsFollowupSend.updateMany({
      where: { id: existing.id, status: existing.status },
      data: { status: 'sending', error: null, ruleId: rule.id },
    });
    return taken.count ? { id: existing.id, createdAt: existing.createdAt } : null;
  }
}

export function statusLabel(statusSlug: string): string {
  return `Status changed to ${statusSlug}`;
}

function isPermanentSkip(error: unknown): boolean {
  return error instanceof BadRequestException && /invalid mobile/i.test(error.message);
}

function isUniqueConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
