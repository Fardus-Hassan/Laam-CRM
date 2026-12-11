import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import type {
  WebsiteIngestChannel,
  WebsiteIngestConfig,
  WebsiteOrderIngestLine,
  WebsiteOrderIngestPayload,
  WebsiteOrderIngestResult,
} from '@laam/types';
import { INCOMPLETE_ORDER_STATUS, websiteIngestMatchWindowMinutes } from '@laam/types';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { OrderRealtimeService } from './order-realtime.service';
import {
  normalizeIncompleteReason,
  OrdersService,
  type UpdateOrderInput,
} from './orders.service';
import { OrgOrderStatusesService } from './org-order-statuses.service';
import { SecurityBlocksService } from './security-blocks.service';
import { resolveIngestShopperIp } from './website-ingest-security.util';
import {
  cartFingerprintFromIngestLines,
  normalizePhoneDigits,
  pickLinkCandidate,
  resolveLinkedStatus,
  WEBSITE_INGEST_LINKABLE_STATUSES,
} from './website-order-ingest-match.util';
import {
  mapWooCommercePayload,
  safeHttpUrl,
  websiteIngestPayloadSchema,
} from './website-order-mapper';
import { WebsiteIngestLogService } from './website-ingest-log.service';
import { WebsiteIntegrationsService } from './website-integrations.service';
import {
  normalizeWooSlug,
  pluginReasonSlug,
  readIncompleteSettings,
} from './incomplete-settings';

export type IngestOptions = {
  channel: WebsiteIngestChannel;
  clientIp?: string;
};

type LogIdentity = {
  externalOrderId?: string;
  externalStatus?: string;
  customerName?: string;
  customerPhone?: string;
};

function textField(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Who/what a canonical body is about, read defensively (body may be invalid). */
function canonicalLogIdentity(raw: unknown): LogIdentity {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    externalOrderId: textField(body['externalOrderId']),
    externalStatus: textField(body['externalStatus']) ?? textField(body['status']),
    customerName: textField(body['customerName']),
    customerPhone: textField(body['customerPhone']),
  };
}

/** Same for a raw WooCommerce order that failed mapping. */
function wooLogIdentity(raw: unknown): LogIdentity {
  const root = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const order = (root['id'] != null
    ? root
    : ((root['data'] ?? root['order'] ?? root) as Record<string, unknown>)) as Record<
    string,
    unknown
  >;
  const billing = (order['billing'] ?? {}) as Record<string, unknown>;
  const name = [textField(billing['first_name']), textField(billing['last_name'])]
    .filter(Boolean)
    .join(' ');
  return {
    externalOrderId: textField(order['id']),
    externalStatus: textField(order['status']),
    customerName: name || undefined,
    customerPhone: textField(billing['phone']),
  };
}

type WebsiteStoreRow = {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  platform: string;
  storeUrl: string | null;
};

type ResolvedLine = {
  productId?: string;
  variantId?: string;
  productName: string;
  sku?: string;
  variationLabel?: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
};

/** What the incoming webhook means for CRM. */
type Intake = {
  status: string;
  incompleteReason?: string;
  externalStatus?: string;
  /** CRM security block hit (phone / IP) — parked in Incomplete. */
  blockedNote?: string;
};

/**
 * Phone + cart matching of a new Woo order id onto an earlier CRM order.
 * Off: every new Woo order id becomes its own order (same id still updates in place).
 */
const SAME_JOURNEY_LINK_ENABLED = false;

const EXISTING_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  notes: true,
  externalStatus: true,
  incompleteReason: true,
  incompleteAt: true,
  courierConsignmentId: true,
  customerName: true,
  customerPhone: true,
  customerEmail: true,
  altMobile: true,
  shippingAddress: true,
  shippingArea: true,
  district: true,
  paymentMethod: true,
  paidAmount: true,
  deliveryCharge: true,
  discount: true,
  amount: true,
  utmSource: true,
  utmMedium: true,
  utmCampaign: true,
  utmContent: true,
  utmId: true,
  landingUrl: true,
  referrerUrl: true,
  lineItems: {
    select: { sku: true, productName: true, quantity: true, unitPrice: true, discount: true },
  },
} satisfies Prisma.OrderSelect;

const ATTRIBUTION_FIELDS = [
  'utmSource',
  'utmMedium',
  'utmCampaign',
  'utmContent',
  'utmId',
  'landingUrl',
  'referrerUrl',
] as const;

type Attribution = Partial<Record<(typeof ATTRIBUTION_FIELDS)[number], string>>;

function payloadAttribution(payload: WebsiteOrderIngestPayload): Attribution {
  const out: Attribution = {};
  for (const key of ATTRIBUTION_FIELDS) {
    const raw = payload[key]?.trim();
    const value =
      key === 'landingUrl'
        ? safeHttpUrl(raw, 2000)
        : key === 'referrerUrl'
          ? safeHttpUrl(raw, 500)
          : raw?.slice(0, 200);
    if (value) out[key] = value;
  }
  return out;
}

type ExistingOrder = Prisma.OrderGetPayload<{ select: typeof EXISTING_ORDER_SELECT }>;

function exceptionMessage(error: unknown): string {
  if (error instanceof BadRequestException) {
    const res = error.getResponse();
    if (typeof res === 'string') return res;
    if (res && typeof res === 'object' && 'message' in res) {
      const m = (res as { message: string | string[] }).message;
      return Array.isArray(m) ? m.join(', ') : String(m);
    }
  }
  return error instanceof Error ? error.message : 'Ingest failed';
}

function isUniqueExternalOrderConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

const SHOPPER_TIME_FUTURE_TOLERANCE_MS = 5 * 60_000;
const SHOPPER_TIME_EARLIEST_MS = Date.UTC(2015, 0, 1);

/**
 * Shop-reported time (ISO). Rejected when unparseable, absurdly old, or ahead of
 * our clock beyond skew tolerance — callers then fall back to "now".
 */
export function shopperTimestamp(raw: string | null | undefined, now = new Date()): Date | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  const at = new Date(text);
  const ms = at.getTime();
  if (Number.isNaN(ms) || ms < SHOPPER_TIME_EARLIEST_MS) return undefined;
  if (ms > now.getTime() + SHOPPER_TIME_FUTURE_TOLERANCE_MS) return undefined;
  return ms > now.getTime() ? now : at;
}

function appendNote(existing: string | null | undefined, line: string): string {
  const base = (existing ?? '').trim();
  return base ? `${base}\n${line}` : line;
}

function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? '').trim() === (b ?? '').trim();
}

function sameMoney(a: number | null | undefined, b: number | null | undefined): boolean {
  return Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;
}

function linesFingerprint(
  lines: Array<{
    sku?: string | null;
    productName: string;
    quantity: number;
    unitPrice: number;
    discount?: number | null;
  }>,
): string {
  return lines
    .map((l) =>
      [
        (l.sku ?? '').trim().toUpperCase() || l.productName.trim().toLowerCase(),
        Math.max(1, Math.floor(l.quantity)),
        (Number(l.unitPrice) || 0).toFixed(2),
        (Number(l.discount) || 0).toFixed(2),
      ].join('|'),
    )
    .sort()
    .join(';');
}

@Injectable()
export class WebsiteOrdersIngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly websites: WebsiteIntegrationsService,
    private readonly securityBlocks: SecurityBlocksService,
    private readonly orgOrderStatuses: OrgOrderStatusesService,
    private readonly orderRealtime: OrderRealtimeService,
    private readonly ingestLog: WebsiteIngestLogService,
  ) {}

  async getIngestConfig(organizationId: string): Promise<WebsiteIngestConfig> {
    return this.websites.getIngestConfig(organizationId);
  }

  /** WooCommerce order JSON (webhook body or REST row) → canonical ingest, logged. */
  async ingestWooCommerce(
    store: WebsiteStoreRow,
    body: unknown,
    opts: IngestOptions,
  ): Promise<WebsiteOrderIngestResult> {
    let canonical: WebsiteOrderIngestPayload;
    try {
      canonical = mapWooCommercePayload(body);
    } catch (error) {
      await this.ingestLog.record({
        ...wooLogIdentity(body),
        organizationId: store.organizationId,
        websiteStoreId: store.id,
        channel: opts.channel,
        result: 'rejected',
        message: exceptionMessage(error),
      });
      await this.websites.markIngestError(store.id, exceptionMessage(error));
      throw error;
    }
    return this.ingestCanonical(store, canonical, opts);
  }

  /**
   * Canonical ingest path — used by custom sites, the WooCommerce webhook and
   * "Sync from Woo". Real submits become `pending`; everything else (checkout
   * in progress, abandoned, repeat/IP blocked, cancelled, CRM-blocked shopper)
   * is parked in Incomplete and kept live as the shop updates it.
   * Every outcome is written to the store's ingest log (sync no-ops excepted).
   */
  async ingestCanonical(
    store: WebsiteStoreRow,
    raw: unknown,
    opts: IngestOptions,
  ): Promise<WebsiteOrderIngestResult> {
    const identity = canonicalLogIdentity(raw);
    const base = {
      ...identity,
      organizationId: store.organizationId,
      websiteStoreId: store.id,
      channel: opts.channel,
    };
    let result: WebsiteOrderIngestResult;
    try {
      result = await this.ingestCanonicalInner(store, raw, opts);
    } catch (error) {
      await this.ingestLog.record({ ...base, result: 'rejected', message: exceptionMessage(error) });
      throw error;
    }
    const noOpSync = result.action === 'duplicate' && opts.channel !== 'webhook';
    if (!noOpSync) {
      await this.ingestLog.record({
        ...base,
        result: result.action ?? (result.duplicate ? 'duplicate' : 'created'),
        orderId: result.orderId,
        message: result.message,
      });
    }
    return result;
  }

  private async ingestCanonicalInner(
    store: WebsiteStoreRow,
    raw: unknown,
    opts: IngestOptions,
  ): Promise<WebsiteOrderIngestResult> {
    let payload: WebsiteOrderIngestPayload;
    try {
      payload = websiteIngestPayloadSchema.parse(raw);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Invalid website order payload';
      await this.websites.markIngestError(store.id, message);
      throw new BadRequestException(message);
    }

    const externalOrderId = payload.externalOrderId.trim();
    const clientIp = resolveIngestShopperIp({
      payloadIp: payload.clientIp,
      requestIp: opts.clientIp,
      sanitize: (rawIp) => this.securityBlocks.sanitizeClientIp(rawIp),
    });
    const intake = await this.resolveIntake(store, payload, clientIp);

    const { lineItems, unmatchedSkus } = await this.resolveLines(
      store.organizationId,
      payload.lineItems,
    );

    const deleted = await this.findDeletedByExternalId(store, externalOrderId);
    if (deleted) {
      if (
        intake.status === INCOMPLETE_ORDER_STATUS ||
        deleted.status !== INCOMPLETE_ORDER_STATUS
      ) {
        await this.websites.markIngestSuccess(store.id);
        return {
          ok: true,
          duplicate: true,
          action: 'duplicate',
          orderId: deleted.id,
          orderNumber: deleted.orderNumber,
          unmatchedSkus: [],
          message: `Order ${deleted.orderNumber} is in the recycle bin — website update ignored`,
        };
      }
      // Customer really submitted after the team deleted the Incomplete lead: never lose it.
      await this.orders.restoreDeleted(store.organizationId, deleted.id, {
        name: `Website · ${store.name}`,
      });
    }

    const existing = await this.findByExternalId(store, externalOrderId);
    if (existing) {
      const synced = await this.syncExistingExternalOrder({
        store,
        existing,
        payload,
        intake,
        lineItems,
      });
      await this.websites.markIngestSuccess(store.id);
      return synced;
    }

    if (SAME_JOURNEY_LINK_ENABLED && intake.status !== INCOMPLETE_ORDER_STATUS) {
      const linked = await this.tryLinkSameJourney({
        store,
        payload,
        intake,
        externalOrderId,
        unmatchedSkus,
      });
      if (linked) {
        await this.websites.markIngestSuccess(store.id);
        return linked;
      }
    }

    const source = store.platform === 'woocommerce' ? 'ecommerce' : 'website';
    // Only keep a real shopper/site note — do not dump system ingest boilerplate
    // into Order.notes (that was showing up as "Note updated" in Activity).
    const noteParts = [payload.notes?.trim()].filter(Boolean);

    const placedAt =
      intake.status === INCOMPLETE_ORDER_STATUS
        ? shopperTimestamp(payload.orderDate)
        : (shopperTimestamp(payload.submittedAt) ?? shopperTimestamp(payload.orderDate));

    try {
      const order = await this.orders.create(
        store.organizationId,
        {
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          customerEmail: payload.customerEmail || undefined,
          altMobile: payload.altMobile,
          shippingAddress: payload.shippingAddress,
          shippingArea: payload.shippingArea || payload.district || 'Unknown',
          district: payload.district,
          source: source as 'website' | 'ecommerce',
          status: intake.status,
          incompleteReason: intake.incompleteReason,
          externalStatus: intake.externalStatus,
          paymentMethod: payload.paymentMethod,
          paidAmount: payload.paidAmount,
          deliveryCharge: payload.deliveryCharge ?? 0,
          discount: payload.discount ?? 0,
          notes: noteParts.join('\n'),
          orderDate: placedAt?.toISOString(),
          createdAt: placedAt,
          referenceNo: externalOrderId,
          websiteStoreId: store.id,
          externalOrderId,
          clientIp,
          ...payloadAttribution(payload),
          lineItems,
        },
        { name: `Website · ${store.name}` },
        { allowBlockedAsIncomplete: true },
      );

      await this.websites.markIngestSuccess(store.id);
      return {
        ok: true,
        duplicate: false,
        action: 'created',
        orderId: order.id,
        orderNumber: order.orderNumber,
        unmatchedSkus,
        message: unmatchedSkus.length
          ? `Created ${order.orderNumber} with unmatched SKU warning`
          : `Created ${order.orderNumber}`,
      };
    } catch (error) {
      if (isUniqueExternalOrderConflict(error)) {
        const raced = await this.findByExternalId(store, externalOrderId);
        if (raced) {
          const synced = await this.syncExistingExternalOrder({
            store,
            existing: raced,
            payload,
            intake,
            lineItems,
          });
          await this.websites.markIngestSuccess(store.id);
          return synced;
        }
      }

      const message = exceptionMessage(error);
      await this.websites.markIngestError(store.id, message);
      throw error instanceof HttpException
        ? error
        : new BadRequestException(message);
    }
  }

  private findDeletedByExternalId(store: WebsiteStoreRow, externalOrderId: string) {
    return this.prisma.order.findFirst({
      where: {
        organizationId: store.organizationId,
        websiteStoreId: store.id,
        externalOrderId,
        deletedAt: { not: null },
      },
      select: { id: true, orderNumber: true, status: true },
    });
  }

  private findByExternalId(store: WebsiteStoreRow, externalOrderId: string) {
    return this.prisma.order.findFirst({
      where: {
        organizationId: store.organizationId,
        websiteStoreId: store.id,
        externalOrderId,
        deletedAt: null,
      },
      select: EXISTING_ORDER_SELECT,
    });
  }

  /**
   * CRM status + incomplete reason for this webhook.
   * Website `cancelled` never cancels anything in CRM — it is an Incomplete lead.
   * A CRM-blocked phone / IP never becomes a real order.
   */
  private async resolveIntake(
    store: WebsiteStoreRow,
    payload: WebsiteOrderIngestPayload,
    clientIp: string | undefined,
  ): Promise<Intake> {
    const requested = (payload.status ?? '').trim().toLowerCase();
    const settings = await readIncompleteSettings(this.prisma, store.organizationId);
    const wooSlug = normalizeWooSlug(payload.externalStatus || requested);
    const mapped = settings.websiteStatuses.find((row) => row.wooSlug === wooSlug);
    if (mapped) {
      return {
        status: INCOMPLETE_ORDER_STATUS,
        incompleteReason: pluginReasonSlug(mapped.wooSlug),
        externalStatus: wooSlug,
      };
    }
    const externalStatus =
      payload.externalStatus?.trim() ||
      (store.platform !== 'woocommerce' && requested ? requested : undefined);

    let intake: Intake;
    if (requested === 'cancelled' || requested === 'canceled') {
      intake = { status: INCOMPLETE_ORDER_STATUS, incompleteReason: 'cancelled' };
    } else if (requested === INCOMPLETE_ORDER_STATUS) {
      intake = {
        status: INCOMPLETE_ORDER_STATUS,
        incompleteReason: normalizeIncompleteReason(
          payload.incompleteReason,
          'other',
        ),
      };
    } else {
      intake = { status: await this.resolveCreateStatus(store.organizationId, requested) };
    }
    if (externalStatus) intake.externalStatus = externalStatus.slice(0, 64);

    const hit = await this.securityBlocks.isBlocked(store.organizationId, {
      phone: payload.customerPhone,
      altMobile: payload.altMobile,
      ip: clientIp,
    });
    if (hit.blocked) {
      const label = hit.type === 'ip' ? 'IP address' : 'mobile number';
      intake.blockedNote = `Blocked in CRM: ${label} ${hit.value ?? ''} (${hit.reason ?? 'security'})`.trim();
      if (intake.status !== INCOMPLETE_ORDER_STATUS) {
        intake.status = INCOMPLETE_ORDER_STATUS;
        intake.incompleteReason = 'blocked';
      }
    }
    return intake;
  }

  private async resolveCreateStatus(
    organizationId: string,
    requested?: string,
  ): Promise<string> {
    const status = (requested ?? 'pending').trim() || 'pending';
    if (await this.orgOrderStatuses.isValidStatus(organizationId, status)) {
      return status;
    }
    if (await this.orgOrderStatuses.isValidStatus(organizationId, 'pending')) {
      return 'pending';
    }
    return status;
  }

  /** Changed customer / address / money / product fields vs the stored order. */
  private diffIncompleteFields(
    existing: ExistingOrder,
    payload: WebsiteOrderIngestPayload,
    lineItems: ResolvedLine[],
  ): UpdateOrderInput {
    const patch: UpdateOrderInput = {};
    if (!sameText(existing.customerName, payload.customerName)) {
      patch.customerName = payload.customerName;
    }
    if (!sameText(existing.customerPhone, payload.customerPhone)) {
      patch.customerPhone = payload.customerPhone;
    }
    if (!sameText(existing.customerEmail, payload.customerEmail || '')) {
      patch.customerEmail = payload.customerEmail || '';
    }
    if (!sameText(existing.altMobile, payload.altMobile)) {
      patch.altMobile = payload.altMobile ?? '';
    }
    if (!sameText(existing.shippingAddress, payload.shippingAddress)) {
      patch.shippingAddress = payload.shippingAddress;
    }
    const nextArea = payload.district?.trim() || payload.shippingArea?.trim() || '';
    if (nextArea && !sameText(existing.shippingArea, nextArea)) {
      patch.shippingArea = payload.shippingArea || nextArea;
      patch.district = payload.district || nextArea;
    }
    if (payload.paymentMethod && !sameText(existing.paymentMethod, payload.paymentMethod)) {
      patch.paymentMethod = payload.paymentMethod;
    }
    if (payload.paidAmount != null && !sameMoney(existing.paidAmount, payload.paidAmount)) {
      patch.paidAmount = payload.paidAmount;
    }
    if (!sameMoney(existing.deliveryCharge, payload.deliveryCharge ?? 0)) {
      patch.deliveryCharge = payload.deliveryCharge ?? 0;
    }
    if (!sameMoney(existing.discount, payload.discount ?? 0)) {
      patch.discount = payload.discount ?? 0;
    }
    if (linesFingerprint(existing.lineItems) !== linesFingerprint(lineItems)) {
      patch.lineItems = lineItems;
    }
    return patch;
  }

  /**
   * Team already took the Incomplete lead (confirm / cancel / hold / …).
   * Shopper later submitted the same Woo order (Woo status actually changed) →
   * park it back in Incomplete as `customer_again_submitted`.
   *
   * Do NOT reopen website-owned `pending` on every auto-sync of a stable
   * processing order — that flip-flopped Pending ↔ Incomplete and restamped
   * createdAt onto "today". Fulfilled / courier-booked rows stay with the team.
   */
  private shouldReopenAsCustomerAgainSubmitted(
    existing: ExistingOrder,
    intake: Intake,
    externalChanged: boolean,
  ): boolean {
    if (!externalChanged) return false;
    if (existing.status === INCOMPLETE_ORDER_STATUS) return false;
    if (intake.status === INCOMPLETE_ORDER_STATUS) return false;
    if (!existing.incompleteAt) return false;
    if (existing.courierConsignmentId?.trim()) return false;
    const status = existing.status.trim().toLowerCase();
    // Website ingest converts Incomplete → pending; that is not a team takeover.
    if (status === 'pending' || status === 'pendings') return false;
    const locked = new Set([
      'delivered',
      'completed',
      'returned',
      'pending_return',
      'in_courier',
      'courier_hold',
    ]);
    return !locked.has(status);
  }

  /**
   * Same external order again. Incomplete leads follow the shop live (data,
   * reason, submit → Pending). If the team already moved the lead out of
   * Incomplete and the shopper submits again, reopen as Incomplete
   * (`customer_again_submitted`). Other real CRM rows only get externalStatus.
   */
  private async syncExistingExternalOrder(params: {
    store: WebsiteStoreRow;
    existing: ExistingOrder;
    payload: WebsiteOrderIngestPayload;
    intake: Intake;
    lineItems: ResolvedLine[];
  }): Promise<WebsiteOrderIngestResult> {
    const { store, existing, payload, intake, lineItems } = params;
    const actor = { name: `Website · ${store.name}` };
    const organizationId = store.organizationId;
    const externalChanged =
      Boolean(intake.externalStatus) && !sameText(existing.externalStatus, intake.externalStatus);
    const noteLines: string[] = [];
    let changed = false;
    let publishedStatus = existing.status;

    // First-touch attribution: fill blanks only, never overwrite what CRM already has.
    const incomingAttribution = payloadAttribution(payload);
    const attributionFill: Attribution = {};
    for (const key of ATTRIBUTION_FIELDS) {
      if (!existing[key]?.trim() && incomingAttribution[key]) {
        attributionFill[key] = incomingAttribution[key];
      }
    }
    if (Object.keys(attributionFill).length) {
      await this.prisma.order.update({ where: { id: existing.id }, data: attributionFill });
      changed = true;
    }

    if (existing.status === INCOMPLETE_ORDER_STATUS) {
      const patch = this.diffIncompleteFields(existing, payload, lineItems);
      if (Object.keys(patch).length > 0) {
        await this.orders.update(organizationId, existing.id, patch, actor, {
          allowBlockedIncomplete: true,
        });
        changed = true;
        if (patch.lineItems) {
          const fresh = await this.prisma.order.findUnique({
            where: { id: existing.id },
            select: { amount: true },
          });
          await this.prisma.order.update({
            where: { id: existing.id },
            data: {
              incentiveFlags: Prisma.DbNull,
              inboundOriginalSnapshot: {
                amount: fresh?.amount ?? existing.amount,
                lines: lineItems.map((l) => ({
                  productId: l.productId ?? null,
                  variantId: l.variantId ?? null,
                  sku: l.sku ?? null,
                  quantity: Math.max(1, Math.floor(l.quantity)),
                  unitPrice: Number(l.unitPrice) || 0,
                })),
              },
            },
          });
        }
      }

      if (intake.status !== INCOMPLETE_ORDER_STATUS) {
        await this.orders.updateStatus(organizationId, existing.id, intake.status, actor, {
          incompleteResolvedVia: 'customer',
          resolvedAt: shopperTimestamp(payload.submittedAt),
        });
        noteLines.push(`Website submit · ext #${payload.externalOrderId} · incomplete → ${intake.status}`);
        changed = true;
        publishedStatus = intake.status;
      } else {
        const nextReason = intake.incompleteReason ?? existing.incompleteReason ?? 'other';
        const reasonChanged = !sameText(existing.incompleteReason, nextReason);
        if (reasonChanged || externalChanged) {
          await this.prisma.order.update({
            where: { id: existing.id },
            data: {
              incompleteReason: nextReason,
              ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
            },
          });
          changed = true;
        }
        if (externalChanged) {
          noteLines.push(
            `Website status ${existing.externalStatus ?? '—'} → ${intake.externalStatus} · ext #${payload.externalOrderId}`,
          );
        }
        if (intake.blockedNote && !(existing.notes ?? '').includes(intake.blockedNote)) {
          noteLines.push(intake.blockedNote);
        }
        publishedStatus = INCOMPLETE_ORDER_STATUS;
      }
    } else if (this.shouldReopenAsCustomerAgainSubmitted(existing, intake, externalChanged)) {
      await this.orders.updateStatus(
        organizationId,
        existing.id,
        INCOMPLETE_ORDER_STATUS,
        actor,
        { incompleteReason: 'customer_again_submitted' },
      );
      const patch = this.diffIncompleteFields(existing, payload, lineItems);
      if (Object.keys(patch).length > 0) {
        await this.orders.update(organizationId, existing.id, patch, actor, {
          allowBlockedIncomplete: true,
        });
      } else if (externalChanged || intake.externalStatus) {
        await this.prisma.order.update({
          where: { id: existing.id },
          data: {
            ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
          },
        });
      }
      noteLines.push(
        `Website submit again · ext #${payload.externalOrderId} · ${existing.status} → incomplete (customer_again_submitted)`,
      );
      changed = true;
      publishedStatus = INCOMPLETE_ORDER_STATUS;
    } else if (externalChanged) {
      await this.prisma.order.update({
        where: { id: existing.id },
        data: { externalStatus: intake.externalStatus },
      });
      noteLines.push(
        `Website status ${existing.externalStatus ?? '—'} → ${intake.externalStatus} · ext #${payload.externalOrderId} (CRM status kept: ${existing.status})`,
      );
      changed = true;
    }

    // System sync lines stay out of Order.notes / Activity — status history
    // already covers website status moves. `noteLines` kept for future audit if needed.
    void noteLines;

    if (changed) {
      this.orderRealtime.publish(organizationId, {
        reason: 'updated',
        orderId: existing.id,
        status: publishedStatus,
      });
    }

    return {
      ok: true,
      duplicate: !changed,
      action: changed ? 'updated' : 'duplicate',
      orderId: existing.id,
      orderNumber: existing.orderNumber,
      unmatchedSkus: [],
      message: changed
        ? `Order ${existing.orderNumber} updated from website`
        : `Order ${existing.orderNumber} already up to date`,
    };
  }

  /**
   * Real submit with a new external id: same phone + store + window + same cart
   * → attach to the existing CRM order (e.g. team already confirmed the
   * Incomplete lead) instead of creating a second one.
   */
  private async tryLinkSameJourney(params: {
    store: WebsiteStoreRow;
    payload: WebsiteOrderIngestPayload;
    intake: Intake;
    externalOrderId: string;
    unmatchedSkus: string[];
  }): Promise<WebsiteOrderIngestResult | null> {
    const { store, payload, intake, externalOrderId, unmatchedSkus } = params;
    const digits = normalizePhoneDigits(payload.customerPhone);
    if (digits.length < 5) return null;

    const config = await this.websites.getIngestConfig(store.organizationId);
    const windowMinutes = websiteIngestMatchWindowMinutes(config);
    const since = new Date(Date.now() - windowMinutes * 60_000);

    const candidates = await this.prisma.order.findMany({
      where: {
        organizationId: store.organizationId,
        websiteStoreId: store.id,
        deletedAt: null,
        createdAt: { gte: since },
        status: { in: [...WEBSITE_INGEST_LINKABLE_STATUSES] },
        OR: [
          { customerPhone: { contains: digits.slice(-11) } },
          { customerPhone: { contains: digits.slice(-10) } },
        ],
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        externalOrderId: true,
        notes: true,
        createdAt: true,
        customerPhone: true,
        lineItems: {
          select: { sku: true, productName: true, quantity: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const phoneMatched = candidates.filter(
      (row) => normalizePhoneDigits(row.customerPhone) === digits,
    );
    if (!phoneMatched.length) return null;

    const incomingCart = cartFingerprintFromIngestLines(payload.lineItems);
    const match = pickLinkCandidate({
      candidates: phoneMatched,
      incomingCart,
      windowMs: windowMinutes * 60_000,
    });
    if (!match) return null;

    const decision = resolveLinkedStatus({
      existingStatus: match.status,
      incomingStatus: intake.status,
    });

    let nextStatus = match.status;
    if (decision.nextStatus && decision.nextStatus !== match.status) {
      if (await this.orgOrderStatuses.isValidStatus(store.organizationId, decision.nextStatus)) {
        await this.orders.updateStatus(
          store.organizationId,
          match.id,
          decision.nextStatus,
          { name: `Website · ${store.name}` },
          { incompleteResolvedVia: 'customer', resolvedAt: shopperTimestamp(payload.submittedAt) },
        );
        nextStatus = decision.nextStatus;
      }
    }

    const shopperNote = payload.notes?.trim() || null;

    await this.prisma.order.update({
      where: { id: match.id },
      data: {
        externalOrderId,
        referenceNo: externalOrderId,
        // Only append a real shopper note — skip system "Linked website submit" spam.
        ...(shopperNote ? { notes: appendNote(match.notes, shopperNote) } : {}),
        ...(intake.externalStatus ? { externalStatus: intake.externalStatus } : {}),
        ...(payload.paidAmount != null ? { paidAmount: payload.paidAmount } : {}),
        ...(payload.paymentMethod ? { paymentMethod: payload.paymentMethod } : {}),
      },
    });
    this.orderRealtime.publish(store.organizationId, {
      reason: 'updated',
      orderId: match.id,
      status: nextStatus,
    });

    return {
      ok: true,
      duplicate: false,
      action: 'linked',
      orderId: match.id,
      orderNumber: match.orderNumber,
      unmatchedSkus,
      message: `Linked to ${match.orderNumber} (same journey within ${windowMinutes}m)`,
    };
  }

  private async resolveLines(
    organizationId: string,
    lines: WebsiteOrderIngestLine[],
  ): Promise<{ lineItems: ResolvedLine[]; unmatchedSkus: string[] }> {
    const unmatchedSkus: string[] = [];
    const resolved: ResolvedLine[] = [];

    for (const line of lines) {
      const sku = line.sku?.trim().toUpperCase();
      if (!sku) {
        resolved.push({
          productName: line.productName,
          sku: undefined,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
          variationLabel: line.variationLabel,
        });
        continue;
      }

      const variant = await this.prisma.productVariant.findFirst({
        where: {
          organizationId,
          sku: { equals: sku, mode: 'insensitive' },
          product: { deletedAt: null },
        },
        select: {
          id: true,
          sku: true,
          label: true,
          productId: true,
          product: { select: { name: true } },
        },
      });

      if (!variant) {
        unmatchedSkus.push(sku);
        resolved.push({
          productName: line.productName,
          sku,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
          variationLabel: line.variationLabel,
        });
        continue;
      }

      resolved.push({
        productId: variant.productId,
        variantId: variant.id,
        productName: variant.product.name,
        sku: variant.sku,
        variationLabel: line.variationLabel || variant.label,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
      });
    }

    return { lineItems: resolved, unmatchedSkus };
  }
}
