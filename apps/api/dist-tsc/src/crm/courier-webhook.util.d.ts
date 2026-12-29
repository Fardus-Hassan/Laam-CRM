/** Pathao official Woo plugin echoes this on every webhook reply. */
export declare const PATHAO_WEBHOOK_HANDSHAKE_SECRET = "f3992ecc-59da-4cbe-a049-a13da2018d51";
export declare const PATHAO_HANDSHAKE_HEADER = "X-Pathao-Merchant-Webhook-Integration-Secret";
export declare const CARRYBEE_HANDSHAKE_HEADER = "X-CB-Webhook-Integration-Header";
export type CourierWebhookProvider = 'pathao' | 'carrybee';
export declare function hashWebhookToken(token: string): string;
export declare function generateWebhookToken(): string;
export declare function generateWebhookSecret(): string;
export declare function publicApiBase(): string;
export declare function courierWebhookUrl(provider: CourierWebhookProvider, token: string): string;
export declare function headerValue(headers: Record<string, string | string[] | undefined>, name: string): string;
export declare function secretsEqual(provided: string, expected: string): boolean;
export declare function readWebhookBody(body: unknown): Record<string, unknown>;
export declare function webhookEventName(body: Record<string, unknown>): string;
export declare function isCourierWebhookHandshake(provider: CourierWebhookProvider, body: Record<string, unknown>, headers: Record<string, string | string[] | undefined>): boolean;
export declare function extractConsignmentId(body: Record<string, unknown>): string;
export declare function extractMerchantOrderId(body: Record<string, unknown>): string;
export declare function courierSignatureHeader(provider: CourierWebhookProvider, headers: Record<string, string | string[] | undefined>): string;
//# sourceMappingURL=courier-webhook.util.d.ts.map