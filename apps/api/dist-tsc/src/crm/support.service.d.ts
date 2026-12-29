import type { CreateTicketPayload, SupportTicket, TicketListQuery, TicketListResponse, TicketStatus } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
export declare class SupportService {
    private readonly prisma;
    private readonly notifications;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string, query: TicketListQuery): Promise<TicketListResponse>;
    getById(organizationId: string, id: string): Promise<SupportTicket>;
    create(organizationId: string, input: CreateTicketPayload, actor?: ActorLabel): Promise<SupportTicket>;
    reply(organizationId: string, id: string, body: string, actor?: ActorLabel): Promise<SupportTicket>;
    updateStatus(organizationId: string, id: string, status: TicketStatus, actor?: ActorLabel): Promise<SupportTicket>;
    openCount(organizationId: string): Promise<number>;
    private toTicket;
    private readMessages;
}
//# sourceMappingURL=support.service.d.ts.map