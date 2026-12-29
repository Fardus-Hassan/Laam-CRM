import type { Prisma } from '@prisma/client';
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
export declare const ORDER_CLIENT_ACTIVITY_LABELS: {
    readonly whatsapp_opened: {
        readonly type: "note";
        readonly label: "WhatsApp opened";
    };
    readonly phone_copied: {
        readonly type: "note";
        readonly label: "Phone copied";
    };
    readonly print_invoice: {
        readonly type: "note";
        readonly label: "Invoice printed";
    };
    readonly print_packing: {
        readonly type: "note";
        readonly label: "Packing slip printed";
    };
    readonly print_barcode: {
        readonly type: "note";
        readonly label: "Barcode printed";
    };
};
export type OrderClientActivityAction = keyof typeof ORDER_CLIENT_ACTIVITY_LABELS;
export declare class OrderActivityService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    actorName(userId: string | null | undefined): Promise<string | null>;
    /**
     * Persist an order Activity row. Failures are logged and never throw when
     * called outside a transaction (so dial / print still succeed).
     */
    record(input: OrderActivityRecordInput, client?: Client): Promise<void>;
}
/** "a → b" lines for fields that changed. */
export declare function describeFieldChanges(before: Record<string, unknown>, after: Record<string, unknown>, labels: Record<string, string>): string | null;
/** Short member name for Activity titles: "Name (email)" → "Name". */
export declare function memberActivityDisplayName(actorName?: string | null): string;
export {};
//# sourceMappingURL=order-activity.service.d.ts.map