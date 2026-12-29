import { MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import { type AuthUserPayload } from '../common/decorators';
import { StaffPresenceService } from './staff-presence.service';
declare class PresenceTabDto {
    tabId: string;
}
declare class PresenceHeartbeatDto extends PresenceTabDto {
    /** active = this tab is visible and recently used. away = hidden or idle. */
    state: 'active' | 'away';
}
export declare class StaffPresenceController {
    private readonly presence;
    constructor(presence: StaffPresenceService);
    list(user: AuthUserPayload): never[] | Promise<{
        id: string;
        name: string;
        email: string;
        roleLabel: string;
        employeeId: string | null;
        employeeCode: string | null;
        avatarUrl: string | null;
        status: "online" | "away" | "offline";
        online: boolean;
        lastSeenAt: string | null;
    }[]>;
    stream(user: AuthUserPayload): Observable<MessageEvent>;
    heartbeat(user: AuthUserPayload, body: PresenceHeartbeatDto): {
        ok: boolean;
    };
    leave(user: AuthUserPayload, body: PresenceTabDto): {
        ok: boolean;
    };
}
export {};
//# sourceMappingURL=staff-presence.controller.d.ts.map