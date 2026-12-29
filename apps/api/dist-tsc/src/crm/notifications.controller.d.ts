import { MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { type AuthUserPayload } from '../common/decorators';
import { NotificationsService } from './notifications.service';
declare class BulkDeleteNotificationsDto {
    ids: string[];
}
export declare class NotificationsController {
    private readonly notifications;
    constructor(notifications: NotificationsService);
    list(user: AuthUserPayload, cursor?: string, limitRaw?: string, search?: string, date?: string, dateFrom?: string, dateTo?: string): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).AppNotification[];
        nextCursor: string | null;
    }>;
    unreadCount(user: AuthUserPayload): Promise<number>;
    stream(user: AuthUserPayload): Observable<MessageEvent>;
    markAllRead(user: AuthUserPayload): Promise<{
        ok: boolean;
    }>;
    bulkDelete(user: AuthUserPayload, body: BulkDeleteNotificationsDto): Promise<{
        deleted: number;
    }>;
    markRead(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
    remove(user: AuthUserPayload, id: string): Promise<{
        ok: boolean;
    }>;
}
export {};
//# sourceMappingURL=notifications.controller.d.ts.map