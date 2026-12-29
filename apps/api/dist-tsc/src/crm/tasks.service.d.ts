import type { CreateTaskPayload, TaskDetail, TaskListQuery, TaskListResponse, TaskPriority, TaskStatus, UpdateTaskPayload } from '@laam/types';
import type { ActorLabel } from '../common/actor.util';
import { PrismaService } from '../prisma/prisma.service';
export declare class TasksService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    list(organizationId: string, query: TaskListQuery, actor?: ActorLabel & {
        email?: string;
        rawName?: string;
    }): Promise<TaskListResponse>;
    getById(organizationId: string, id: string): Promise<TaskDetail>;
    create(organizationId: string, input: CreateTaskPayload, actor?: ActorLabel): Promise<TaskDetail>;
    update(organizationId: string, id: string, patch: UpdateTaskPayload, actor?: ActorLabel): Promise<TaskDetail>;
    bulkAction(organizationId: string, payload: {
        taskIds: string[];
        status?: TaskStatus;
        priority?: TaskPriority;
        assignedAgentName?: string;
        dueDate?: string;
    }, actor?: ActorLabel): Promise<{
        successCount: number;
        failedCount: number;
        message?: string;
    }>;
    todayOpenCount(organizationId: string): Promise<number>;
    private buildWhere;
    private myNameCandidates;
    private isMyTask;
    private toListItem;
    private toDetail;
    private readActivities;
    private parseDateOnly;
    private toDateString;
    private todayDateOnly;
    private sameDay;
}
//# sourceMappingURL=tasks.service.d.ts.map