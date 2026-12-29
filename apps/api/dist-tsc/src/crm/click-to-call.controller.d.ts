import { type AuthUserPayload } from '../common/decorators';
import { ClickToCallService } from './click-to-call.service';
export declare class ClickToCallController {
    private readonly clickToCall;
    constructor(clickToCall: ClickToCallService);
    getSettings(user: AuthUserPayload): Promise<{
        enabled: boolean;
        hasCredentials: boolean;
        clickToCallUrlMasked: string | null;
        hangupUrlMasked: string | null;
        agentEmailMasked: string | null;
        hasAuthorization: boolean;
        myDialerAgentEmail: string | null;
        lastCalledAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    upsertSettings(user: AuthUserPayload, body: unknown): Promise<{
        enabled: boolean;
        hasCredentials: boolean;
        clickToCallUrlMasked: string | null;
        hangupUrlMasked: string | null;
        agentEmailMasked: string | null;
        hasAuthorization: boolean;
        myDialerAgentEmail: string | null;
        lastCalledAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    disconnect(user: AuthUserPayload): Promise<{
        enabled: boolean;
        hasCredentials: boolean;
        clickToCallUrlMasked: string | null;
        hangupUrlMasked: string | null;
        agentEmailMasked: string | null;
        hasAuthorization: boolean;
        myDialerAgentEmail: string | null;
        lastCalledAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    updateMyAgentEmail(user: AuthUserPayload, body: unknown): Promise<{
        enabled: boolean;
        hasCredentials: boolean;
        clickToCallUrlMasked: string | null;
        hangupUrlMasked: string | null;
        agentEmailMasked: string | null;
        hasAuthorization: boolean;
        myDialerAgentEmail: string | null;
        lastCalledAt: string | null;
        lastError: string | null;
        updatedAt: string;
    }>;
    dial(user: AuthUserPayload, body: unknown): Promise<{
        ok: boolean;
        callingHistoryId: number;
        phoneNumber: string;
        message?: string | undefined;
    }>;
    hangup(user: AuthUserPayload): Promise<{
        ok: boolean;
        message?: string | undefined;
    }>;
}
//# sourceMappingURL=click-to-call.controller.d.ts.map