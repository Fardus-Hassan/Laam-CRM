import type { TaskPriority, TaskRelatedType, TaskStatus, TaskType } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { TasksService } from './tasks.service';
declare class CreateTaskDto {
    title: string;
    description?: string;
    taskType?: TaskType;
    priority?: TaskPriority;
    dueDate?: string;
    dueTime?: string;
    assignedAgentName?: string;
    relatedType?: TaskRelatedType;
    relatedId?: string;
    relatedLabel?: string;
    customerName?: string;
    customerPhone?: string;
    notes?: string;
    tags?: string[];
}
declare class UpdateTaskDto {
    title?: string;
    description?: string;
    taskType?: TaskType;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueDate?: string;
    dueTime?: string;
    assignedAgentName?: string;
    notes?: string;
    tags?: string[];
}
declare class BulkTasksDto {
    taskIds: string[];
    status?: TaskStatus;
    priority?: TaskPriority;
    assignedAgentName?: string;
    dueDate?: string;
}
export declare class TasksController {
    private readonly tasks;
    constructor(tasks: TasksService);
    private actor;
    list(user: AuthUserPayload, filter?: string, status?: string, priority?: string, taskType?: string, search?: string, page?: string, pageSize?: string): Promise<{
        items: {
            id: string;
            title: string;
            taskType: "call_customer" | "confirm_order" | "courier_followup" | "payment_followup" | "lead_followup" | "delivery_issue" | "general";
            status: "pending" | "cancelled" | "done" | "in_progress";
            priority: "high" | "medium" | "low" | "urgent";
            createdAt: string;
            relatedType: "none" | "order" | "customer" | "lead" | "followup";
            tags: string[];
            description?: string | undefined;
            dueDate?: string | undefined;
            dueTime?: string | undefined;
            assignedAgentName?: string | undefined;
            createdByName?: string | undefined;
            completedAt?: string | undefined;
            relatedId?: string | undefined;
            relatedLabel?: string | undefined;
            customerName?: string | undefined;
            customerPhone?: string | undefined;
            hasNotes?: boolean | undefined;
        }[];
        total: number;
        page: number;
        pageSize: number;
        summary: {
            count: number;
            todayCount: number;
            overdueCount: number;
            doneCount: number;
            myTasksCount: number;
        };
        filters: {
            id: string;
            label: string;
            count: number;
        }[];
    }>;
    create(user: AuthUserPayload, body: CreateTaskDto): Promise<{
        id: string;
        title: string;
        taskType: "call_customer" | "confirm_order" | "courier_followup" | "payment_followup" | "lead_followup" | "delivery_issue" | "general";
        status: "pending" | "cancelled" | "done" | "in_progress";
        priority: "high" | "medium" | "low" | "urgent";
        createdAt: string;
        relatedType: "none" | "order" | "customer" | "lead" | "followup";
        tags: string[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        description?: string | undefined;
        dueDate?: string | undefined;
        dueTime?: string | undefined;
        assignedAgentName?: string | undefined;
        createdByName?: string | undefined;
        completedAt?: string | undefined;
        relatedId?: string | undefined;
        relatedLabel?: string | undefined;
        customerName?: string | undefined;
        customerPhone?: string | undefined;
        hasNotes?: boolean | undefined;
        notes?: string | undefined;
    }>;
    bulk(user: AuthUserPayload, body: BulkTasksDto): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    get(user: AuthUserPayload, id: string): Promise<{
        id: string;
        title: string;
        taskType: "call_customer" | "confirm_order" | "courier_followup" | "payment_followup" | "lead_followup" | "delivery_issue" | "general";
        status: "pending" | "cancelled" | "done" | "in_progress";
        priority: "high" | "medium" | "low" | "urgent";
        createdAt: string;
        relatedType: "none" | "order" | "customer" | "lead" | "followup";
        tags: string[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        description?: string | undefined;
        dueDate?: string | undefined;
        dueTime?: string | undefined;
        assignedAgentName?: string | undefined;
        createdByName?: string | undefined;
        completedAt?: string | undefined;
        relatedId?: string | undefined;
        relatedLabel?: string | undefined;
        customerName?: string | undefined;
        customerPhone?: string | undefined;
        hasNotes?: boolean | undefined;
        notes?: string | undefined;
    }>;
    update(user: AuthUserPayload, id: string, body: UpdateTaskDto): Promise<{
        id: string;
        title: string;
        taskType: "call_customer" | "confirm_order" | "courier_followup" | "payment_followup" | "lead_followup" | "delivery_issue" | "general";
        status: "pending" | "cancelled" | "done" | "in_progress";
        priority: "high" | "medium" | "low" | "urgent";
        createdAt: string;
        relatedType: "none" | "order" | "customer" | "lead" | "followup";
        tags: string[];
        activities: {
            id: string;
            label: string;
            timestamp: string;
            description?: string | undefined;
            actorName?: string | undefined;
        }[];
        description?: string | undefined;
        dueDate?: string | undefined;
        dueTime?: string | undefined;
        assignedAgentName?: string | undefined;
        createdByName?: string | undefined;
        completedAt?: string | undefined;
        relatedId?: string | undefined;
        relatedLabel?: string | undefined;
        customerName?: string | undefined;
        customerPhone?: string | undefined;
        hasNotes?: boolean | undefined;
        notes?: string | undefined;
    }>;
}
export {};
//# sourceMappingURL=tasks.controller.d.ts.map