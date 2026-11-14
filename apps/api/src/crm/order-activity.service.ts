import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { formatActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';

type Client = PrismaService | Prisma.TransactionClient;

export type OrderActivityRecordInput = {
  organizationId: string;
  orderId: string;
  type: string;
  label: string;
  description?: string | null;
  actorUserId?: string | null;
  /** When set, skips a user lookup. */
  actorName?: string | null;
};

/** Client-triggered detail actions (no separate mutation). */
export const ORDER_CLIENT_ACTIVITY_LABELS = {
  whatsapp_opened: { type: 'note', label: 'WhatsApp opened' },
  phone_copied: { type: 'note', label: 'Phone copied' },
  print_invoice: { type: 'note', label: 'Invoice printed' },
  print_packing: { type: 'note', label: 'Packing slip printed' },
  print_barcode: { type: 'note', label: 'Barcode printed' },
} as const;

export type OrderClientActivityAction = keyof typeof ORDER_CLIENT_ACTIVITY_LABELS;

@Injectable()
export class OrderActivityService {
  private readonly logger = new Logger(OrderActivityService.name);

  constructor(private readonly prisma: PrismaService) {}

  async actorName(userId: string | null | undefined): Promise<string | null> {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    if (!user) return null;
    return formatActorLabel(user.name, user.email);
  }

  /**
   * Persist an order Activity row. Failures are logged and never throw when
   * called outside a transaction (so dial / print still succeed).
   */
  async record(
    input: OrderActivityRecordInput,
    client?: Client,
  ): Promise<void> {
    const actorName =
      input.actorName !== undefined
        ? input.actorName
        : await this.actorName(input.actorUserId);
    const data = {
      organizationId: input.organizationId,
      orderId: input.orderId,
      type: input.type,
      label: input.label.slice(0, 300),
      description: input.description?.trim() || null,
      actorUserId: input.actorUserId ?? null,
      actorName: actorName ?? null,
    };
    if (client) {
      await client.orderActivity.create({ data });
      return;
    }
    try {
      await this.prisma.orderActivity.create({ data });
    } catch (e) {
      this.logger.error(
        `Order activity not recorded: ${input.label} (${input.orderId})`,
        e as Error,
      );
    }
  }
}

function normalizeActivityValue(v: unknown): unknown {
  if (typeof v === 'string') {
    return v.normalize('NFC').replace(/\s+/g, ' ').trim();
  }
  return v ?? null;
}

/** "a → b" lines for fields that changed. */
export function describeFieldChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>,
): string | null {
  const lines: string[] = [];
  for (const [key, label] of Object.entries(labels)) {
    if (!(key in after)) continue;
    const from = normalizeActivityValue(before[key]);
    const to = normalizeActivityValue(after[key]);
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    const show = (v: unknown) =>
      v == null || v === ''
        ? '—'
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v);
    lines.push(`${label}: ${show(from)} → ${show(to)}`);
  }
  return lines.length ? lines.join('\n') : null;
}

/** Short member name for Activity titles: "Name (email)" → "Name". */
export function memberActivityDisplayName(
  actorName?: string | null,
): string {
  const raw = actorName?.trim();
  if (!raw || raw === 'System') return 'Member';
  if (/^Website\s*·/i.test(raw)) return 'Member';
  const withEmail = raw.match(/^(.+?)\s*\([^)]+@[^)]+\)\s*$/);
  return withEmail?.[1]?.trim() || raw;
}
