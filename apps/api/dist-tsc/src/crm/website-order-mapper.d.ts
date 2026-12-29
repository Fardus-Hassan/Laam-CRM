import type { IncompleteReason, WebsiteOrderIngestPayload } from '@laam/types';
import { z } from 'zod';
export declare const websiteIngestLineSchema: z.ZodObject<{
    sku: z.ZodOptional<z.ZodString>;
    productName: z.ZodString;
    variationLabel: z.ZodOptional<z.ZodString>;
    quantity: z.ZodNumber;
    unitPrice: z.ZodNumber;
    discount: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const websiteIngestPayloadSchema: z.ZodObject<{
    externalOrderId: z.ZodString;
    customerName: z.ZodString;
    customerPhone: z.ZodString;
    customerEmail: z.ZodUnion<[z.ZodOptional<z.ZodString>, z.ZodLiteral<"">]>;
    altMobile: z.ZodOptional<z.ZodString>;
    shippingAddress: z.ZodString;
    shippingArea: z.ZodOptional<z.ZodString>;
    district: z.ZodOptional<z.ZodString>;
    paymentMethod: z.ZodOptional<z.ZodString>;
    paidAmount: z.ZodOptional<z.ZodNumber>;
    deliveryCharge: z.ZodOptional<z.ZodNumber>;
    discount: z.ZodOptional<z.ZodNumber>;
    notes: z.ZodOptional<z.ZodString>;
    orderDate: z.ZodOptional<z.ZodString>;
    submittedAt: z.ZodOptional<z.ZodString>;
    clientIp: z.ZodOptional<z.ZodString>;
    utmSource: z.ZodOptional<z.ZodString>;
    utmId: z.ZodOptional<z.ZodString>;
    utmContent: z.ZodOptional<z.ZodString>;
    utmCampaign: z.ZodOptional<z.ZodString>;
    utmMedium: z.ZodOptional<z.ZodString>;
    landingUrl: z.ZodOptional<z.ZodString>;
    referrerUrl: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodString>;
    incompleteReason: z.ZodOptional<z.ZodString>;
    externalStatus: z.ZodOptional<z.ZodString>;
    lineItems: z.ZodArray<z.ZodObject<{
        sku: z.ZodOptional<z.ZodString>;
        productName: z.ZodString;
        variationLabel: z.ZodOptional<z.ZodString>;
        quantity: z.ZodNumber;
        unitPrice: z.ZodNumber;
        discount: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
}, z.core.$strip>;
/**
 * Money already collected online. Woo also stamps `date_paid` when a COD order
 * moves to processing, so COD (or an unknown gateway) is never counted as paid —
 * the courier must collect the full amount.
 */
export declare function wooPrepaidAmount(order: Record<string, unknown>, paymentMethod: string | undefined): number;
/** Woo `*_gmt` fields are UTC without a zone suffix ("2026-09-30T20:00:00"). */
export declare function wooGmtDate(value: unknown): string | undefined;
/** http(s) URL only, truncated — anything else (javascript:, junk) is dropped. */
export declare function safeHttpUrl(value: string | undefined, max: number): string | undefined;
/**
 * Map Woo payment_method / title → CRM form-option values (cod, bkash, …).
 * Unknown methods keep the original text so ingest still succeeds.
 */
export declare function normalizeWooPaymentMethod(method?: string | null, title?: string | null): string | undefined;
export type WooStatusIntake = {
    /** CRM status slug: `incomplete` for leads, `pending` for real submits. */
    status: string;
    incompleteReason?: IncompleteReason;
    /** Normalized Woo slug (no `wc-` prefix), for display. */
    externalStatus?: string;
};
/**
 * Map WooCommerce order status (core + Laam plugin custom statuses) → CRM intake.
 * Only Processing / Completed are real orders; everything else is an Incomplete
 * lead with a reason. Custom slugs are matched by keyword so small naming
 * differences in the plugin (`wc-blocked-ip`, `blocked_ip`, …) still land right.
 */
export declare function classifyWooStatus(wooStatus?: string | null): WooStatusIntake;
/** CRM status slug only (see `classifyWooStatus` for the reason). */
export declare function normalizeWooOrderStatus(wooStatus?: string | null): string;
/**
 * Map WooCommerce order.created / order.updated webhook (REST v3 shape) → canonical.
 */
export declare function mapWooCommercePayload(body: unknown): WebsiteOrderIngestPayload;
//# sourceMappingURL=website-order-mapper.d.ts.map