import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { IncompleteOrdersService } from './incomplete-orders.service';
import { WebsiteIntegrationsService, type WooSyncTarget } from './website-integrations.service';
import {
  WOO_AUTO_SYNC_LEASE_MS,
  WOO_AUTO_SYNC_MAX_PAGES,
  WOO_AUTO_SYNC_TICK_MS,
  wooAutoSyncConfig,
  wooAutoSyncProgress,
  wooAutoSyncWindowStart,
} from './woo-auto-sync.util';

/**
 * Re-pulls recently modified Woo orders for every connected store so a failed,
 * delayed or disabled webhook never loses an order. Same ingest path as the
 * webhook (idempotent by Woo order id).
 *
 * Multi-instance safe: each store is claimed with a DB lease
 * (`autoSyncLeaseUntil`) before syncing. Progress (`lastAutoSyncAt`) is
 * persisted, so a restart or outage is caught up from the last success.
 */
@Injectable()
export class WooAutoSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WooAutoSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly websites: WebsiteIntegrationsService,
    private readonly incomplete: IncompleteOrdersService,
  ) {}

  onModuleInit() {
    const config = wooAutoSyncConfig();
    if (!config.enabled) {
      this.logger.log('Woo auto-sync disabled');
      return;
    }
    this.timer = setInterval(() => void this.tick(), WOO_AUTO_SYNC_TICK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    setTimeout(() => void this.tick(), 45_000).unref?.();
    this.logger.log(`Woo auto-sync every ${config.intervalMinutes} min`);
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const intervalMs = wooAutoSyncConfig().intervalMinutes * 60_000;
      const targets = await this.websites.listAllWooSyncTargets();
      for (const target of targets) {
        try {
          await this.runStore(target, intervalMs);
        } catch (error) {
          this.logger.error(
            `Woo auto-sync ${target.store.name} (${target.store.id}) crashed: ${errorText(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error(`Woo auto-sync tick failed: ${errorText(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async runStore(target: WooSyncTarget, intervalMs: number) {
    const startedAt = new Date();
    const now = startedAt.getTime();

    // Claim: due (interval passed since last success) and not held by a live lease.
    const claimed = await this.prisma.websiteStore.updateMany({
      where: {
        id: target.store.id,
        enabled: true,
        AND: [
          { OR: [{ autoSyncLeaseUntil: null }, { autoSyncLeaseUntil: { lt: startedAt } }] },
          {
            OR: [
              { lastAutoSyncAt: null },
              { lastAutoSyncAt: { lte: new Date(now - intervalMs + 5_000) } },
            ],
          },
        ],
      },
      data: { autoSyncLeaseUntil: new Date(now + WOO_AUTO_SYNC_LEASE_MS) },
    });
    if (!claimed.count) return;

    const { summary, resumeFrom } = await this.incomplete.syncStore(
      target,
      wooAutoSyncWindowStart(target.lastAutoSyncAt, now),
      { channel: 'auto_sync', order: 'asc', maxPages: WOO_AUTO_SYNC_MAX_PAGES },
    );

    if (summary.error) {
      // Keep lastAutoSyncAt so the next run re-covers the gap; lease doubles as back-off.
      await this.prisma.websiteStore.update({
        where: { id: target.store.id },
        data: {
          autoSyncLeaseUntil: new Date(Date.now() + intervalMs),
          lastAutoSyncError: summary.error.slice(0, 500),
        },
      });
      this.logger.warn(`Woo auto-sync ${target.store.name}: ${summary.error}`);
      return;
    }

    const progress = wooAutoSyncProgress({
      startedAt,
      previous: target.lastAutoSyncAt,
      truncated: Boolean(summary.truncated),
      resumeFrom,
    });
    if (summary.truncated) {
      this.logger.warn(
        progress < startedAt
          ? `Woo auto-sync ${target.store.name}: backlog over page cap — continuing from ${progress.toISOString()}`
          : `Woo auto-sync ${target.store.name}: page cap hit without a resume cursor — some older changes may be skipped`,
      );
    }

    await this.prisma.websiteStore.update({
      where: { id: target.store.id },
      data: { autoSyncLeaseUntil: null, lastAutoSyncAt: progress, lastAutoSyncError: null },
    });
    if (summary.created || summary.failed) {
      this.logger.log(
        `Woo auto-sync ${target.store.name}: ${summary.fetched} checked, ${summary.created} recovered (missed webhook), ${summary.updated} updated, ${summary.failed} failed`,
      );
    }
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
