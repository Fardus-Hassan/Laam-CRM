import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { MetaAdsService } from './meta-ads.service';
import { MetaCapiService } from './meta-capi.service';

const TICK_MS = 15 * 60 * 1000;

/** Pulls Meta insights for orgs that turned the connection on. Off under jest. */
@Injectable()
export class MetaAdsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MetaAdsSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private adsSync = true;

  constructor(
    private readonly meta: MetaAdsService,
    private readonly capi: MetaCapiService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    if (process.env['NODE_ENV'] === 'test') return;
    this.adsSync = process.env['LAAM_META_SYNC'] !== '0' && process.env['LAAM_META_SYNC'] !== 'false';
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
    setTimeout(() => void this.tick(), 60_000).unref?.();
    this.logger.log(this.adsSync ? 'Meta auto-sync every 3 hours' : 'Meta auto-sync disabled');
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    if (this.running) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    this.running = true;
    try {
      if (this.adsSync) await this.meta.syncEnabledOrganizations();
    } catch (error) {
      this.logger.error(`Meta auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
    }
    try {
      await this.capi.retryWaiting();
    } catch (error) {
      this.logger.error(`Meta CAPI retry failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }
}
