import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const ROLE_CACHE_MS = 3_000;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private roleCheckedAt = 0;
  private writable = false;
  private roleInflight: Promise<boolean> | null = null;
  private lastLoggedWritable: boolean | null = null;

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * False while this Postgres is a streaming replica (`pg_is_in_recovery`).
   * A failed check is also false, so a replica is never treated as the writer.
   */
  isWritable(): Promise<boolean> {
    const now = Date.now();
    if (now - this.roleCheckedAt < ROLE_CACHE_MS) return Promise.resolve(this.writable);
    if (this.roleInflight) return this.roleInflight;
    this.roleInflight = this.readWritable().finally(() => {
      this.roleInflight = null;
    });
    return this.roleInflight;
  }

  private async readWritable(): Promise<boolean> {
    try {
      const rows = await this.$queryRaw<Array<{ recovering: boolean }>>`
        SELECT pg_is_in_recovery() AS recovering
      `;
      this.writable = rows[0]?.recovering !== true;
    } catch (error) {
      this.writable = false;
      this.logger.warn(
        `Database role check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    this.roleCheckedAt = Date.now();
    if (this.lastLoggedWritable !== this.writable) {
      this.logger.log(
        this.writable
          ? 'Database is writable — background jobs allowed'
          : 'Database is a replica — background jobs paused',
      );
      this.lastLoggedWritable = this.writable;
    }
    return this.writable;
  }
}
