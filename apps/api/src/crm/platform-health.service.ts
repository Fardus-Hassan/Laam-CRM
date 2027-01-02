import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const execFileAsync = promisify(execFile);

const CHECK_MS = 60_000;
const BOOT_GRACE_MS = 3 * 60_000;
const LAG_BYTES = 64 * 1024 * 1024;
const BACKUP_STATUS = '/var/lib/laam-backup/status.json';
const HA_ENV = '/etc/laam-ha.env';
const PSQL_CANDIDATES = [
  '/usr/pgsql-18/bin/psql',
  '/usr/lib/postgresql/18/bin/psql',
  '/usr/bin/psql',
];

type ReplicaRow = {
  state: string | null;
  lag_bytes: bigint | number | null;
};

export function replicaStatsHidden(rows: ReplicaRow[]): boolean {
  return rows.length > 0 && rows.every((row) => row.state == null);
}

export function replicaProblem(rows: ReplicaRow[]): 'stopped' | 'behind' | null {
  if (replicaStatsHidden(rows)) return null;
  if (rows.length === 0) return 'stopped';
  const streaming = rows.some((row) => row.state === 'streaming');
  if (!streaming) return 'stopped';
  const lag = rows.reduce((max, row) => {
    const value = Number(row.lag_bytes ?? 0);
    return value > max ? value : max;
  }, 0);
  if (lag > LAG_BYTES) return 'behind';
  return null;
}

@Injectable()
export class PlatformHealthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlatformHealthService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly startedAt = Date.now();
  private lastReplicaProblem: 'stopped' | 'behind' | null = null;
  private pendingReplicaProblem: 'stopped' | 'behind' | null = null;
  private pendingReplicaChecks = 0;
  private lastBackupAlert = '';
  private warnedHiddenStats = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.tick();
    }, CHECK_MS);
    if (typeof this.timer.unref === 'function') this.timer.unref();
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    try {
      if (!(await databaseIsWritable(this.prisma))) return;
      await this.checkReplica();
      await this.checkBackup();
    } catch (error) {
      this.logger.warn(
        `Platform health check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async checkReplica() {
    if (!existsSync(HA_ENV)) return;
    if (Date.now() - this.startedAt < BOOT_GRACE_MS) return;
    const rows = await this.readReplicaRows();
    if (!rows) return;
    const problem = replicaProblem(rows);
    if (!problem) {
      this.pendingReplicaProblem = null;
      this.pendingReplicaChecks = 0;
      if (this.lastReplicaProblem) {
        await this.notifySuperAdmins(
          'replica-ok',
          'Spare copy is healthy again',
          'The spare copy is following the main server again.',
        );
      }
      this.lastReplicaProblem = null;
      return;
    }
    if (this.pendingReplicaProblem !== problem) {
      this.pendingReplicaProblem = problem;
      this.pendingReplicaChecks = 1;
      return;
    }
    this.pendingReplicaChecks += 1;
    if (this.pendingReplicaChecks < 2 || problem === this.lastReplicaProblem) return;
    await this.notifySuperAdmins(
      problem === 'behind' ? 'replica-behind' : 'replica-stopped',
      problem === 'behind'
        ? 'Spare copy is behind'
        : 'Spare copy has stopped',
      problem === 'behind'
        ? 'The copy is running, but it is behind the main server.'
        : 'The spare server is not receiving new data from the main server.',
    );
    this.lastReplicaProblem = problem;
  }

  private async readReplicaRows(): Promise<ReplicaRow[] | null> {
    const fromFunction = await this.queryReplicaFunction();
    if (fromFunction && !replicaStatsHidden(fromFunction)) return fromFunction;

    const direct = await this.prisma.$queryRaw<ReplicaRow[]>`
      SELECT state, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS lag_bytes
      FROM pg_stat_replication
    `;
    if (!replicaStatsHidden(direct)) return direct;

    const privileged = await this.queryReplicaAsPostgres();
    if (privileged && !replicaStatsHidden(privileged)) return privileged;

    if (!this.warnedHiddenStats) {
      this.warnedHiddenStats = true;
      this.logger.warn('Replica status is hidden from the app database user; skipping copy alerts');
    }
    return null;
  }

  private async queryReplicaFunction(): Promise<ReplicaRow[] | null> {
    try {
      return await this.prisma.$queryRaw<ReplicaRow[]>`
        SELECT state, lag_bytes FROM laam_replica_status()
      `;
    } catch {
      return null;
    }
  }

  private async queryReplicaAsPostgres(): Promise<ReplicaRow[] | null> {
    const psql = PSQL_CANDIDATES.find((path) => existsSync(path));
    if (!psql) return null;
    try {
      const { stdout } = await execFileAsync(
        'sudo',
        [
          '-u',
          'postgres',
          psql,
          '-d',
          'postgres',
          '-Atc',
          "SELECT coalesce(state, ''), coalesce(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn), 0) FROM pg_stat_replication",
        ],
        { timeout: 8000 },
      );
      return stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [state, lag] = line.split('|');
          return {
            state: state || null,
            lag_bytes: Number(lag ?? 0),
          };
        });
    } catch {
      return null;
    }
  }

  private async checkBackup() {
    if (!existsSync(BACKUP_STATUS)) return;
    let status: { ok?: boolean; at?: string; message?: string };
    try {
      status = JSON.parse(readFileSync(BACKUP_STATUS, 'utf8')) as {
        ok?: boolean;
        at?: string;
        message?: string;
      };
    } catch {
      return;
    }
    const stamp = `${status.ok ? 'ok' : 'fail'}:${status.at ?? ''}`;
    if (!stamp || stamp === this.lastBackupAlert) return;
    if (status.ok) {
      this.lastBackupAlert = stamp;
      return;
    }
    await this.notifySuperAdmins(
      'backup-failed',
      'Nightly backup failed',
      status.message?.trim() || 'The database backup did not finish.',
    );
    this.lastBackupAlert = stamp;
  }

  private async notifySuperAdmins(hrefKey: string, title: string, body: string) {
    const admins = await this.prisma.user.findMany({
      where: { systemRole: 'super_admin', status: 'active' },
      select: { id: true, organizationId: true },
    });
    const platform = await this.prisma.organization.findFirst({
      where: { slug: 'platform' },
      select: { id: true },
    });
    const since = new Date(Date.now() - 30 * 60_000);
    for (const admin of admins) {
      const organizationId = admin.organizationId ?? platform?.id;
      if (!organizationId) continue;
      const recent = await this.prisma.notification.findFirst({
        where: {
          userId: admin.id,
          type: 'system',
          createdAt: { gte: since },
          href: { contains: hrefKey },
        },
        select: { id: true },
      });
      if (recent) continue;
      await this.notifications.create({
        organizationId,
        userId: admin.id,
        type: 'system',
        title,
        body,
        href: `/dashboard/notifications?ha=${hrefKey}`,
      });
    }
  }
}
