"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TasksService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
let TasksService = class TasksService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    async list(organizationId, query, actor) {
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, query.pageSize ?? 20));
        const filter = query.filter ?? 'all';
        const search = query.search?.trim();
        const where = this.buildWhere(organizationId, {
            filter,
            status: query.status,
            priority: query.priority,
            taskType: query.taskType,
            search,
            actor,
        });
        const [total, rows, allForSummary] = await Promise.all([
            this.prisma.task.count({ where }),
            this.prisma.task.findMany({
                where,
                orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.task.findMany({
                where: { organizationId },
                select: {
                    status: true,
                    dueDate: true,
                    assignedAgentName: true,
                },
            }),
        ]);
        const today = this.todayDateOnly();
        const summary = {
            count: allForSummary.length,
            todayCount: allForSummary.filter((t) => t.dueDate &&
                this.sameDay(t.dueDate, today) &&
                t.status !== 'done' &&
                t.status !== 'cancelled').length,
            overdueCount: allForSummary.filter((t) => t.dueDate &&
                t.dueDate < today &&
                t.status !== 'done' &&
                t.status !== 'cancelled').length,
            doneCount: allForSummary.filter((t) => t.status === 'done').length,
            myTasksCount: allForSummary.filter((t) => this.isMyTask(t.assignedAgentName, actor) &&
                t.status !== 'done' &&
                t.status !== 'cancelled').length,
        };
        const filters = [
            { id: 'all', label: 'All tasks', count: summary.count },
            { id: 'my_tasks', label: 'My tasks', count: summary.myTasksCount },
            { id: 'today', label: 'Due today', count: summary.todayCount },
            { id: 'overdue', label: 'Overdue', count: summary.overdueCount },
            { id: 'done', label: 'Done', count: summary.doneCount },
        ];
        return {
            items: rows.map((r) => this.toListItem(r)),
            total,
            page,
            pageSize,
            summary,
            filters,
        };
    }
    async getById(organizationId, id) {
        const row = await this.prisma.task.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Task not found');
        return this.toDetail(row);
    }
    async create(organizationId, input, actor) {
        const title = input.title?.trim();
        if (!title)
            throw new common_1.BadRequestException('Title is required');
        const now = new Date();
        const activities = [
            {
                id: (0, crypto_1.randomUUID)(),
                label: 'Task created',
                timestamp: now.toISOString(),
                actorName: actor?.name,
            },
        ];
        const row = await this.prisma.task.create({
            data: {
                organizationId,
                title,
                description: input.description?.trim() || null,
                taskType: input.taskType ?? 'general',
                status: 'pending',
                priority: input.priority ?? 'medium',
                dueDate: this.parseDateOnly(input.dueDate),
                dueTime: input.dueTime?.trim() || null,
                assignedAgentName: input.assignedAgentName?.trim() ||
                    actor?.rawName?.trim() ||
                    actor?.name ||
                    null,
                createdByUserId: actor?.userId || null,
                createdByName: actor?.name || null,
                relatedType: input.relatedType ?? 'none',
                relatedId: input.relatedId?.trim() || null,
                relatedLabel: input.relatedLabel?.trim() || null,
                customerName: input.customerName?.trim() || null,
                customerPhone: input.customerPhone?.trim() || null,
                notes: input.notes?.trim() || null,
                tags: input.tags ?? [],
                activities: activities,
            },
        });
        return this.toDetail(row);
    }
    async update(organizationId, id, patch, actor) {
        const existing = await this.prisma.task.findFirst({
            where: { id, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Task not found');
        const activities = this.readActivities(existing.activities);
        const now = new Date();
        const data = {};
        if (patch.title !== undefined) {
            const title = patch.title.trim();
            if (!title)
                throw new common_1.BadRequestException('Title cannot be empty');
            data.title = title;
        }
        if (patch.description !== undefined) {
            data.description = patch.description.trim() || null;
        }
        if (patch.taskType !== undefined)
            data.taskType = patch.taskType;
        if (patch.priority !== undefined) {
            data.priority = patch.priority;
            activities.push({
                id: (0, crypto_1.randomUUID)(),
                label: `Priority → ${patch.priority}`,
                timestamp: now.toISOString(),
                actorName: actor?.name,
            });
        }
        if (patch.assignedAgentName !== undefined) {
            data.assignedAgentName = patch.assignedAgentName.trim() || null;
            activities.push({
                id: (0, crypto_1.randomUUID)(),
                label: 'Assignee updated',
                description: patch.assignedAgentName.trim() || 'Unassigned',
                timestamp: now.toISOString(),
                actorName: actor?.name,
            });
        }
        if (patch.dueDate !== undefined) {
            data.dueDate = this.parseDateOnly(patch.dueDate);
            activities.push({
                id: (0, crypto_1.randomUUID)(),
                label: 'Due date updated',
                description: patch.dueDate || 'Cleared',
                timestamp: now.toISOString(),
                actorName: actor?.name,
            });
        }
        if (patch.dueTime !== undefined) {
            data.dueTime = patch.dueTime.trim() || null;
        }
        if (patch.notes !== undefined) {
            data.notes = patch.notes.trim() || null;
            activities.push({
                id: (0, crypto_1.randomUUID)(),
                label: 'Notes updated',
                timestamp: now.toISOString(),
                actorName: actor?.name,
            });
        }
        if (patch.tags !== undefined)
            data.tags = patch.tags;
        if (patch.status !== undefined && patch.status !== existing.status) {
            data.status = patch.status;
            if (patch.status === 'done') {
                data.completedAt = now;
            }
            else if (existing.status === 'done') {
                data.completedAt = null;
            }
            activities.push({
                id: (0, crypto_1.randomUUID)(),
                label: `Status → ${patch.status}`,
                timestamp: now.toISOString(),
                actorName: actor?.name,
            });
        }
        data.activities = activities;
        const updated = await this.prisma.task.update({
            where: { id },
            data,
        });
        return this.toDetail(updated);
    }
    async bulkAction(organizationId, payload, actor) {
        const ids = [...new Set(payload.taskIds.filter(Boolean))];
        if (!ids.length) {
            throw new common_1.BadRequestException('taskIds required');
        }
        let successCount = 0;
        let failedCount = 0;
        for (const id of ids) {
            try {
                await this.update(organizationId, id, {
                    status: payload.status,
                    priority: payload.priority,
                    assignedAgentName: payload.assignedAgentName,
                    dueDate: payload.dueDate,
                }, actor);
                successCount += 1;
            }
            catch {
                failedCount += 1;
            }
        }
        return {
            successCount,
            failedCount,
            message: `Updated ${successCount} task(s)`,
        };
    }
    async todayOpenCount(organizationId) {
        const today = this.todayDateOnly();
        return this.prisma.task.count({
            where: {
                organizationId,
                dueDate: today,
                status: { notIn: ['done', 'cancelled'] },
            },
        });
    }
    // ─── helpers ───────────────────────────────────────────────────────────────
    buildWhere(organizationId, opts) {
        const today = this.todayDateOnly();
        const where = { organizationId };
        if (opts.status)
            where.status = opts.status;
        if (opts.priority)
            where.priority = opts.priority;
        if (opts.taskType)
            where.taskType = opts.taskType;
        if (opts.search) {
            where.OR = [
                { title: { contains: opts.search, mode: 'insensitive' } },
                { description: { contains: opts.search, mode: 'insensitive' } },
                { customerName: { contains: opts.search, mode: 'insensitive' } },
                { customerPhone: { contains: opts.search, mode: 'insensitive' } },
                { assignedAgentName: { contains: opts.search, mode: 'insensitive' } },
                { relatedLabel: { contains: opts.search, mode: 'insensitive' } },
            ];
        }
        switch (opts.filter) {
            case 'my_tasks': {
                const names = this.myNameCandidates(opts.actor);
                if (names.length) {
                    where.AND = [
                        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
                        {
                            OR: names.map((n) => ({
                                assignedAgentName: { equals: n, mode: 'insensitive' },
                            })),
                        },
                        { status: { notIn: ['done', 'cancelled'] } },
                    ];
                }
                else {
                    where.id = '__none__';
                }
                break;
            }
            case 'today':
                where.dueDate = today;
                where.status = { notIn: ['done', 'cancelled'] };
                break;
            case 'overdue':
                where.dueDate = { lt: today };
                where.status = { notIn: ['done', 'cancelled'] };
                break;
            case 'done':
                where.status = 'done';
                break;
            default:
                break;
        }
        return where;
    }
    myNameCandidates(actor) {
        if (!actor)
            return [];
        const set = new Set();
        if (actor.name)
            set.add(actor.name);
        if (actor.rawName)
            set.add(actor.rawName);
        if (actor.email)
            set.add(actor.email);
        // Also plain name without email suffix: "Name (email)" → "Name"
        if (actor.name?.includes(' (')) {
            set.add(actor.name.split(' (')[0].trim());
        }
        return [...set].filter(Boolean);
    }
    isMyTask(assigned, actor) {
        if (!assigned)
            return false;
        const candidates = this.myNameCandidates(actor).map((c) => c.toLowerCase());
        const a = assigned.toLowerCase();
        return candidates.some((c) => a === c || a.includes(c) || c.includes(a));
    }
    toListItem(row) {
        return {
            id: row.id,
            title: row.title,
            description: row.description ?? undefined,
            taskType: row.taskType,
            status: row.status,
            priority: row.priority,
            dueDate: row.dueDate ? this.toDateString(row.dueDate) : undefined,
            dueTime: row.dueTime ?? undefined,
            assignedAgentName: row.assignedAgentName ?? undefined,
            createdByName: row.createdByName ?? undefined,
            createdAt: row.createdAt.toISOString(),
            completedAt: row.completedAt?.toISOString(),
            relatedType: row.relatedType || 'none',
            relatedId: row.relatedId ?? undefined,
            relatedLabel: row.relatedLabel ?? undefined,
            customerName: row.customerName ?? undefined,
            customerPhone: row.customerPhone ?? undefined,
            tags: row.tags ?? [],
            hasNotes: Boolean(row.notes?.trim()),
        };
    }
    toDetail(row) {
        return {
            ...this.toListItem(row),
            notes: row.notes ?? undefined,
            activities: this.readActivities(row.activities),
        };
    }
    readActivities(raw) {
        if (!Array.isArray(raw))
            return [];
        const out = [];
        for (const a of raw) {
            if (!a || typeof a !== 'object')
                continue;
            const o = a;
            if (typeof o['id'] !== 'string' || typeof o['label'] !== 'string')
                continue;
            out.push({
                id: o['id'],
                label: o['label'],
                description: typeof o['description'] === 'string' ? o['description'] : undefined,
                timestamp: typeof o['timestamp'] === 'string'
                    ? o['timestamp']
                    : new Date().toISOString(),
                actorName: typeof o['actorName'] === 'string' ? o['actorName'] : undefined,
            });
        }
        return out;
    }
    parseDateOnly(value) {
        if (!value?.trim())
            return null;
        const d = new Date(`${value.trim().slice(0, 10)}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) {
            throw new common_1.BadRequestException('Invalid dueDate');
        }
        return d;
    }
    toDateString(d) {
        return d.toISOString().slice(0, 10);
    }
    todayDateOnly() {
        const n = new Date();
        return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
    }
    sameDay(a, b) {
        return this.toDateString(a) === this.toDateString(b);
    }
};
exports.TasksService = TasksService;
exports.TasksService = TasksService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TasksService);
