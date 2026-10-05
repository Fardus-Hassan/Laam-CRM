import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { CourierLiveTracking } from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeCourierService } from './carrybee-courier.service';

const PATHAO_TRACKING_API = 'https://merchant.pathao.com/api/v1/user/tracking';
const CARRYBEE_TRACKING_API =
  'https://api-merchant.carrybee.com/api/v2/track-order';
const TIMEOUT_MS = 10_000;

export function pathaoTrackingUrl(
  consignmentId: string,
  phone: string,
): string {
  const qs = new URLSearchParams({ consignment_id: consignmentId, phone });
  return `https://merchant.pathao.com/tracking?${qs.toString()}`;
}

export function carrybeeTrackingUrl(consignmentId: string): string {
  return `https://merchant.carrybee.com/order-track/${encodeURIComponent(consignmentId)}`;
}

/** Pathao public tracking wants the 11-digit local number (01XXXXXXXXX). */
export function toLocalBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880')) return `0${digits.slice(3)}`;
  if (digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
  return digits;
}

type Json = Record<string, unknown>;

function num(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function str(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  const s = String(value).trim();
  return s ? s : undefined;
}

function obj(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : {};
}

function arr(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(obj) : [];
}

const PATHAO_STEPS = [
  'Accepted',
  'Picked',
  'In-Transit',
  'Ready for Delivery',
  'Delivered',
];

export function mapPathaoTracking(
  data: Json,
  consignmentId: string,
  phone: string,
): CourierLiveTracking {
  const order = obj(data['order']);
  const state = obj(data['state']);
  const log = arr(data['log']);

  const currentStatus =
    str(state['name']) ?? str(order['transfer_status']) ?? 'Unknown';
  const reachedGroups = new Map<string, string | undefined>();
  for (const entry of log) {
    const group = Array.isArray(entry['grouped_status'])
      ? str((entry['grouped_status'] as unknown[])[0])
      : undefined;
    if (group && !reachedGroups.has(group.toLowerCase())) {
      reachedGroups.set(group.toLowerCase(), str(entry['created_at']));
    }
  }
  const currentIdx = PATHAO_STEPS.findIndex(
    (s) => s.toLowerCase() === currentStatus.toLowerCase(),
  );
  const steps = PATHAO_STEPS.map((label, i) => ({
    label: label.replace('-', ' '),
    done:
      reachedGroups.has(label.toLowerCase()) ||
      (currentIdx >= 0 && i <= currentIdx),
    at: reachedGroups.get(label.toLowerCase()),
  }));

  return {
    provider: 'pathao',
    consignmentId: str(order['consignment']) ?? consignmentId,
    trackingUrl: pathaoTrackingUrl(consignmentId, phone),
    currentStatus,
    estimatedDate: str(order['estimated_date']),
    receiver: {
      name: str(order['recipient_name']),
      phone: str(order['recipient_phone']),
      address: str(order['recipient_address']),
    },
    collectableAmount: num(order['collectable_amount']),
    collectedAmount: num(order['collected_amount']),
    parcel: {
      description: str(order['order_description']),
      bookedAt: str(order['created_at']),
    },
    steps,
    events: log.map((entry) => ({
      at: str(entry['created_at']) ?? '',
      description: str(entry['desc']) ?? '',
      note: str(entry['notes']),
    })),
  };
}

export function mapCarrybeeTracking(
  data: Json,
  consignmentId: string,
  details?: { collectedAmount?: number; attempt?: number },
): CourierLiveTracking {
  const order = obj(data['order']);
  const agent = obj(data['agent']);
  const total = num(order['total_fee']);
  const cod = num(order['cod_fee']);
  const agentName = str(agent['name']);

  return {
    provider: 'carrybee',
    consignmentId: str(order['consignment_id']) ?? consignmentId,
    trackingUrl: carrybeeTrackingUrl(consignmentId),
    currentStatus: str(order['current_status']) ?? 'Unknown',
    estimatedDate: str(order['estimated_date']),
    receiver: {
      name: str(order['receiver_name']),
      address: str(order['receiver_address']),
    },
    collectableAmount: num(order['collectable_amount']),
    collectedAmount: details?.collectedAmount,
    // `delivery_fee` comes back in an inconsistent unit; derive from total − COD.
    charges:
      total !== undefined
        ? { total, cod: cod ?? 0, delivery: Math.max(0, total - (cod ?? 0)) }
        : undefined,
    attempt: details?.attempt,
    parcel: {
      quantity: num(order['quantity']),
      weightGrams: num(order['weight']),
      description: str(order['product_description']),
      bookedAt: str(order['created_at']),
    },
    deliveryAgent: agentName
      ? { name: agentName, phone: str(agent['phone']) }
      : undefined,
    steps: arr(data['states']).map((s) => ({
      label: str(s['plain_text']) ?? str(s['slug']) ?? '',
      done: Number(s['status']) === 1,
      at: str(s['happened_at']),
    })),
    events: arr(data['logs']).map((entry) => ({
      at: str(entry['date_time_tz']) ?? str(entry['date_time']) ?? '',
      description: str(entry['title']) ?? '',
    })),
  };
}

@Injectable()
export class CourierLiveTrackingService {
  private readonly logger = new Logger(CourierLiveTrackingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly carrybee: CarrybeeCourierService,
  ) {}

  async getLiveTracking(
    organizationId: string,
    idOrNumber: string,
  ): Promise<CourierLiveTracking> {
    const order = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ id: idOrNumber }, { orderNumber: idOrNumber }],
      },
      select: {
        customerPhone: true,
        courierProvider: true,
        courierConsignmentId: true,
        courierTrackingCode: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const consignmentId = (
      order.courierConsignmentId ??
      order.courierTrackingCode ??
      ''
    ).trim();
    const provider = (order.courierProvider ?? '').toLowerCase();
    if (!consignmentId || (provider !== 'pathao' && provider !== 'carrybee')) {
      throw new BadRequestException(
        'This order is not booked with Pathao or Carrybee',
      );
    }

    if (provider === 'pathao') {
      const phone = toLocalBdPhone(order.customerPhone);
      const data = await this.fetchJson(
        PATHAO_TRACKING_API,
        {
          method: 'POST',
          body: JSON.stringify({
            consignment_id: consignmentId,
            phone_no: phone,
          }),
        },
        'Pathao',
      );
      return mapPathaoTracking(obj(data['data']), consignmentId, phone);
    }

    const [data, details] = await Promise.all([
      this.fetchJson(
        `${CARRYBEE_TRACKING_API}?consignment_id=${encodeURIComponent(consignmentId)}`,
        { method: 'GET' },
        'Carrybee',
      ),
      this.carrybee
        .getOrderDetails(organizationId, consignmentId)
        .then((d) => ({
          collectedAmount: num(d.collectedAmount),
          attempt: d.attempt,
        }))
        .catch((err: unknown) => {
          this.logger.warn(
            `Carrybee details for ${consignmentId} unavailable: ${err instanceof Error ? err.message : err}`,
          );
          return undefined;
        }),
    ]);
    return mapCarrybeeTracking(obj(data['data']), consignmentId, details);
  }

  private async fetchJson(
    url: string,
    init: RequestInit,
    label: string,
  ): Promise<Json> {
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'network error';
      throw new BadGatewayException(`${label} tracking unreachable: ${detail}`);
    }
    const json = obj(await res.json().catch(() => ({})));
    if (!res.ok || json['error'] === true || json['type'] === 'error') {
      const message = str(json['message']);
      throw new BadGatewayException(
        `${label} tracking not available${message ? `: ${message}` : ` (HTTP ${res.status})`}`,
      );
    }
    return json;
  }
}
