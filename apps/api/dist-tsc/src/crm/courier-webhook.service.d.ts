import { PrismaService } from '../prisma/prisma.service';
import { CarrybeeSyncService } from './carrybee-sync.service';
import { type CourierWebhookProvider } from './courier-webhook.util';
import { PathaoSyncService } from './pathao-sync.service';
export type CourierWebhookHttpResult = {
    status: number;
    headers: Record<string, string>;
    body: Record<string, unknown>;
};
export declare class CourierWebhookService {
    private readonly prisma;
    private readonly pathaoSync;
    private readonly carrybeeSync;
    private readonly logger;
    constructor(prisma: PrismaService, pathaoSync: PathaoSyncService, carrybeeSync: CarrybeeSyncService);
    handle(provider: CourierWebhookProvider, token: string, headers: Record<string, string | string[] | undefined>, body: unknown): Promise<CourierWebhookHttpResult>;
    private findOrderWithRetry;
    /** Consignment wins. Merchant order number is only a fallback. */
    private findOrder;
    private handshakeHeaders;
    private markWebhook;
    private writeLog;
    private pause;
}
//# sourceMappingURL=courier-webhook.service.d.ts.map