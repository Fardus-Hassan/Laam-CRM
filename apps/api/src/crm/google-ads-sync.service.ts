import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleAdsService } from './google-ads.service';

const TICK_MS = 15 * 60 * 1000;

/** Pulls Google insights for orgs that turned the connection on. Off under jest. */
@Injectable()
export class GoogleAdsSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GoogleAdsSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly google: GoogleAdsService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    if (process.env['NODE_ENV'] === 'test') return;
    if (process.env['LAAM_TIKTOK_SYNC'] === '0' || process.env['LAAM_TIKTOK_SYNC'] === 'false') {
      this.logger.log('Google auto-sync disabled');
      return;
    }
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
    setTimeout(() => void this.tick(), 90_000).unref?.();
    this.logger.log('Google auto-sync every 3 hours');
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
      await this.google.syncEnabledOrganizations();
    } catch (error) {
      this.logger.error(`Google auto-sync tick failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }
}
