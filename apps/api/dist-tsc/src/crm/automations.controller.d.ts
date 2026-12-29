import { type AuthUserPayload } from '../common/decorators';
import { AutomationsService } from './automations.service';
declare class UpsertAutomationsDto {
    autoSmsOnStatusChange?: boolean;
    statusSmsMap?: Record<string, string>;
    autoFollowupOnStatusChange?: boolean;
    statusFollowupMap?: Record<string, {
        queue?: number;
        delayDays?: number;
        note?: string;
    }>;
}
export declare class AutomationsController {
    private readonly automations;
    constructor(automations: AutomationsService);
    get(user: AuthUserPayload): Promise<{
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        autoFollowupOnStatusChange: boolean;
        statusFollowupMap: Record<string, {
            queue: number;
            delayDays: number;
            note?: string | undefined;
        }>;
        smsEnabled: boolean;
        updatedAt: string;
    }>;
    put(user: AuthUserPayload, body: UpsertAutomationsDto): Promise<{
        autoSmsOnStatusChange: boolean;
        statusSmsMap: Record<string, string>;
        autoFollowupOnStatusChange: boolean;
        statusFollowupMap: Record<string, {
            queue: number;
            delayDays: number;
            note?: string | undefined;
        }>;
        smsEnabled: boolean;
        updatedAt: string;
    }>;
}
export {};
//# sourceMappingURL=automations.controller.d.ts.map