import { MessageEvent } from '@nestjs/common';
import type { StaffPresence } from '@laam/types';
import { Observable } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
export declare class StaffPresenceService {
    private readonly prisma;
    private readonly sessions;
    private readonly directoryCache;
    private readonly persistedAt;
    private readonly bus;
    private readonly sweepTimer;
    constructor(prisma: PrismaService);
    watch(organizationId: string): Observable<MessageEvent>;
    list(organizationId: string): Promise<StaffPresence[]>;
    heartbeat(organizationId: string, userId: string, tabId: string, state: 'active' | 'away'): void;
    leave(organizationId: string, userId: string, tabId: string): void;
    private orgSessions;
    private statusOf;
    private sweep;
    private remember;
    private persistLastSeen;
    private directory;
}
//# sourceMappingURL=staff-presence.service.d.ts.map