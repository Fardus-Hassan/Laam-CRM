import {
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeSyncService } from './carrybee-sync.service';
import { decryptSecret } from './credentials-crypto.util';
import {
  CARRYBEE_HANDSHAKE_HEADER,
  PATHAO_HANDSHAKE_HEADER,
  PATHAO_WEBHOOK_HANDSHAKE_SECRET,
  courierSignatureHeader,
  extractConsignmentId,
  extractMerchantOrderId,
  hashWebhookToken,
  headerValue,
  isCourierWebhookHandshake,
  readWebhookBody,
  secretsEqual,
  webhookEventName,
  type CourierWebhookProvider,
} from './courier-webhook.util';
import { PathaoSyncService } from './pathao-sync.service';
import { SlidingWindowRateLimiter } from './website-ingest-rate-limit';

const webhookLimiter = new SlidingWindowRateLimiter(500, 60_000);
const LOOKUP_RETRY_MS = 400;
const LOOKUP_RETRY_ATTEMPTS = 6;
const LOG_KEEP = 200;

export type CourierWebhookHttpResult = {
  status: number;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

type MatchedOrder = {
  id: string;
  orderNumber: string;
  courierConsignmentId: string | null;
};

@Injectable()
export class CourierWebhookService {
  private readonly logger = new Logger(CourierWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pathaoSync: PathaoSyncService,
    private readonly carrybeeSync: CarrybeeSyncService,
  ) {}

  async handle(
    provider: CourierWebhookProvider,
    token: string,
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): Promise<CourierWebhookHttpResult> {
    const rawToken = token.trim();
    if (!rawToken) {
      throw new UnauthorizedException('Missing courier webhook token');
    }

    const limit = webhookLimiter.check(`${provider}:${rawToken}`);
    if (!limit.allowed) {
      return {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSec) },
        body: { ok: false, message: 'Too many webhook requests' },
      };
    }

    const row = await this.prisma.courierIntegration.findUnique({
      where: { webhookTokenHash: hashWebhookToken(rawToken) },
    });
    if (
      !row ||
      row.provider !== provider ||
      !row.enabled ||
      !row.webhookSecretEnc
    ) {
      throw new UnauthorizedException('Invalid or disabled courier webhook');
    }

    let secret = '';
    try {
      secret = decryptSecret(row.webhookSecretEnc);
    } catch {
      throw new UnauthorizedException('Invalid or disabled courier webhook');
    }

    const payload = readWebhookBody(body);
    const handshake = isCourierWebhookHandshake(provider, payload, headers);
    const signature = courierSignatureHeader(provider, headers);
    const event = webhookEventName(payload) || (handshake ? 'webhook_integration' : null);
    const consignmentId = extractConsignmentId(payload);
    const merchantOrderId = extractMerchantOrderId(payload);

    if (!signature || !secretsEqual(signature, secret)) {
      await this.markWebhook(row.id, 'Webhook secret did not match');
      await this.writeLog({
        organizationId: row.organizationId,
        provider,
        event,
        consignmentId,
        merchantOrderId,
        result: 'rejected',
        message: 'Webhook secret did not match',
      });
      throw new UnauthorizedException('Invalid courier webhook secret');
    }

    const replyHeaders = this.handshakeHeaders(provider, row.webhookHandshakeEnc, headers);

    if (handshake) {
      await this.markWebhook(row.id, null);
      await this.writeLog({
        organizationId: row.organizationId,
        provider,
        event,
        consignmentId,
        merchantOrderId,
        result: 'handshake',
        message: 'Webhook handshake accepted',
      });
      return {
        status: 202,
        headers: replyHeaders,
        body: { ok: true, message: 'Webhook handshake accepted' },
      };
    }

    if (!consignmentId && !merchantOrderId) {
      await this.markWebhook(row.id, 'Webhook had no consignment or order number');
      await this.writeLog({
        organizationId: row.organizationId,
        provider,
        event,
        result: 'skipped',
        message: 'No consignment on webhook',
      });
      return {
        status: 202,
        headers: replyHeaders,
        body: { ok: true, accepted: false, message: 'No consignment on webhook' },
      };
    }

    const order = await this.findOrderWithRetry(
      row.organizationId,
      provider,
      consignmentId,
      merchantOrderId,
    );

    if (!order?.courierConsignmentId) {
      const message = order
        ? 'Order consignment is not saved yet'
        : 'Order not in this shop';
      await this.markWebhook(row.id, order ? message : null);
      await this.writeLog({
        organizationId: row.organizationId,
        provider,
        event,
        consignmentId,
        merchantOrderId,
        orderId: order?.id,
        orderNumber: order?.orderNumber,
        result: 'skipped',
        message,
      });
      return {
        status: 202,
        headers: replyHeaders,
        body: { ok: true, accepted: false, message },
      };
    }

    try {
      const synced =
        provider === 'pathao'
          ? await this.pathaoSync.syncOrder(row.organizationId, order.id, {
              fromWebhook: true,
            })
          : await this.carrybeeSync.syncOrder(row.organizationId, order.id, {
              fromWebhook: true,
            });
      if (!synced.ok) {
        const message = synced.error || 'Courier status could not be re-read';
        await this.markWebhook(row.id, message.slice(0, 500));
        await this.writeLog({
          organizationId: row.organizationId,
          provider,
          event,
          consignmentId,
          merchantOrderId,
          orderId: order.id,
          orderNumber: order.orderNumber,
          result: 'failed',
          message,
        });
      } else {
        await this.markWebhook(row.id, null);
        await this.writeLog({
          organizationId: row.organizationId,
          provider,
          event,
          consignmentId,
          merchantOrderId,
          orderId: order.id,
          orderNumber: order.orderNumber,
          result: synced.updated ? 'updated' : 'unchanged',
          message: synced.updated
            ? 'Courier status updated from live re-read'
            : 'Courier status already current',
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `${provider} webhook sync failed for ${order.id}: ${message}`,
      );
      await this.markWebhook(row.id, message.slice(0, 500));
      await this.writeLog({
        organizationId: row.organizationId,
        provider,
        event,
        consignmentId,
        merchantOrderId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        result: 'failed',
        message,
      });
    }

    return {
      status: 202,
      headers: replyHeaders,
      body: { ok: true, accepted: true },
    };
  }

  private async findOrderWithRetry(
    organizationId: string,
    provider: CourierWebhookProvider,
    consignmentId: string,
    merchantOrderId: string,
  ): Promise<MatchedOrder | null> {
    for (let attempt = 0; attempt < LOOKUP_RETRY_ATTEMPTS; attempt += 1) {
      const order = await this.findOrder(
        organizationId,
        provider,
        consignmentId,
        merchantOrderId,
      );
      if (order?.courierConsignmentId) return order;
      if (attempt < LOOKUP_RETRY_ATTEMPTS - 1) {
        await this.pause(LOOKUP_RETRY_MS);
      } else {
        return order;
      }
    }
    return null;
  }

  /** Consignment wins. Merchant order number is only a fallback. */
  private async findOrder(
    organizationId: string,
    provider: CourierWebhookProvider,
    consignmentId: string,
    merchantOrderId: string,
  ): Promise<MatchedOrder | null> {
    if (consignmentId) {
      const byConsignment = await this.prisma.order.findFirst({
        where: {
          organizationId,
          courierProvider: provider,
          courierConsignmentId: consignmentId,
        },
        select: { id: true, orderNumber: true, courierConsignmentId: true },
      });
      if (byConsignment) return byConsignment;
    }
    if (!merchantOrderId) return null;
    return this.prisma.order.findFirst({
      where: {
        organizationId,
        courierProvider: provider,
        OR: [{ orderNumber: merchantOrderId }, { id: merchantOrderId }],
      },
      select: { id: true, orderNumber: true, courierConsignmentId: true },
    });
  }

  private handshakeHeaders(
    provider: CourierWebhookProvider,
    handshakeEnc: string | null,
    headers: Record<string, string | string[] | undefined>,
  ): Record<string, string> {
    if (provider === 'pathao') {
      return { [PATHAO_HANDSHAKE_HEADER]: PATHAO_WEBHOOK_HANDSHAKE_SECRET };
    }
    let stored = '';
    if (handshakeEnc) {
      try {
        stored = decryptSecret(handshakeEnc).trim();
      } catch {
        stored = '';
      }
    }
    const echoed = headerValue(headers, CARRYBEE_HANDSHAKE_HEADER);
    const value = stored || echoed;
    return value ? { [CARRYBEE_HANDSHAKE_HEADER]: value } : {};
  }

  private async markWebhook(id: string, error: string | null): Promise<void> {
    await this.prisma.courierIntegration.update({
      where: { id },
      data: {
        lastWebhookAt: new Date(),
        lastWebhookError: error,
      },
    });
  }

  private async writeLog(input: {
    organizationId: string;
    provider: string;
    event?: string | null;
    consignmentId?: string | null;
    merchantOrderId?: string | null;
    orderId?: string | null;
    orderNumber?: string | null;
    result: string;
    message?: string | null;
  }): Promise<void> {
    try {
      await this.prisma.courierWebhookLog.create({
        data: {
          organizationId: input.organizationId,
          provider: input.provider,
          event: input.event?.slice(0, 80) || null,
          consignmentId: input.consignmentId?.slice(0, 80) || null,
          merchantOrderId: input.merchantOrderId?.slice(0, 80) || null,
          orderId: input.orderId || null,
          orderNumber: input.orderNumber || null,
          result: input.result,
          message: input.message?.slice(0, 500) || null,
        },
      });
      const extra = await this.prisma.courierWebhookLog.findMany({
        where: {
          organizationId: input.organizationId,
          provider: input.provider,
        },
        orderBy: { createdAt: 'desc' },
        skip: LOG_KEEP,
        select: { id: true },
      });
      if (extra.length) {
        await this.prisma.courierWebhookLog.deleteMany({
          where: { id: { in: extra.map((row) => row.id) } },
        });
      }
    } catch (err) {
      this.logger.warn(
        `Courier webhook log skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
