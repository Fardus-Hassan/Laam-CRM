import { PrismaService } from '../prisma/prisma.service';
export declare class MetaCapiService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    /** Called after an order status change. Never throws. */
    onStatusChange(organizationId: string, orderId: string, status: string): Promise<void>;
    retryWaiting(): Promise<void>;
    testPixel(pixelId: string, tokenEnc: string): Promise<{
        ok: boolean;
        name: string | null;
        error?: string;
    }>;
    private dispatch;
    private readToken;
    private mark;
}
//# sourceMappingURL=meta-capi.service.d.ts.map