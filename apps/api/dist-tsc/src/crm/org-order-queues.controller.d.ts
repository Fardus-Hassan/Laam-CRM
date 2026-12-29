import { type AuthUserPayload } from '../common/decorators';
import { OrgOrderQueuesService } from './org-order-queues.service';
declare class UpsertOrderQueueDto {
    id?: string;
    slug: string;
    label: string;
    description?: string;
    sidebarOrder?: number;
    showInNav?: boolean;
    defaultChildSlug?: string | null;
    followUpDue?: boolean;
}
declare class RenameQueueDto {
    label: string;
}
declare class QueueNavDto {
    showInNav: boolean;
}
export declare class OrgOrderQueuesController {
    private readonly queues;
    constructor(queues: OrgOrderQueuesService);
    list(user: AuthUserPayload, includeInactive?: string): Promise<{
        slug: string;
        label: string;
        href: string;
        kind: "failed" | "payments" | "list" | "form" | "tool";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sidebarOrder: number;
        title: string;
        description: string;
        showInNav: boolean;
        id?: string | undefined;
        childStatusSlugs?: string[] | undefined;
        defaultChildSlug?: string | undefined;
        followUpDue?: boolean | undefined;
        isSystem?: boolean | undefined;
        isActive?: boolean | undefined;
    }[]>;
    upsert(user: AuthUserPayload, body: UpsertOrderQueueDto): Promise<{
        slug: string;
        label: string;
        href: string;
        kind: "failed" | "payments" | "list" | "form" | "tool";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sidebarOrder: number;
        title: string;
        description: string;
        showInNav: boolean;
        id?: string | undefined;
        childStatusSlugs?: string[] | undefined;
        defaultChildSlug?: string | undefined;
        followUpDue?: boolean | undefined;
        isSystem?: boolean | undefined;
        isActive?: boolean | undefined;
    }>;
    rename(user: AuthUserPayload, id: string, body: RenameQueueDto): Promise<{
        slug: string;
        label: string;
        href: string;
        kind: "failed" | "payments" | "list" | "form" | "tool";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sidebarOrder: number;
        title: string;
        description: string;
        showInNav: boolean;
        id?: string | undefined;
        childStatusSlugs?: string[] | undefined;
        defaultChildSlug?: string | undefined;
        followUpDue?: boolean | undefined;
        isSystem?: boolean | undefined;
        isActive?: boolean | undefined;
    }>;
    setNav(user: AuthUserPayload, id: string, body: QueueNavDto): Promise<{
        slug: string;
        label: string;
        href: string;
        kind: "failed" | "payments" | "list" | "form" | "tool";
        displayMode: "sidebar" | "nested_tab" | "filter_only" | "sidebar_and_tab";
        sidebarOrder: number;
        title: string;
        description: string;
        showInNav: boolean;
        id?: string | undefined;
        childStatusSlugs?: string[] | undefined;
        defaultChildSlug?: string | undefined;
        followUpDue?: boolean | undefined;
        isSystem?: boolean | undefined;
        isActive?: boolean | undefined;
    }>;
    deactivate(user: AuthUserPayload, id: string): Promise<{
        ok: true;
    }>;
}
export {};
//# sourceMappingURL=org-order-queues.controller.d.ts.map