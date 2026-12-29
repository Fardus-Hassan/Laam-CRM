import type { ClickToCallDialPayload, ClickToCallDialResult, ClickToCallHangupResult, ClickToCallSettings, UpsertClickToCallPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { OrderActivityService } from './order-activity.service';
/** BD local form preferred by dialer samples: 01XXXXXXXXX */
export declare function toDialerPhone(raw: string): string;
export declare class ClickToCallService {
    private readonly prisma;
    private readonly orderActivity;
    constructor(prisma: PrismaService, orderActivity: OrderActivityService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    getPublic(organizationId: string, userId?: string | null): Promise<ClickToCallSettings>;
    upsert(organizationId: string, payload: UpsertClickToCallPayload, userId?: string | null): Promise<ClickToCallSettings>;
    disconnect(organizationId: string, userId?: string | null): Promise<ClickToCallSettings>;
    updateMyDialerAgentEmail(organizationId: string, userId: string, dialerAgentEmail: string): Promise<ClickToCallSettings>;
    dial(organizationId: string, payload: ClickToCallDialPayload, agentUserId?: string | null): Promise<ClickToCallDialResult>;
    hangup(organizationId: string, agentUserId?: string | null): Promise<ClickToCallHangupResult>;
    private recordCallActivity;
    /** Profile Work email for the CRM user (AttendanceEmployee.email). */
    private resolveWorkEmailForUser;
    /**
     * Prefer the caller's employee Work email (My profile).
     * Org Click-to-call agent email is fallback only.
     */
    private resolveAgentEmail;
    private requireReady;
    private readSecrets;
    private postJson;
}
//# sourceMappingURL=click-to-call.service.d.ts.map