import { MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { AppNotification, NotificationType } from '@laam/types';
import { Observable } from 'rxjs';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { PrismaService } from '../prisma/prisma.service';
export type CreateNotificationInput = {
    organizationId: string;
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    href?: string;
};
export declare class NotificationsService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly permissions;
    private readonly logger;
    private purgeTimer;
    private readonly unreadBus;
    constructor(prisma: PrismaService, permissions: PermissionResolverService);
    /** Live unread stream for the notification bell (SSE). */
    watchUnread(userId: string): Observable<MessageEvent>;
    private publishUnread;
    onModuleInit(): void;
    onModuleDestroy(): void;
    purgeOlderThanRetention(): Promise<void>;
    private typesForPermissions;
    private toDto;
    listForUser(userId: string, options?: {
        cursor?: string;
        limit?: number;
        search?: string;
        date?: string;
        dateFrom?: string;
        dateTo?: string;
    }): Promise<{
        items: AppNotification[];
        nextCursor: string | null;
    }>;
    private buildCreatedAtFilter;
    /** Parse YYYY-MM-DD as local calendar day bounds in UTC wall-clock of that date. */
    private dayBounds;
    unreadCount(userId: string): Promise<number>;
    markRead(userId: string, id: string): Promise<void>;
    markAllRead(userId: string): Promise<void>;
    deleteOne(userId: string, id: string): Promise<void>;
    deleteMany(userId: string, ids: string[]): Promise<{
        deleted: number;
    }>;
    create(input: CreateNotificationInput): Promise<AppNotification>;
    /** Fire-and-forget role-scoped notify — never fails the business action. */
    notifySafe(input: {
        organizationId: string;
        type: NotificationType;
        title: string;
        body: string;
        href?: string;
        excludeUserId?: string;
    }): void;
    /**
     * True when this org already got a notification of this type recently
     * (optional href substring match for per-entity dedupe).
     */
    wasRecentlyNotified(input: {
        organizationId: string;
        type: NotificationType;
        withinMs: number;
        hrefContains?: string;
    }): Promise<boolean>;
    /**
     * Create one notification per org user that holds the type's permission
     * (and notifications.view).
     */
    notifyUsersWithPermission(input: {
        organizationId: string;
        type: NotificationType;
        title: string;
        body: string;
        href?: string;
        excludeUserId?: string;
    }): Promise<number>;
}
//# sourceMappingURL=notifications.service.d.ts.map