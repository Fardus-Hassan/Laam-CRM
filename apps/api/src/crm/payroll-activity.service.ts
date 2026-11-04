import { Injectable, Logger } from '@nestjs/common';
import type {
  ListPayrollActivitiesQuery,
  PayrollActivity,
  PayrollActivityEntityType,
  PayrollActivityListResult,
} from '@laam/types';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

type Client = PrismaService | Prisma.TransactionClient;

export type PayrollActivityInput = {
  organizationId: string;
  entityType: PayrollActivityEntityType;
  entityId?: string | null;
  yearMonth?: string | null;
  action: string;
  label: string;
  description?: string | null;
  actorUserId?: string | null;
};

/** Last 4 characters only, e.g. "•••• 7890". Never log full account numbers. */
export function maskAccount(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const tail = raw.replace(/[^0-9A-Za-z]/g, '').slice(-4);
  return raw.length <= 4 ? '••••' : `•••• ${tail}`;
}

/** "a → b" lines for the fields that changed. */
export function describeChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>,
): string | null {
  const lines: string[] = [];
  for (const [key, label] of Object.entries(labels)) {
    if (!(key in after)) continue;
    const from = before[key];
    const to = after[key];
    if (JSON.stringify(from ?? null) === JSON.stringify(to ?? null)) continue;
    const show = (v: unknown) =>
      v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    lines.push(`${label}: ${show(from)} → ${show(to)}`);
  }
  return lines.length ? lines.join('\n') : null;
}

@Injectable()
export class PayrollActivityService {
  private readonly logger = new Logger(PayrollActivityService.name);

  constructor(private readonly prisma: PrismaService) {}

  async actorName(userId: string | null | undefined): Promise<string | null> {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    return user?.name?.trim() || user?.email || null;
  }

  /**
   * Pass `client` inside a transaction so the trail commits with the change.
   * Outside one, a failed write is logged and never breaks the payroll action.
   */
  async record(input: PayrollActivityInput, client?: Client): Promise<void> {
    const data = {
      organizationId: input.organizationId,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      yearMonth: input.yearMonth ?? null,
      action: input.action,
      label: input.label.slice(0, 300),
      description: input.description ?? null,
      actorUserId: input.actorUserId ?? null,
      actorName: await this.actorName(input.actorUserId),
    };
    if (client) {
      await client.payrollActivity.create({ data });
      return;
    }
    try {
      await this.prisma.payrollActivity.create({ data });
    } catch (e) {
      this.logger.error(`Payroll activity not recorded: ${input.action}`, e as Error);
    }
  }

  async list(
    organizationId: string,
    query: ListPayrollActivitiesQuery,
  ): Promise<PayrollActivityListResult> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const where = {
      organizationId,
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.yearMonth ? { yearMonth: query.yearMonth } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.payrollActivity.count({ where }),
      this.prisma.payrollActivity.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map(
        (r): PayrollActivity => ({
          id: r.id,
          entityType: r.entityType as PayrollActivityEntityType,
          entityId: r.entityId,
          yearMonth: r.yearMonth,
          action: r.action,
          label: r.label,
          description: r.description,
          actorName: r.actorName,
          createdAt: r.createdAt.toISOString(),
        }),
      ),
      total,
      page,
      pageSize,
    };
  }
}
