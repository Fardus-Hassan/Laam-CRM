import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { IncompleteOrdersService } from './incomplete-orders.service';
import { WebsiteIntegrationsService, type WooSyncTarget } from './website-integrations.service';
import {
  WOO_AUTO_SYNC_LEASE_MS,
  WOO_AUTO_SYNC_MAX_PAGES,
  WOO_AUTO_SYNC_TICK_MS,
  WOO_FAST_SYNC_MAX_PAGES,
  WOO_RECONCILE_INTERVAL_MS,
  wooAutoSyncConfig,
  wooFastWindowStart,
  wooReconcileWindowStart,
} from './woo-auto-sync.util';

/**
 * Two-layer safety net for missed Woo webhooks. The webhook stays the primary
 * path. Every few minutes the API pulls only recent changes, newest first, so
 * a miss is retried for two hours. About once an hour it reconciles the last
 * 3 days, newest first, in case the short window or the page cap dropped one.
 *
 * Runs on the API process (not while someone has the page open). Multi-instance
 * safe: each store is claimed with `autoSyncLeaseUntil` before either pass.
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
    this.logger.log(
      `Woo auto-sync every ${config.intervalMinutes} min (last 2 hours), reconcile last 3 days hourly`,
    );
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
          const reconciled = await this.runStore(target, {
            kind: 'reconcile',
            dueBefore: new Date(Date.now() - WOO_RECONCILE_INTERVAL_MS + 5_000),
            modifiedAfter: wooReconcileWindowStart(),
            maxPages: WOO_AUTO_SYNC_MAX_PAGES,
            backoffMs: intervalMs,
          });
          if (reconciled) continue;
          await this.runStore(target, {
            kind: 'quick',
            dueBefore: new Date(Date.now() - intervalMs + 5_000),
            modifiedAfter: wooFastWindowStart(),
            maxPages: WOO_FAST_SYNC_MAX_PAGES,
            backoffMs: intervalMs,
          });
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

  /** Claims the store, pulls, then releases. Returns false when this pass was not due. */
  private async runStore(
    target: WooSyncTarget,
    pass: {
      kind: 'quick' | 'reconcile';
      dueBefore: Date;
      modifiedAfter: Date;
      maxPages: number;
      backoffMs: number;
    },
  ): Promise<boolean> {
    const startedAt = new Date();
    const due =
      pass.kind === 'reconcile'
        ? [{ lastAutoReconcileAt: null }, { lastAutoReconcileAt: { lte: pass.dueBefore } }]
        : [{ lastAutoSyncAt: null }, { lastAutoSyncAt: { lte: pass.dueBefore } }];

    const claimed = await this.prisma.websiteStore.updateMany({
      where: {
        id: target.store.id,
        enabled: true,
        AND: [
          { OR: [{ autoSyncLeaseUntil: null }, { autoSyncLeaseUntil: { lt: startedAt } }] },
          { OR: due },
        ],
      },
      data: { autoSyncLeaseUntil: new Date(startedAt.getTime() + WOO_AUTO_SYNC_LEASE_MS) },
    });
    if (!claimed.count) return false;

    const label = pass.kind === 'reconcile' ? 'Woo reconcile' : 'Woo auto-sync';
    const { summary } = await this.incomplete.syncStore(target, pass.modifiedAfter, {
      channel: 'auto_sync',
      order: 'desc',
      maxPages: pass.maxPages,
    });

    if (summary.error) {
      await this.prisma.websiteStore.update({
        where: { id: target.store.id },
        data: {
          autoSyncLeaseUntil: new Date(Date.now() + pass.backoffMs),
          lastAutoSyncError: summary.error.slice(0, 500),
        },
      });
      this.logger.warn(`${label} ${target.store.name}: ${summary.error}`);
      return true;
    }

    if (summary.truncated) {
      this.logger.warn(
        `${label} ${target.store.name}: page cap hit — newer orders were kept; the hourly 3-day check covers the rest`,
      );
    }

    await this.prisma.websiteStore.update({
      where: { id: target.store.id },
      data: {
        autoSyncLeaseUntil: null,
        lastAutoSyncAt: startedAt,
        lastAutoSyncError: null,
        ...(pass.kind === 'reconcile' ? { lastAutoReconcileAt: startedAt } : {}),
      },
    });
    if (summary.created || summary.failed || pass.kind === 'reconcile') {
      this.logger.log(
        `${label} ${target.store.name}: ${summary.fetched} checked, ${summary.created} recovered (missed webhook), ${summary.updated} updated, ${summary.failed} failed`,
      );
    }
    return true;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
