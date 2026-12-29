import type { CompleteEmployeePromotionPayload, EmployeeCareerDueItem, EmployeeCareerDueQueue, EmployeeCareerEvent, ExtendEmployeeCareerTrackPayload, MakeEmployeePermanentPayload, SetEmployeeCareerTrackPayload, SetEmployeePromotionReviewPayload } from '@laam/types';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';
export declare class EmployeeCareerService {
    private readonly prisma;
    private readonly notifications;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    /** Prisma delegate — fails loudly if client was generated before the career migration. */
    private events;
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private getEmployeeOrThrow;
    private mapEvent;
    listEvents(organizationId: string, employeeId: string, options?: {
        page?: number;
        pageSize?: number;
    }): Promise<{
        items: EmployeeCareerEvent[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    private writeEvent;
    setTrack(organizationId: string, employeeId: string, payload: SetEmployeeCareerTrackPayload, actorUserId?: string | null): Promise<{
        ok: true;
    }>;
    extendTrack(organizationId: string, employeeId: string, payload: ExtendEmployeeCareerTrackPayload, actorUserId?: string | null): Promise<{
        ok: true;
    }>;
    makePermanent(organizationId: string, employeeId: string, payload: MakeEmployeePermanentPayload, actorUserId?: string | null): Promise<{
        ok: true;
    }>;
    setPromotionReview(organizationId: string, employeeId: string, payload: SetEmployeePromotionReviewPayload, actorUserId?: string | null): Promise<{
        ok: true;
    }>;
    completePromotion(organizationId: string, employeeId: string, payload: CompleteEmployeePromotionPayload, actorUserId?: string | null): Promise<{
        ok: true;
    }>;
    listDueSoon(organizationId: string, withinDays?: number): Promise<EmployeeCareerDueItem[]>;
    getDueSoonQueue(organizationId: string, withinDays?: number): Promise<EmployeeCareerDueQueue>;
    /**
     * Fan-out due-soon items to users with attendance.manage (once per day per item).
     */
    notifyDueSoon(organizationId: string): Promise<{
        sent: number;
    }>;
}
//# sourceMappingURL=employee-career.service.d.ts.map