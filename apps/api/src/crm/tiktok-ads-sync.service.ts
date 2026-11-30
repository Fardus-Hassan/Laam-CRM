import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { TikTokAdsService } from './tiktok-ads.service';

const TICK_MS = 15 * 60 * 1000;

/** Pulls TikTok insights for orgs that turned the connection on. Off under jest. */
@Injectable()
export class TikTokAdsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TikTokAdsSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly tiktok: TikTokAdsService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    if (process.env['NODE_ENV'] === 'test') return;
    if (process.env['LAAM_TIKTOK_SYNC'] === '0' || process.env['LAAM_TIKTOK_SYNC'] === 'false') {
      this.logger.log('TikTok auto-sync disabled');
      return;
    }
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
    setTimeout(() => void this.tick(), 90_000).unref?.();
    this.logger.log('TikTok auto-sync every 3 hours');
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
      await this.tiktok.syncEnabledOrganizations();
    } catch (error) {
      this.logger.error(`TikTok auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }
}
