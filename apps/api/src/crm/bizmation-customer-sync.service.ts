import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import { databaseIsWritable } from '../prisma/database-role';
import { PrismaService } from '../prisma/prisma.service';
import {
  CUSTOMER_SYNC_BATCH,
  mergeCustomerTags,
  nextStatusColor,
  readBizCustomer,
  sameTags,
  statusSlug,
  type BizCustomerHit,
} from './bizmation-customer-sync.util';
import { decryptSecret } from './credentials-crypto.util';
import { normalizeBdPhone } from './phone.util';

const BIZ_BASE = 'https://api.bizmation.io/api/public/v1';
const RATE_PER_MINUTE = 110;
const MIN_REQUEST_GAP_MS = Math.ceil(60_000 / RATE_PER_MINUTE);

type Creds = { accessToken: string; apiToken: string };

type SyncJob = {
  id: string;
  organizationId: string;
  status: string;
  cursor: string;
  total: number;
  processed: number;
  updatedCount: number;
  unchangedCount: number;
  notFoundCount: number;
  failedCount: number;
  skippedCount: number;
  lastError: string | null;
  createdAt: Date;
  finishedAt: Date | null;
};

@Injectable()
export class BizmationCustomerSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BizmationCustomerSyncService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private pumping = false;
  private lastBizRequestAt = 0;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.pump();
    }, MIN_REQUEST_GAP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async getLatest(organizationId: string) {
    const job = await this.prisma.bizmationCustomerSyncJob.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
    return job ? this.mapJob(job) : null;
  }

  async start(organizationId: string) {
    const creds = await this.readOrgCreds(organizationId);
    if (!creds) throw new BadRequestException('Save Bizmation tokens first');

    const orderBusy = await this.prisma.bizmationImportJob.findFirst({
      where: { organizationId, status: { in: ['queued', 'running'] } },
      select: { id: true },
    });
    if (orderBusy) {
      throw new BadRequestException('Stop the order import before syncing customers');
    }

    const active = await this.prisma.bizmationCustomerSyncJob.findFirst({
      where: { organizationId, status: { in: ['queued', 'running', 'paused'] } },
      orderBy: { createdAt: 'desc' },
    });
    if (active?.status === 'paused') {
      const resumed = await this.prisma.bizmationCustomerSyncJob.update({
        where: { id: active.id },
        data: { status: 'queued', lastError: null },
      });
      void this.pump();
      return this.mapJob(resumed);
    }
    if (active) return this.mapJob(active);

    const total = await this.prisma.customer.count({ where: { organizationId } });
    if (total === 0) throw new BadRequestException('No customers to sync');

    const job = await this.prisma.bizmationCustomerSyncJob.create({
      data: {
        organizationId,
        status: 'queued',
        total,
      },
    });
    void this.pump();
    return this.mapJob(job);
  }

  async pause(organizationId: string, jobId: string) {
    const job = await this.prisma.bizmationCustomerSyncJob.findFirst({
      where: { id: jobId, organizationId },
    });
    if (!job) throw new NotFoundException('Customer sync not found');
    if (job.status !== 'queued' && job.status !== 'running') {
      return this.mapJob(job);
    }
    const paused = await this.prisma.bizmationCustomerSyncJob.update({
      where: { id: job.id },
      data: { status: 'paused' },
    });
    return this.mapJob(paused);
  }

  private async pump() {
    if (this.pumping) return;
    if (!(await databaseIsWritable(this.prisma))) return;
    this.pumping = true;
    try {
      const job = await this.prisma.bizmationCustomerSyncJob.findFirst({
        where: { status: { in: ['queued', 'running'] } },
        orderBy: { createdAt: 'asc' },
      });
      if (!job) return;
      await this.runBatch(job.id);
    } catch (err) {
      this.logger.error(
        `Bizmation customer sync failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.pumping = false;
    }
  }

  private async runBatch(jobId: string) {
    const job = await this.prisma.bizmationCustomerSyncJob.findUnique({
      where: { id: jobId },
    });
    if (!job || (job.status !== 'queued' && job.status !== 'running')) return;

    const creds = await this.readOrgCreds(job.organizationId);
    if (!creds) {
      await this.prisma.bizmationCustomerSyncJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          lastError: 'Missing Bizmation tokens',
          finishedAt: new Date(),
        },
      });
      return;
    }

    const marked = await this.prisma.bizmationCustomerSyncJob.updateMany({
      where: { id: job.id, status: { in: ['queued', 'running'] } },
      data: { status: 'running' },
    });
    if (!marked.count) return;

    const customers = await this.prisma.customer.findMany({
      where: {
        organizationId: job.organizationId,
        ...(job.cursor ? { id: { gt: job.cursor } } : {}),
      },
      orderBy: { id: 'asc' },
      take: CUSTOMER_SYNC_BATCH,
      select: { id: true, phoneNormalized: true, tags: true, status: true },
    });

    if (!customers.length) {
      await this.prisma.bizmationCustomerSyncJob.update({
        where: { id: job.id },
        data: { status: 'completed', finishedAt: new Date(), lastError: null },
      });
      return;
    }

    let updated = 0;
    let unchanged = 0;
    let notFound = 0;
    let failed = 0;
    let skipped = 0;

    const lookup = customers
      .map((row) => ({
        ...row,
        phone: normalizeBdPhone(row.phoneNormalized),
      }))
      .filter((row) => /^01\d{9}$/.test(row.phone));
    skipped = customers.length - lookup.length;

    if (lookup.length) {
      try {
        const hits = await this.fetchCustomers(
          creds,
          lookup.map((row) => row.phone),
        );
        const byPhone = new Map(hits.map((hit) => [hit.phone, hit]));
        for (const row of lookup) {
          const hit = byPhone.get(row.phone);
          if (!hit) {
            notFound += 1;
            continue;
          }
          const changed = await this.applyHit(job.organizationId, row, hit);
          if (changed) updated += 1;
          else unchanged += 1;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (
          message === 'RATE_LIMIT' ||
          message === 'RETRY' ||
          /fetch failed|network|ECONNRESET|ETIMEDOUT/i.test(message)
        ) {
          await this.prisma.bizmationCustomerSyncJob.update({
            where: { id: job.id },
            data: { lastError: 'Bizmation asked to wait. Sync will continue.' },
          });
          return;
        }
        if (message === 'UNAUTHORIZED') {
          await this.prisma.bizmationCustomerSyncJob.update({
            where: { id: job.id },
            data: {
              status: 'failed',
              lastError: 'Bizmation tokens were rejected',
              finishedAt: new Date(),
            },
          });
          return;
        }
        failed = lookup.length;
        await this.prisma.bizmationCustomerSyncJob.update({
          where: { id: job.id },
          data: { lastError: message.slice(0, 180) },
        });
      }
    }

    const latest = await this.prisma.bizmationCustomerSyncJob.findUnique({
      where: { id: job.id },
      select: { status: true },
    });
    if (!latest || (latest.status !== 'queued' && latest.status !== 'running')) {
      return;
    }

    const processed = job.processed + customers.length;
    const done = customers.length < CUSTOMER_SYNC_BATCH;
    await this.prisma.bizmationCustomerSyncJob.update({
      where: { id: job.id },
      data: {
        cursor: customers[customers.length - 1]!.id,
        processed,
        updatedCount: job.updatedCount + updated,
        unchangedCount: job.unchangedCount + unchanged,
        notFoundCount: job.notFoundCount + notFound,
        failedCount: job.failedCount + failed,
        skippedCount: job.skippedCount + skipped,
        status: done ? 'completed' : 'running',
        finishedAt: done ? new Date() : null,
        ...(failed ? {} : { lastError: null }),
      },
    });
  }

  private async applyHit(
    organizationId: string,
    row: { id: string; tags: string[]; status: string },
    hit: BizCustomerHit,
  ): Promise<boolean> {
    const catalogTags: string[] = [];
    for (const tag of hit.tags) {
      catalogTags.push(await this.ensureTag(organizationId, tag));
    }
    const nextTags = mergeCustomerTags(row.tags ?? [], catalogTags);
    const nextStatus = hit.status
      ? await this.ensureStatus(organizationId, hit.status)
      : row.status;
    const tagsSame = sameTags(row.tags ?? [], nextTags);
    const statusSame = nextStatus === row.status;
    if (tagsSame && statusSame) return false;
    await this.prisma.customer.updateMany({
      where: { id: row.id, organizationId },
      data: {
        ...(tagsSame ? {} : { tags: nextTags }),
        ...(statusSame ? {} : { status: nextStatus }),
      },
    });
    return true;
  }

  private async ensureTag(organizationId: string, label: string): Promise<string> {
    const existing = await this.prisma.orderFormOption.findFirst({
      where: {
        organizationId,
        kind: 'customer_tag',
        OR: [
          { label: { equals: label, mode: 'insensitive' } },
          { value: { equals: label, mode: 'insensitive' } },
        ],
      },
      select: { label: true, isActive: true, id: true },
    });
    if (existing) {
      if (!existing.isActive) {
        await this.prisma.orderFormOption.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
      }
      return existing.label;
    }
    const maxSort = await this.prisma.orderFormOption.aggregate({
      where: { organizationId, kind: 'customer_tag' },
      _max: { sortOrder: true },
    });
    try {
      const created = await this.prisma.orderFormOption.create({
        data: {
          organizationId,
          kind: 'customer_tag',
          value: label,
          label,
          isActive: true,
          sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
        },
      });
      return created.label;
    } catch {
      const again = await this.prisma.orderFormOption.findFirst({
        where: {
          organizationId,
          kind: 'customer_tag',
          value: label,
        },
        select: { label: true },
      });
      return again?.label ?? label;
    }
  }

  private async ensureStatus(organizationId: string, label: string): Promise<string> {
    const slug = statusSlug(label);
    const existing = await this.prisma.orgCustomerStatus.findFirst({
      where: {
        organizationId,
        OR: [
          { slug },
          { label: { equals: label, mode: 'insensitive' } },
        ],
      },
      select: { slug: true, isActive: true, id: true, deletedAt: true },
    });
    if (existing) {
      if (!existing.isActive || existing.deletedAt) {
        await this.prisma.orgCustomerStatus.update({
          where: { id: existing.id },
          data: { isActive: true, deletedAt: null },
        });
      }
      return existing.slug;
    }
    const count = await this.prisma.orgCustomerStatus.count({
      where: { organizationId, deletedAt: null },
    });
    try {
      const created = await this.prisma.orgCustomerStatus.create({
        data: {
          organizationId,
          slug,
          label,
          color: nextStatusColor(count),
          sortOrder: count,
          isActive: true,
          isSystem: false,
        },
      });
      return created.slug;
    } catch {
      const again = await this.prisma.orgCustomerStatus.findFirst({
        where: { organizationId, slug },
        select: { slug: true, id: true },
      });
      if (again) {
        await this.prisma.orgCustomerStatus.update({
          where: { id: again.id },
          data: { isActive: true, deletedAt: null },
        });
        return again.slug;
      }
      return slug;
    }
  }

  private async fetchCustomers(creds: Creds, phones: string[]): Promise<BizCustomerHit[]> {
    await this.pace();
    const url =
      `${BIZ_BASE}/customers?mobile=` + encodeURIComponent(phones.join(','));
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${creds.accessToken}`,
        'X-Api-Token': creds.apiToken,
      },
    });
    if (res.status === 401 || res.status === 403) throw new Error('UNAUTHORIZED');
    if (res.status === 429) throw new Error('RATE_LIMIT');
    if (res.status >= 500) throw new Error('RETRY');
    const json = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: unknown; message?: string }
      | null;
    if (!res.ok || !json?.success) {
      throw new Error(json?.message || `Bizmation HTTP ${res.status}`);
    }
    const rows = Array.isArray(json.data) ? json.data : [];
    const hits: BizCustomerHit[] = [];
    for (const row of rows) {
      const hit = readBizCustomer(row);
      if (hit) hits.push(hit);
    }
    return hits;
  }

  private async pace() {
    const elapsed = Date.now() - this.lastBizRequestAt;
    if (elapsed < MIN_REQUEST_GAP_MS) {
      await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_GAP_MS - elapsed));
    }
    this.lastBizRequestAt = Date.now();
  }

  private async readOrgCreds(organizationId: string): Promise<Creds | null> {
    const row = await this.prisma.bizmationImportConfig.findUnique({
      where: { organizationId },
      select: { credentialsEnc: true },
    });
    if (!row?.credentialsEnc) return null;
    try {
      const parsed = JSON.parse(decryptSecret(row.credentialsEnc)) as Creds;
      if (!parsed.accessToken || !parsed.apiToken) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private mapJob(job: SyncJob) {
    return {
      id: job.id,
      status: job.status,
      total: job.total,
      processed: job.processed,
      updatedCount: job.updatedCount,
      unchangedCount: job.unchangedCount,
      notFoundCount: job.notFoundCount,
      failedCount: job.failedCount,
      skippedCount: job.skippedCount,
      lastError: job.lastError,
      createdAt: job.createdAt.toISOString(),
      finishedAt: job.finishedAt?.toISOString() ?? null,
    };
  }
}
