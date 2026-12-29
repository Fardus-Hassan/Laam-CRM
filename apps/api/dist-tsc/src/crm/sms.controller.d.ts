import { type AuthUserPayload } from '../common/decorators';
import { SmsFollowupService } from './sms-followup.service';
import { SmsService } from './sms.service';
declare class SmsAutomationDto {
    autoSmsOnStatusChange?: boolean;
    statusSmsMap?: Record<string, string>;
}
export declare class SmsSettingsController {
    private readonly sms;
    private readonly followups;
    constructor(sms: SmsService, followups: SmsFollowupService);
    get(user: AuthUserPayload): Promise<{
        provider: "custom";
        enabled: boolean;
        hasCredentials: boolean;
        apiUrlMasked: string | null;
        httpMethod: "GET" | "POST";
        paramsTemplateMasked: string | null;
        hasHeaders: boolean;
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        lastSentAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    upsert(user: AuthUserPayload, body: unknown): Promise<{
        provider: "custom";
        enabled: boolean;
        hasCredentials: boolean;
        apiUrlMasked: string | null;
        httpMethod: "GET" | "POST";
        paramsTemplateMasked: string | null;
        hasHeaders: boolean;
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        lastSentAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    disconnect(user: AuthUserPayload): Promise<{
        provider: "custom";
        enabled: boolean;
        hasCredentials: boolean;
        apiUrlMasked: string | null;
        httpMethod: "GET" | "POST";
        paramsTemplateMasked: string | null;
        hasHeaders: boolean;
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        lastSentAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    updateAutomation(user: AuthUserPayload, body: SmsAutomationDto): Promise<{
        provider: "custom";
        enabled: boolean;
        hasCredentials: boolean;
        apiUrlMasked: string | null;
        httpMethod: "GET" | "POST";
        paramsTemplateMasked: string | null;
        hasHeaders: boolean;
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        lastSentAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    test(user: AuthUserPayload, body: unknown): Promise<{
        ok: boolean;
        toPhone: string;
        logId?: string | undefined;
        message?: string | undefined;
    }>;
    listTemplates(user: AuthUserPayload): Promise<{
        id: string;
        slug: string;
        label: string;
        message: string;
        enabled: boolean;
        sortOrder: number;
        updatedAt: string;
    }[]>;
    upsertTemplate(user: AuthUserPayload, body: unknown): Promise<{
        id: string;
        slug: string;
        label: string;
        message: string;
        enabled: boolean;
        sortOrder: number;
        updatedAt: string;
    }>;
    getFollowups(user: AuthUserPayload): Promise<{
        enabled: boolean;
        sendHour: number;
        rules: {
            statusSlug: string;
            daysAfter: number;
            message: string;
            enabled: boolean;
            id: string;
        }[];
    }>;
    saveFollowups(user: AuthUserPayload, body: unknown): Promise<{
        enabled: boolean;
        sendHour: number;
        rules: {
            statusSlug: string;
            daysAfter: number;
            message: string;
            enabled: boolean;
            id: string;
        }[];
    }>;
}
export declare class OrderSmsController {
    private readonly sms;
    constructor(sms: SmsService);
    bulkSms(user: AuthUserPayload, body: unknown): Promise<{
        successCount: number;
        failedCount: number;
        message: string;
    }>;
    sendOrderSms(user: AuthUserPayload, id: string, body: unknown): Promise<{
        ok: boolean;
        toPhone: string;
        logId?: string | undefined;
        message?: string | undefined;
    }>;
}
export declare class CustomerSmsController {
    private readonly sms;
    constructor(sms: SmsService);
    sendCustomerSms(user: AuthUserPayload, id: string, body: unknown): Promise<{
        ok: boolean;
        toPhone: string;
        logId?: string | undefined;
        message?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=sms.controller.d.ts.map