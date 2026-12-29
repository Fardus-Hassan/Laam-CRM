/**
 * WooCommerce webhook signature:
 * X-WC-Webhook-Signature = base64(hmac_sha256(rawBody, secret))
 * @see https://woocommerce.github.io/code-reference/files/woocommerce-includes-class-wc-webhook.html
 */
export declare function computeWooWebhookSignature(rawBody: Buffer | string, secret: string): string;
export declare function verifyWooWebhookSignature(opts: {
    rawBody: Buffer | string | undefined;
    signatureHeader: string | string[] | undefined;
    secret: string;
}): void;
/** Prefer shopper IP from payload; fall back to transport/request IP. Never store junk. */
export declare function resolveIngestShopperIp(opts: {
    payloadIp?: string | null;
    requestIp?: string | null;
    sanitize: (raw?: string | null) => string | undefined;
}): string | undefined;
/** First client IP from X-Forwarded-For / X-Real-IP / socket (trust proxy dependent). */
export declare function clientIpFromRequestLike(req: {
    headers: Record<string, string | string[] | undefined>;
    ip?: string;
    socket?: {
        remoteAddress?: string;
    };
}): string;
//# sourceMappingURL=website-ingest-security.util.d.ts.map