import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/** Pathao official Woo plugin echoes this on every webhook reply. */
export const PATHAO_WEBHOOK_HANDSHAKE_SECRET =
  'f3992ecc-59da-4cbe-a049-a13da2018d51';

export const PATHAO_HANDSHAKE_HEADER =
  'X-Pathao-Merchant-Webhook-Integration-Secret';
export const CARRYBEE_HANDSHAKE_HEADER = 'X-CB-Webhook-Integration-Header';

export type CourierWebhookProvider = 'pathao' | 'carrybee';

export function hashWebhookToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function generateWebhookToken(): string {
  return `laam_cw_${randomBytes(24).toString('base64url')}`;
}

export function generateWebhookSecret(): string {
  return randomBytes(32).toString('hex');
}

export function publicApiBase(): string {
  const raw = (
    process.env['PUBLIC_API_URL'] ??
    process.env['API_PUBLIC_URL'] ??
    process.env['NEXT_PUBLIC_API_URL'] ??
    ''
  )
    .trim()
    .replace(/\/$/, '');
  if (raw) {
    return raw.endsWith('/api') ? raw : `${raw}/api`;
  }
  const web = (process.env['WEB_URL'] ?? '').trim().replace(/\/$/, '');
  if (web) return `${web}/api`;
  return `http://localhost:${process.env['PORT'] ?? '3333'}/api`;
}

export function courierWebhookUrl(
  provider: CourierWebhookProvider,
  token: string,
): string {
  return `${publicApiBase()}/crm/webhooks/${provider}/${encodeURIComponent(token)}`;
}

export function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? '').trim();
}

export function secretsEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export function readWebhookBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  return body as Record<string, unknown>;
}

export function webhookEventName(body: Record<string, unknown>): string {
  const event = body['event'] ?? body['event_name'] ?? body['type'];
  return typeof event === 'string' ? event.trim().toLowerCase() : '';
}

export function isCourierWebhookHandshake(
  provider: CourierWebhookProvider,
  body: Record<string, unknown>,
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const event = webhookEventName(body);
  if (
    event === 'webhook_integration' ||
    event === 'integration' ||
    event === 'handshake'
  ) {
    return true;
  }
  if (provider === 'carrybee') {
    const handshake = headerValue(headers, CARRYBEE_HANDSHAKE_HEADER);
    const consignment = extractConsignmentId(body);
    if (handshake && !consignment) return true;
  }
  return false;
}

export function extractConsignmentId(body: Record<string, unknown>): string {
  const keys = [
    'consignment_id',
    'consignmentId',
    'tracking_code',
    'trackingCode',
  ];
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  const nested = body['data'];
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    return extractConsignmentId(nested as Record<string, unknown>);
  }
  const order = body['order'];
  if (order && typeof order === 'object' && !Array.isArray(order)) {
    return extractConsignmentId(order as Record<string, unknown>);
  }
  return '';
}

export function extractMerchantOrderId(body: Record<string, unknown>): string {
  const keys = ['merchant_order_id', 'merchantOrderId'];
  for (const key of keys) {
    const value = body[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  const nested = body['data'];
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    return extractMerchantOrderId(nested as Record<string, unknown>);
  }
  const order = body['order'];
  if (order && typeof order === 'object' && !Array.isArray(order)) {
    return extractMerchantOrderId(order as Record<string, unknown>);
  }
  return '';
}

export function courierSignatureHeader(
  provider: CourierWebhookProvider,
  headers: Record<string, string | string[] | undefined>,
): string {
  if (provider === 'pathao') {
    return (
      headerValue(headers, 'x-pathao-signature') ||
      headerValue(headers, 'x-pathao-webhook-signature')
    );
  }
  return (
    headerValue(headers, 'x-carrybee-webhook-signature') ||
    headerValue(headers, 'x-cb-webhook-signature') ||
    headerValue(headers, 'x-carrybee-signature')
  );
}
