import { type AuthUserPayload } from '../common/decorators';
import { SecurityBlocksService } from './security-blocks.service';
export declare class SecurityBlocksController {
    private readonly security;
    constructor(security: SecurityBlocksService);
    list(user: AuthUserPayload, type?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            type: "ip" | "mobile";
            value: string;
            reason: "other" | "manual" | "fraud" | "duplicate" | "abuse" | "chargeback";
            blockedBy: string;
            blockedByName: string;
            createdAt: string;
            note?: string | undefined;
            expiresAt?: string | undefined;
            orderCount?: number | undefined;
            lastOrderId?: string | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            total: number;
            ipCount: number;
            mobileCount: number;
            expiringSoon: number;
        };
    }>;
    create(user: AuthUserPayload, body: unknown): Promise<{
        id: string;
        type: "ip" | "mobile";
        value: string;
        reason: "other" | "manual" | "fraud" | "duplicate" | "abuse" | "chargeback";
        blockedBy: string;
        blockedByName: string;
        createdAt: string;
        note?: string | undefined;
        expiresAt?: string | undefined;
        orderCount?: number | undefined;
        lastOrderId?: string | undefined;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
//# sourceMappingURL=security-blocks.controller.d.ts.map