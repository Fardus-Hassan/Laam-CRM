import { type AuthUserPayload } from '../common/decorators';
import { CourierPhoneHistoryService } from './courier-phone-history.service';
export declare class CourierPhoneHistoryController {
    private readonly history;
    constructor(history: CourierPhoneHistoryService);
    check(user: AuthUserPayload, phone?: string, refresh?: string): Promise<{
        phone: string;
        phoneNormalized: string;
        aggregate: {
            to: number;
            co: number;
            su: number;
            fa: number;
            label: string;
            percent: number;
        };
        providers: {
            provider: string;
            label: string;
            connected: boolean;
            available: boolean;
            countsAvailable: boolean;
            status?: "ready" | "soon" | "unavailable" | undefined;
            stats?: {
                to: number;
                co: number;
                su: number;
                fa: number;
                label: string;
                percent: number;
            } | undefined;
            rating?: string | undefined;
            riskLevel?: "high" | "medium" | "low" | undefined;
            logo?: string | undefined;
            error?: string | undefined;
            fetchedAt?: string | undefined;
        }[];
        fetchedAt: string;
        source: "live" | "cache";
        riskVerdict?: {
            level: string;
            label: string;
            action?: string | undefined;
            color?: string | undefined;
            reasons?: string[] | undefined;
        } | undefined;
        reports?: {
            title?: string | undefined;
            details?: string | undefined;
            date?: string | undefined;
            image?: string | undefined;
            source?: string | undefined;
        }[] | undefined;
        stale?: boolean | undefined;
    }>;
    refresh(user: AuthUserPayload, phone?: string): Promise<{
        phone: string;
        phoneNormalized: string;
        aggregate: {
            to: number;
            co: number;
            su: number;
            fa: number;
            label: string;
            percent: number;
        };
        providers: {
            provider: string;
            label: string;
            connected: boolean;
            available: boolean;
            countsAvailable: boolean;
            status?: "ready" | "soon" | "unavailable" | undefined;
            stats?: {
                to: number;
                co: number;
                su: number;
                fa: number;
                label: string;
                percent: number;
            } | undefined;
            rating?: string | undefined;
            riskLevel?: "high" | "medium" | "low" | undefined;
            logo?: string | undefined;
            error?: string | undefined;
            fetchedAt?: string | undefined;
        }[];
        fetchedAt: string;
        source: "live" | "cache";
        riskVerdict?: {
            level: string;
            label: string;
            action?: string | undefined;
            color?: string | undefined;
            reasons?: string[] | undefined;
        } | undefined;
        reports?: {
            title?: string | undefined;
            details?: string | undefined;
            date?: string | undefined;
            image?: string | undefined;
            source?: string | undefined;
        }[] | undefined;
        stale?: boolean | undefined;
    }>;
}
//# sourceMappingURL=courier-phone-history.controller.d.ts.map