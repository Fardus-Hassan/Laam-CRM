import type { Prisma } from '@prisma/client';
import type { ActorLabel } from '../common/actor.util';
import type { PrismaService } from '../prisma/prisma.service';
export type CustomerActivityJson = {
    id: string;
    label: string;
    description?: string;
    timestamp: string;
    actorName?: string;
};
export declare const NOTE_UPDATED_LABEL = "Note updated";
export declare const TAGS_UPDATED_LABEL = "Tags updated";
export declare const STATUS_CHANGED_LABEL = "Status changed";
export declare const ASSIGNED_LABEL = "Assigned";
export declare const UNASSIGNED_LABEL = "Unassigned";
export declare const FOLLOWUP_UPDATED_LABEL = "Follow-up updated";
export declare const CUSTOMER_UPDATED_LABEL = "Customer updated";
export declare const CUSTOMER_CREATED_LABEL = "Customer created";
export declare function parseCustomerActivities(value: unknown): CustomerActivityJson[];
export declare function appendCustomerActivity(existing: CustomerActivityJson[], entry: Omit<CustomerActivityJson, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
}): CustomerActivityJson[];
export declare function describeTagChange(prev: string[], next: string[]): string;
export declare function appendNoteActivity(existing: CustomerActivityJson[], note: string | null | undefined, actor?: ActorLabel): CustomerActivityJson[];
export declare function appendTagActivity(existing: CustomerActivityJson[], prev: string[], next: string[], actor?: ActorLabel): CustomerActivityJson[];
export declare function appendStoredCustomerActivity(db: Prisma.TransactionClient | PrismaService, organizationId: string, customerId: string, entry: Omit<CustomerActivityJson, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: string;
}): Promise<void>;
//# sourceMappingURL=customer-activity.util.d.ts.map