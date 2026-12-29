"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IncentiveService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const incentive_calc_1 = require("./incentive-calc");
const incentive_seed_1 = require("./incentive-seed");
const PLAN_INCLUDE = {
    slabs: { orderBy: { sortOrder: 'asc' } },
    team: true,
    orgTeam: { select: { id: true, name: true } },
    _count: { select: { assignments: true } },
};
const PLAN_TEAM_INCLUDE = {
    team: true,
    orgTeam: { select: { id: true, name: true } },
};
let IncentiveService = class IncentiveService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    requireOrg(organizationId) {
        if (!organizationId) {
            throw new common_1.BadRequestException('Organization context required');
        }
    }
    async overview(organizationId, viewer) {
        await this.backfillOrgTeamLinks(organizationId);
        await this.syncOrgTeamAssignments(organizationId);
        const [teams, plans, assignments, settings] = await Promise.all([
            this.loadHubTeams(organizationId),
            this.prisma.incentivePlan.findMany({
                where: { organizationId },
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                include: PLAN_INCLUDE,
            }),
            this.prisma.incentiveAssignment.findMany({
                where: { organizationId },
                orderBy: [{ agentName: 'asc' }],
                include: { plan: { include: PLAN_TEAM_INCLUDE } },
            }),
            this.prisma.incentiveOrgSettings.findUnique({
                where: { organizationId },
            }),
        ]);
        const mapped = assignments.map((a) => this.toAssignment(a, a.plan.name, a.plan.orgTeam?.name ?? a.plan.team?.name));
        const scope = await this.resolveViewerScope(organizationId, viewer);
        const visibleAssignments = mapped.filter((row) => this.inAssignmentScope(row, scope));
        const planIds = new Set(visibleAssignments.map((row) => row.planId));
        const visiblePlans = scope.full
            ? plans.map((p) => this.toPlan(p))
            : plans.filter((p) => planIds.has(p.id)).map((p) => this.toPlan(p));
        const orgTeamIds = new Set(visiblePlans.map((p) => p.teamId).filter((id) => !!id));
        const visibleTeams = scope.full
            ? teams
            : teams.filter((t) => orgTeamIds.has(t.id));
        return {
            teams: visibleTeams,
            plans: visiblePlans,
            assignments: visibleAssignments,
            salaryTemplate: scope.full ? this.parseSalary(settings?.salaryTemplate) : null,
            shiftTemplates: this.parseShifts(settings?.shiftTemplates),
            teamCount: visibleTeams.length,
            planCount: visiblePlans.length,
            assignmentCount: visibleAssignments.length,
        };
    }
    async listTeams(organizationId) {
        await this.backfillOrgTeamLinks(organizationId);
        return this.loadHubTeams(organizationId);
    }
    async createTeam(_organizationId, _payload) {
        throw new common_1.BadRequestException('Create teams on the Users page. Incentive only stores KPI structure for those teams.');
    }
    async updateTeam(_organizationId, _id, _payload) {
        throw new common_1.BadRequestException('Rename or deactivate teams on the Users page.');
    }
    async deleteTeam(_organizationId, _id) {
        throw new common_1.BadRequestException('Remove teams on the Users page. KPI structure stays until you delete the plan.');
    }
    async listPlans(organizationId) {
        const rows = await this.prisma.incentivePlan.findMany({
            where: { organizationId, isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            include: PLAN_INCLUDE,
        });
        return rows.map((p) => this.toPlan(p));
    }
    async createPlan(organizationId, payload) {
        const name = payload.name.trim();
        const orgTeam = payload.teamId
            ? await this.requireOrgTeam(organizationId, payload.teamId)
            : null;
        if (orgTeam) {
            await this.assertTeamMetricFree(organizationId, orgTeam.id, payload.metricType);
        }
        const slug = await this.allocatePlanSlug(organizationId, payload.slug?.trim() || `${name}-${payload.metricType}-${orgTeam?.id ?? 'org'}`);
        let row;
        try {
            row = await this.prisma.incentivePlan.create({
                data: {
                    organizationId,
                    teamId: null,
                    orgTeamId: orgTeam?.id ?? null,
                    name,
                    slug,
                    description: payload.description?.trim() || null,
                    metricType: payload.metricType,
                    metricConfig: (payload.metricConfig ?? undefined),
                    teamMonthlyTarget: payload.teamMonthlyTarget ?? null,
                    isActive: payload.isActive ?? true,
                    prorataAboveTop: payload.prorataAboveTop ?? false,
                    sortOrder: payload.sortOrder ?? 0,
                    slabs: payload.slabs?.length
                        ? { create: this.slabCreates(payload.slabs) }
                        : undefined,
                },
                include: PLAN_INCLUDE,
            });
        }
        catch (e) {
            this.rethrowUnique(e, 'Plan slug already exists');
        }
        await this.syncOrgTeamAssignments(organizationId);
        return this.toPlan(row);
    }
    async updatePlan(organizationId, id, payload) {
        const existing = await this.requirePlan(organizationId, id);
        const orgTeam = payload.teamId !== undefined && payload.teamId
            ? await this.requireOrgTeam(organizationId, payload.teamId)
            : payload.teamId === undefined
                ? existing.orgTeamId
                    ? await this.requireOrgTeam(organizationId, existing.orgTeamId)
                    : null
                : null;
        const nextMetric = payload.metricType ?? existing.metricType;
        if (orgTeam) {
            await this.assertTeamMetricFree(organizationId, orgTeam.id, nextMetric, id);
        }
        try {
            await this.prisma.$transaction(async (tx) => {
                if (payload.slabs !== undefined) {
                    await tx.incentiveSlab.deleteMany({ where: { planId: id } });
                    if (payload.slabs.length) {
                        await tx.incentiveSlab.createMany({
                            data: this.slabCreates(payload.slabs).map((s) => ({
                                ...s,
                                planId: id,
                            })),
                        });
                    }
                }
                await tx.incentivePlan.update({
                    where: { id },
                    data: {
                        ...(payload.name !== undefined
                            ? { name: payload.name.trim() }
                            : {}),
                        ...(payload.slug !== undefined
                            ? { slug: this.slugify(payload.slug.trim()) }
                            : {}),
                        ...(payload.teamId !== undefined
                            ? { orgTeamId: orgTeam?.id ?? null }
                            : {}),
                        ...(payload.description !== undefined
                            ? { description: payload.description?.trim() || null }
                            : {}),
                        ...(payload.metricType !== undefined
                            ? { metricType: payload.metricType }
                            : {}),
                        ...(payload.metricConfig !== undefined
                            ? {
                                metricConfig: payload.metricConfig === null
                                    ? client_1.Prisma.JsonNull
                                    : payload.metricConfig,
                            }
                            : {}),
                        ...(payload.teamMonthlyTarget !== undefined
                            ? { teamMonthlyTarget: payload.teamMonthlyTarget }
                            : {}),
                        ...(payload.isActive !== undefined
                            ? { isActive: payload.isActive }
                            : {}),
                        ...(payload.prorataAboveTop !== undefined
                            ? { prorataAboveTop: payload.prorataAboveTop }
                            : {}),
                        ...(payload.sortOrder !== undefined
                            ? { sortOrder: payload.sortOrder }
                            : {}),
                    },
                });
            });
            const row = await this.prisma.incentivePlan.findUniqueOrThrow({
                where: { id },
                include: PLAN_INCLUDE,
            });
            await this.syncOrgTeamAssignments(organizationId);
            return this.toPlan(row);
        }
        catch (e) {
            this.rethrowUnique(e, 'Plan slug already exists');
        }
    }
    async deletePlan(organizationId, id) {
        await this.requirePlan(organizationId, id);
        await this.prisma.incentivePlan.update({
            where: { id },
            data: { isActive: false },
        });
    }
    async listAssignments(organizationId, viewer) {
        const rows = await this.prisma.incentiveAssignment.findMany({
            where: { organizationId },
            orderBy: [{ agentName: 'asc' }],
            include: { plan: { include: PLAN_TEAM_INCLUDE } },
        });
        const mapped = rows.map((a) => this.toAssignment(a, a.plan.name, a.plan.orgTeam?.name ?? a.plan.team?.name));
        const scope = await this.resolveViewerScope(organizationId, viewer);
        return mapped.filter((row) => this.inAssignmentScope(row, scope));
    }
    async createAssignment(organizationId, payload) {
        const plan = await this.requirePlan(organizationId, payload.planId);
        const agentName = payload.agentName.trim();
        if (!agentName)
            throw new common_1.BadRequestException('Agent name is required');
        const startsOn = this.parseDate(payload.startsOn) ?? this.startOfMonth(new Date());
        const endsOn = payload.endsOn ? this.parseDate(payload.endsOn) : null;
        await this.assertNoOverlappingAssignment(organizationId, {
            planId: payload.planId,
            agentName,
            startsOn,
            endsOn,
            isActive: payload.isActive ?? true,
        });
        const row = await this.prisma.incentiveAssignment.create({
            data: {
                organizationId,
                planId: payload.planId,
                agentName,
                userId: payload.userId || null,
                shift: payload.shift?.trim() || null,
                startsOn,
                endsOn,
                isActive: payload.isActive ?? true,
                hrStatus: payload.hrStatus ?? 'active',
            },
            include: { plan: { include: PLAN_TEAM_INCLUDE } },
        });
        return this.toAssignment(row, plan.name, row.plan.orgTeam?.name ?? row.plan.team?.name);
    }
    async updateAssignment(organizationId, id, payload) {
        const existing = await this.requireAssignment(organizationId, id);
        if (payload.planId)
            await this.requirePlan(organizationId, payload.planId);
        const agentName = payload.agentName?.trim() ?? existing.agentName;
        const startsOn = payload.startsOn !== undefined
            ? (this.parseDate(payload.startsOn) ?? existing.startsOn)
            : existing.startsOn;
        const endsOn = payload.endsOn !== undefined
            ? payload.endsOn
                ? this.parseDate(payload.endsOn)
                : null
            : existing.endsOn;
        await this.assertNoOverlappingAssignment(organizationId, {
            planId: payload.planId ?? existing.planId,
            agentName,
            startsOn,
            endsOn,
            isActive: payload.isActive ?? existing.isActive,
        }, existing.id);
        const row = await this.prisma.incentiveAssignment.update({
            where: { id: existing.id },
            data: {
                ...(payload.planId !== undefined ? { planId: payload.planId } : {}),
                ...(payload.agentName !== undefined ? { agentName } : {}),
                ...(payload.userId !== undefined
                    ? { userId: payload.userId || null }
                    : {}),
                ...(payload.shift !== undefined
                    ? { shift: payload.shift?.trim() || null }
                    : {}),
                ...(payload.startsOn !== undefined ? { startsOn } : {}),
                ...(payload.endsOn !== undefined ? { endsOn } : {}),
                ...(payload.isActive !== undefined
                    ? { isActive: payload.isActive }
                    : {}),
                ...(payload.hrStatus !== undefined
                    ? { hrStatus: payload.hrStatus }
                    : {}),
                ...(payload.consecutiveMissMonths !== undefined
                    ? { consecutiveMissMonths: payload.consecutiveMissMonths }
                    : {}),
            },
            include: { plan: { include: PLAN_TEAM_INCLUDE } },
        });
        return this.toAssignment(row, row.plan.name, row.plan.orgTeam?.name ?? row.plan.team?.name);
    }
    async deleteAssignment(organizationId, id) {
        await this.requireAssignment(organizationId, id);
        await this.prisma.incentiveAssignment.delete({ where: { id } });
    }
    async upsertSalary(organizationId, payload) {
        const salaryTemplate = payload;
        await this.prisma.incentiveOrgSettings.upsert({
            where: { organizationId },
            create: { organizationId, salaryTemplate },
            update: { salaryTemplate },
        });
        return payload;
    }
    async upsertShifts(organizationId, shifts) {
        const shiftTemplates = shifts;
        await this.prisma.incentiveOrgSettings.upsert({
            where: { organizationId },
            create: { organizationId, shiftTemplates },
            update: { shiftTemplates },
        });
        return shifts;
    }
    async upsertManualActual(organizationId, payload, user) {
        const assignment = await this.requireAssignment(organizationId, payload.assignmentId);
        const updatedByName = user.name?.trim() || user.email;
        return this.prisma.incentiveManualActual.upsert({
            where: {
                assignmentId_yearMonth: {
                    assignmentId: assignment.id,
                    yearMonth: this.validateYearMonth(payload.yearMonth),
                },
            },
            create: {
                organizationId,
                assignmentId: assignment.id,
                yearMonth: payload.yearMonth,
                actualValue: payload.actualValue,
                note: payload.note?.trim() || null,
                updatedByUserId: user.userId,
                updatedByName,
            },
            update: {
                actualValue: payload.actualValue,
                note: payload.note?.trim() || null,
                updatedByUserId: user.userId,
                updatedByName,
            },
        });
    }
    async getOps(organizationId, yearMonth, viewer) {
        const ym = this.validateYearMonth(yearMonth);
        const [attendance, surveys, channels, specialBonuses] = await Promise.all([
            this.prisma.incentiveAttendance.findMany({
                where: { organizationId, yearMonth: ym },
                orderBy: { agentName: 'asc' },
            }),
            this.prisma.incentiveSurveyLog.findMany({
                where: { organizationId, yearMonth: ym },
                orderBy: { agentName: 'asc' },
            }),
            this.prisma.incentiveChannelLog.findMany({
                where: { organizationId, yearMonth: ym },
                orderBy: [{ agentName: 'asc' }, { channel: 'asc' }],
            }),
            this.prisma.incentiveSpecialBonus.findMany({
                where: { organizationId, yearMonth: ym },
                orderBy: [{ agentName: 'asc' }, { createdAt: 'asc' }],
            }),
        ]);
        return this.scopeOps({
            yearMonth: ym,
            attendance: attendance.map((row) => {
                const eligible = this.attendanceEligible(row);
                return {
                    ...row,
                    fullAttendance: eligible,
                    attendanceBonusEligible: eligible,
                };
            }),
            surveys: surveys.map((row) => ({
                ...row,
                recordedAt: row.recordedAt.toISOString(),
            })),
            channels: channels.map((row) => ({
                ...row,
                channel: row.channel,
            })),
            specialBonuses: specialBonuses.map((row) => ({
                ...row,
                createdByName: row.createdByName ?? undefined,
                createdAt: row.createdAt.toISOString(),
            })),
        }, await this.resolveViewerScope(organizationId, viewer));
    }
    async upsertAttendance(organizationId, payload) {
        const yearMonth = this.validateYearMonth(payload.yearMonth);
        const userId = payload.userId?.trim() || null;
        const agentName = payload.agentName.trim();
        if (!agentName)
            throw new common_1.BadRequestException('Agent name is required');
        const existing = userId
            ? await this.prisma.incentiveAttendance.findFirst({
                where: { organizationId, yearMonth, userId },
            })
            : await this.prisma.incentiveAttendance.findFirst({
                where: { organizationId, yearMonth, agentName, userId: null },
            });
        const data = {
            agentName,
            userId,
            presentDays: payload.presentDays,
            workingDays: payload.workingDays,
            lateCount: payload.lateCount ?? 0,
            earlyLeaveCount: payload.earlyLeaveCount ?? 0,
            unapprovedAbsence: payload.unapprovedAbsence ?? 0,
            note: payload.note?.trim() || null,
        };
        const row = existing
            ? await this.prisma.incentiveAttendance.update({
                where: { id: existing.id },
                data,
            })
            : await this.prisma.incentiveAttendance.create({
                data: { organizationId, yearMonth, ...data },
            });
        const eligible = this.attendanceEligible(row);
        return {
            ...row,
            fullAttendance: eligible,
            attendanceBonusEligible: eligible,
        };
    }
    async upsertSurvey(organizationId, payload) {
        const yearMonth = this.validateYearMonth(payload.yearMonth);
        let agentName = payload.agentName.trim();
        let assignmentId = payload.assignmentId || null;
        if (assignmentId) {
            const assignment = await this.requireAssignment(organizationId, assignmentId);
            agentName = assignment.agentName;
            assignmentId = assignment.id;
        }
        if (!agentName)
            throw new common_1.BadRequestException('Agent name is required');
        const existing = assignmentId
            ? await this.prisma.incentiveSurveyLog.findFirst({
                where: { organizationId, yearMonth, assignmentId },
            })
            : await this.prisma.incentiveSurveyLog.findFirst({
                where: { organizationId, yearMonth, agentName, assignmentId: null },
            });
        const data = {
            agentName,
            assignmentId,
            surveyCount: payload.surveyCount,
            note: payload.note?.trim() || null,
        };
        return existing
            ? this.prisma.incentiveSurveyLog.update({
                where: { id: existing.id },
                data,
            })
            : this.prisma.incentiveSurveyLog.create({
                data: { organizationId, yearMonth, ...data },
            });
    }
    async upsertChannel(organizationId, payload) {
        const yearMonth = this.validateYearMonth(payload.yearMonth);
        let agentName = payload.agentName.trim();
        let assignmentId = payload.assignmentId || null;
        if (assignmentId) {
            const assignment = await this.requireAssignment(organizationId, assignmentId);
            agentName = assignment.agentName;
            assignmentId = assignment.id;
        }
        if (!agentName)
            throw new common_1.BadRequestException('Agent name is required');
        const existing = assignmentId
            ? await this.prisma.incentiveChannelLog.findFirst({
                where: {
                    organizationId,
                    yearMonth,
                    assignmentId,
                    channel: payload.channel,
                },
            })
            : await this.prisma.incentiveChannelLog.findFirst({
                where: {
                    organizationId,
                    yearMonth,
                    agentName,
                    channel: payload.channel,
                    assignmentId: null,
                },
            });
        const data = {
            agentName,
            assignmentId,
            channel: payload.channel,
            activityCount: payload.activityCount,
            note: payload.note?.trim() || null,
        };
        return existing
            ? this.prisma.incentiveChannelLog.update({
                where: { id: existing.id },
                data,
            })
            : this.prisma.incentiveChannelLog.create({
                data: { organizationId, yearMonth, ...data },
            });
    }
    async createSpecialBonus(organizationId, payload, user) {
        let agentName = payload.agentName.trim();
        let assignmentId = payload.assignmentId || null;
        if (assignmentId) {
            const assignment = await this.requireAssignment(organizationId, assignmentId);
            agentName = assignment.agentName;
            assignmentId = assignment.id;
        }
        if (!agentName)
            throw new common_1.BadRequestException('Agent name is required');
        return this.prisma.incentiveSpecialBonus.create({
            data: {
                organizationId,
                yearMonth: this.validateYearMonth(payload.yearMonth),
                agentName,
                assignmentId,
                amountBdt: payload.amountBdt,
                reason: payload.reason.trim(),
                createdByUserId: user.userId,
                createdByName: user.name?.trim() || user.email,
            },
        });
    }
    async deleteSpecialBonus(organizationId, id) {
        const row = await this.prisma.incentiveSpecialBonus.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Special bonus not found');
        await this.prisma.incentiveSpecialBonus.delete({ where: { id: row.id } });
    }
    async updateSpecialBonus(organizationId, id, payload) {
        const row = await this.prisma.incentiveSpecialBonus.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Special bonus not found');
        return this.prisma.incentiveSpecialBonus.update({
            where: { id: row.id },
            data: {
                amountBdt: payload.amountBdt,
                reason: payload.reason.trim(),
            },
        });
    }
    /** Attach PDF KPI structure to matching Users-page teams. Does not create teams. */
    async seedDefaults(organizationId) {
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
        });
        if (!orgTeams.length) {
            throw new common_1.BadRequestException('Create teams on the Users page first, then apply the PDF KPI structure here.');
        }
        await this.upsertSeedSettings(organizationId);
        await this.attachSeedPlansToOrgTeams(organizationId, orgTeams);
        await this.syncOrgTeamAssignments(organizationId);
        return this.overview(organizationId);
    }
    /** Add missing PDF structures for Users teams that still have none. */
    async syncMissingSeed(organizationId) {
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
        });
        await this.upsertSeedSettings(organizationId);
        if (orgTeams.length) {
            await this.attachSeedPlansToOrgTeams(organizationId, orgTeams);
        }
        await this.syncOrgTeamAssignments(organizationId);
        return this.overview(organizationId);
    }
    async performance(organizationId, yearMonth, viewer, range) {
        const ym = this.validateYearMonth(yearMonth);
        await this.backfillOrgTeamLinks(organizationId);
        await this.syncOrgTeamAssignments(organizationId);
        const months = [
            ym,
            this.offsetYearMonth(ym, -1),
            this.offsetYearMonth(ym, -2),
        ];
        const { start: monthStart, end: monthEnd } = this.periodBounds(ym);
        const window = this.resolvePerformanceWindow(ym, range);
        const historyStart = this.periodBounds(months[2]).start.getTime() < window.start.getTime()
            ? this.periodBounds(months[2]).start
            : window.start;
        const periodStart = monthStart;
        const periodEnd = monthEnd;
        // Include ended stints that overlap the month (multi-team month-end payout).
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: {
                organizationId,
                startsOn: { lte: periodEnd },
                OR: [{ endsOn: null }, { endsOn: { gte: periodStart } }],
            },
            include: {
                plan: {
                    include: {
                        slabs: { orderBy: { sortOrder: 'asc' } },
                        ...PLAN_TEAM_INCLUDE,
                    },
                },
            },
        });
        const agentNames = [...new Set(assignments.map((a) => a.agentName))];
        const userIds = [
            ...new Set(assignments
                .map((a) => a.userId?.trim())
                .filter((id) => Boolean(id))),
        ];
        const assignmentIds = assignments.map((a) => a.id);
        const orderOr = [];
        if (agentNames.length) {
            orderOr.push({ assignedAgentName: { in: agentNames } });
            orderOr.push({ logisticAssignedAgentName: { in: agentNames } });
            orderOr.push({ orderCreditAgentName: { in: agentNames } });
        }
        if (userIds.length) {
            orderOr.push({ assignedUserId: { in: userIds } });
            orderOr.push({ logisticAssignedUserId: { in: userIds } });
            orderOr.push({ orderCreditUserId: { in: userIds } });
        }
        const [orders, manualActuals, attendanceRows, surveyRows, channelRows, specialBonuses, settings, periodRun,] = await Promise.all([
            orderOr.length === 0
                ? Promise.resolve([])
                : this.prisma.order.findMany({
                    where: {
                        organizationId,
                        deletedAt: null,
                        status: { not: 'incomplete' },
                        AND: [
                            { OR: orderOr },
                            {
                                OR: [
                                    { orderDate: { gte: historyStart, lte: window.end } },
                                    { orderCreditedAt: { gte: historyStart, lte: window.end } },
                                ],
                            },
                        ],
                    },
                    select: {
                        id: true,
                        assignedAgentName: true,
                        assignedUserId: true,
                        logisticAssignedAgentName: true,
                        logisticAssignedUserId: true,
                        orderCreditAgentName: true,
                        orderCreditUserId: true,
                        orderCreditedAt: true,
                        status: true,
                        itemsCount: true,
                        orderTag: true,
                        source: true,
                        incentiveFlags: true,
                        incentiveEventCredits: true,
                        orderDate: true,
                    },
                }),
            assignmentIds.length === 0
                ? Promise.resolve([])
                : this.prisma.incentiveManualActual.findMany({
                    where: {
                        organizationId,
                        assignmentId: { in: assignmentIds },
                        yearMonth: { in: months },
                    },
                }),
            assignmentIds.length || agentNames.length || userIds.length
                ? this.prisma.incentiveAttendance.findMany({
                    where: {
                        organizationId,
                        yearMonth: ym,
                        OR: [
                            ...(userIds.length ? [{ userId: { in: userIds } }] : []),
                            ...(agentNames.length ? [{ agentName: { in: agentNames } }] : []),
                        ],
                    },
                })
                : Promise.resolve([]),
            assignmentIds.length || agentNames.length
                ? this.prisma.incentiveSurveyLog.findMany({
                    where: {
                        organizationId,
                        yearMonth: { in: months },
                        OR: [
                            ...(assignmentIds.length
                                ? [{ assignmentId: { in: assignmentIds } }]
                                : []),
                            ...(agentNames.length ? [{ agentName: { in: agentNames } }] : []),
                        ],
                    },
                })
                : Promise.resolve([]),
            assignmentIds.length || agentNames.length
                ? this.prisma.incentiveChannelLog.findMany({
                    where: {
                        organizationId,
                        yearMonth: { in: months },
                        OR: [
                            ...(assignmentIds.length
                                ? [{ assignmentId: { in: assignmentIds } }]
                                : []),
                            ...(agentNames.length ? [{ agentName: { in: agentNames } }] : []),
                        ],
                    },
                })
                : Promise.resolve([]),
            assignmentIds.length || agentNames.length
                ? this.prisma.incentiveSpecialBonus.findMany({
                    where: {
                        organizationId,
                        yearMonth: ym,
                        OR: [
                            ...(assignmentIds.length
                                ? [{ assignmentId: { in: assignmentIds } }]
                                : []),
                            ...(agentNames.length ? [{ agentName: { in: agentNames } }] : []),
                        ],
                    },
                })
                : Promise.resolve([]),
            this.prisma.incentiveOrgSettings.findUnique({
                where: { organizationId },
            }),
            this.prisma.incentivePeriodRun.findUnique({
                where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
                include: { lines: true },
            }),
        ]);
        // Actor attribution: pull orders with event credits even when assignee/credit differs.
        let mergedOrders = orders;
        if (userIds.length || agentNames.length) {
            const actorCandidates = await this.prisma.order.findMany({
                where: {
                    organizationId,
                    deletedAt: null,
                    status: { not: 'incomplete' },
                    incentiveEventCredits: { not: client_1.Prisma.DbNull },
                    OR: [
                        { orderDate: { gte: historyStart, lte: window.end } },
                        { orderCreditedAt: { gte: historyStart, lte: window.end } },
                    ],
                },
                select: {
                    id: true,
                    assignedAgentName: true,
                    assignedUserId: true,
                    logisticAssignedAgentName: true,
                    logisticAssignedUserId: true,
                    orderCreditAgentName: true,
                    orderCreditUserId: true,
                    orderCreditedAt: true,
                    status: true,
                    itemsCount: true,
                    orderTag: true,
                    source: true,
                    incentiveFlags: true,
                    incentiveEventCredits: true,
                    orderDate: true,
                },
            });
            const userIdSet = new Set(userIds);
            const nameKeySet = new Set(agentNames.map((name) => (0, incentive_calc_1.normalizeAgentKey)(name)).filter(Boolean));
            const seen = new Set(mergedOrders.map((o) => o.id));
            for (const row of actorCandidates) {
                if (seen.has(row.id))
                    continue;
                const credits = this.parseEventCredits(row.incentiveEventCredits);
                const matches = credits.some((credit) => {
                    if (credit.userId && userIdSet.has(credit.userId))
                        return true;
                    const nameKey = (0, incentive_calc_1.normalizeAgentKey)(credit.agentName);
                    return Boolean(nameKey && nameKeySet.has(nameKey));
                });
                if (!matches)
                    continue;
                seen.add(row.id);
                mergedOrders.push(row);
            }
        }
        const ordersForCalc = mergedOrders;
        const orderIds = ordersForCalc.map((o) => o.id);
        const statusActivities = orderIds.length === 0
            ? []
            : await this.prisma.orderActivity.findMany({
                where: {
                    organizationId,
                    orderId: { in: orderIds },
                    createdAt: { gte: historyStart, lte: window.end },
                    OR: [
                        { type: { in: ['status', 'confirmed', 'cancelled'] } },
                        { description: { contains: '→' } },
                    ],
                },
                select: {
                    orderId: true,
                    description: true,
                    createdAt: true,
                    type: true,
                },
                orderBy: { createdAt: 'asc' },
            });
        const ordersByKey = new Map();
        for (const o of ordersForCalc) {
            const keySet = new Set([
                ...(0, incentive_calc_1.orderMatchKeys)(o),
                ...(0, incentive_calc_1.assignmentMatchKeys)({
                    userId: o.logisticAssignedUserId,
                    agentName: o.logisticAssignedAgentName ?? '',
                }),
                ...(0, incentive_calc_1.assignmentMatchKeys)({
                    userId: o.orderCreditUserId,
                    agentName: o.orderCreditAgentName ?? '',
                }),
                ...this.parseEventCredits(o.incentiveEventCredits).flatMap((credit) => (0, incentive_calc_1.assignmentMatchKeys)({
                    userId: credit.userId,
                    agentName: credit.agentName,
                })),
            ]);
            for (const key of keySet) {
                const list = ordersByKey.get(key) ?? [];
                list.push(o);
                ordersByKey.set(key, list);
            }
        }
        const activitiesByOrderMonth = new Map();
        for (const act of statusActivities) {
            const month = this.toYearMonth(act.createdAt);
            const mapKey = `${act.orderId}\u0000${month}`;
            const list = activitiesByOrderMonth.get(mapKey) ?? [];
            list.push(act);
            activitiesByOrderMonth.set(mapKey, list);
        }
        const manualByAssignmentMonth = new Map(manualActuals.map((a) => [`${a.assignmentId}\u0000${a.yearMonth}`, a]));
        const salary = this.parseSalary(settings?.salaryTemplate);
        const defaultWorkingDays = salary?.expectedWorkingDays ?? this.weekdaysInMonth(periodStart);
        const lines = [];
        for (const a of assignments) {
            if (!a.plan.isActive)
                continue;
            const monthLines = months.map((month) => {
                const monthAttendanceRows = month === ym
                    ? attendanceRows.filter((row) => row.yearMonth === month)
                    : [];
                const monthAttendance = month === ym
                    ? (0, incentive_calc_1.pickOpsRowForAssignment)(monthAttendanceRows, a)
                    : undefined;
                const workingDays = monthAttendance?.workingDays ??
                    salary?.expectedWorkingDays ??
                    this.weekdaysInMonth(this.periodBounds(month).start);
                const agentOrders = this.ordersForAssignment(a, month, ordersByKey, a.plan.metricType);
                const monthBounds = this.periodBounds(month);
                const recoveryActivities = agentOrders.flatMap((o) => activitiesByOrderMonth.get(`${o.id}\u0000${month}`) ?? []);
                // Include earlier history activities for same orders (sawIncomplete before period)
                const priorActivities = month === ym
                    ? statusActivities.filter((act) => agentOrders.some((o) => o.id === act.orderId))
                    : recoveryActivities;
                const monthSurveys = surveyRows.filter((row) => row.yearMonth === month);
                const surveyRow = (0, incentive_calc_1.pickOpsRowForAssignment)(monthSurveys, a);
                const monthChannels = channelRows.filter((row) => row.yearMonth === month);
                const channels = this.channelsForAssignment(monthChannels, a);
                return this.calcLine(a, agentOrders, manualByAssignmentMonth.get(`${a.id}\u0000${month}`)?.actualValue, surveyRow?.surveyCount ?? 0, channels, workingDays, priorActivities, monthBounds.start, monthBounds.end);
            });
            const line = monthLines[0];
            let consecutiveMissMonths = 0;
            for (let i = 0; i < months.length; i += 1) {
                if (!this.assignmentActiveInMonth(a, months[i]))
                    break;
                const candidate = monthLines[i];
                const direction = this.directionFor(a.plan.metricType, this.parseConfig(a.plan.metricConfig));
                const manualMissing = a.plan.metricType === 'manual' &&
                    !manualByAssignmentMonth.has(`${a.id}\u0000${months[i]}`);
                if (manualMissing ||
                    (0, incentive_calc_1.evaluateMiss)(direction, candidate.actualValue, a.plan.slabs)) {
                    consecutiveMissMonths += 1;
                }
                else {
                    break;
                }
            }
            line.consecutiveMissMonths = consecutiveMissMonths;
            line.hrStatus = this.hrStatusForMisses(consecutiveMissMonths);
            if (consecutiveMissMonths >= 3)
                line.warning = 'terminated';
            else if (consecutiveMissMonths >= 2)
                line.warning = 'final_warning';
            const windowIsFullMonth = window.start.getTime() === periodStart.getTime() &&
                window.end.getTime() === periodEnd.getTime();
            if (windowIsFullMonth) {
                line.rangeActualValue = line.actualValue;
            }
            else {
                const rangeOrders = this.ordersForAssignmentRange(a, window.start, window.end, ordersByKey, a.plan.metricType);
                const rangeActivities = statusActivities.filter((act) => act.createdAt >= window.start &&
                    act.createdAt <= window.end &&
                    rangeOrders.some((order) => order.id === act.orderId));
                const rangeSurvey = (0, incentive_calc_1.pickOpsRowForAssignment)(surveyRows.filter((row) => row.yearMonth === ym), a);
                const rangeChannels = this.channelsForAssignment(channelRows.filter((row) => row.yearMonth === ym), a);
                const rangeLine = this.calcLine(a, rangeOrders, manualByAssignmentMonth.get(`${a.id}\u0000${ym}`)?.actualValue, rangeSurvey?.surveyCount ?? 0, rangeChannels, this.weekdaysBetween(window.start, window.end), rangeActivities, window.start, window.end);
                line.rangeActualValue = rangeLine.actualValue;
            }
            lines.push(line);
        }
        const daily = this.buildDailyPoints(assignments, ordersByKey, statusActivities, window.start, window.end);
        const paidBonusKeys = new Set();
        for (const line of lines) {
            const assignment = assignments.find((row) => row.id === line.assignmentId);
            if (!assignment)
                continue;
            const bonusKey = assignment.userId?.trim() || (0, incentive_calc_1.normalizeAgentKey)(assignment.agentName) || assignment.id;
            const attendance = (0, incentive_calc_1.pickOpsRowForAssignment)(attendanceRows, assignment);
            const attendanceEligible = !!attendance && this.attendanceEligible(attendance);
            line.attendanceBonusEligible = attendanceEligible;
            if (!paidBonusKeys.has(bonusKey)) {
                line.specialBonusBdt = specialBonuses
                    .filter((row) => {
                    if (row.assignmentId)
                        return row.assignmentId === assignment.id;
                    return (0, incentive_calc_1.pickOpsRowForAssignment)([row], assignment) != null;
                })
                    .reduce((sum, row) => sum + row.amountBdt, 0);
                line.attendanceBonusBdt = attendanceEligible
                    ? (salary?.attendanceBonusBdt ?? 0)
                    : 0;
                paidBonusKeys.add(bonusKey);
            }
            else {
                line.specialBonusBdt = 0;
                line.attendanceBonusBdt = 0;
            }
            line.totalPayBdt =
                line.incentiveBdt +
                    (line.specialBonusBdt ?? 0) +
                    (line.attendanceBonusBdt ?? 0);
        }
        const rollups = new Map();
        for (const line of lines) {
            const plan = assignments.find((a) => a.planId === line.planId)?.plan;
            const isReturnRatio = line.metricType === 'return_ratio';
            const current = rollups.get(line.planId) ?? {
                planId: line.planId,
                planName: line.planName,
                teamName: line.teamName,
                orgTeamId: plan?.orgTeamId ?? null,
                teamMonthlyTarget: plan?.teamMonthlyTarget ?? null,
                actualTotal: 0,
                actionTotal: 0,
                _agentCount: 0,
                _ratioSum: 0,
                _isReturnRatio: isReturnRatio,
            };
            const lineAction = line.actionValue ?? line.actualValue;
            if (isReturnRatio) {
                // Averaging % is honest; summing return ratios is meaningless.
                current._agentCount += 1;
                current._ratioSum += line.actualValue;
                current.actualTotal =
                    Math.round((current._ratioSum / current._agentCount) * 100) / 100;
                current.actionTotal = current.actualTotal;
                if (current.teamMonthlyTarget != null) {
                    current.met = current.actualTotal <= current.teamMonthlyTarget;
                }
            }
            else {
                current.actualTotal += line.actualValue;
                current.actionTotal = (current.actionTotal ?? 0) + lineAction;
                if (current.teamMonthlyTarget != null) {
                    current.met = current.actualTotal >= current.teamMonthlyTarget;
                }
            }
            rollups.set(line.planId, current);
        }
        const report = {
            yearMonth: ym,
            periodStart: window.start.toISOString().slice(0, 10),
            periodEnd: window.end.toISOString().slice(0, 10),
            workingDaysInMonth: defaultWorkingDays,
            lines,
            daily,
            totalIncentiveBdt: lines.reduce((s, l) => s + l.incentiveBdt, 0),
            totalSpecialBonusBdt: lines.reduce((sum, line) => sum + (line.specialBonusBdt ?? 0), 0),
            totalAttendanceBonusBdt: lines.reduce((sum, line) => sum + (line.attendanceBonusBdt ?? 0), 0),
            totalPayBdt: lines.reduce((sum, line) => sum + (line.totalPayBdt ?? 0), 0),
            warningCount: lines.filter((line) => line.warning && line.warning !== 'none').length,
            teamRollups: [...rollups.values()].map(({ _agentCount: _a, _ratioSum: _r, _isReturnRatio: _i, ...rest }) => rest),
            periodStatus: periodRun?.status ??
                'live',
        };
        const rangeActive = Boolean(range?.from || range?.to);
        if (!rangeActive &&
            periodRun &&
            (periodRun.status === 'approved' || periodRun.status === 'paid') &&
            periodRun.lines.length) {
            const snapshot = new Map(periodRun.lines
                .filter((row) => row.assignmentId)
                .map((row) => [row.assignmentId, row]));
            report.lines = report.lines.map((line) => {
                const locked = snapshot.get(line.assignmentId);
                if (!locked)
                    return line;
                return {
                    ...line,
                    actualValue: locked.actualValue,
                    incentiveBdt: locked.incentiveBdt,
                    matchedSlabLabel: locked.matchedSlabLabel,
                    specialBonusBdt: locked.specialBonusBdt ?? line.specialBonusBdt,
                    attendanceBonusBdt: locked.attendanceBonusBdt ?? line.attendanceBonusBdt,
                    totalPayBdt: locked.totalPayBdt ?? line.totalPayBdt,
                };
            });
            report.totalIncentiveBdt = report.lines.reduce((sum, line) => sum + line.incentiveBdt, 0);
            report.totalSpecialBonusBdt = report.lines.reduce((sum, line) => sum + (line.specialBonusBdt ?? 0), 0);
            report.totalAttendanceBonusBdt = report.lines.reduce((sum, line) => sum + (line.attendanceBonusBdt ?? 0), 0);
            report.totalPayBdt = report.lines.reduce((sum, line) => sum + (line.totalPayBdt ?? 0), 0);
        }
        return this.scopePerformance(report, await this.resolveViewerScope(organizationId, viewer));
    }
    async listPeriods(organizationId, viewer) {
        const rows = await this.prisma.incentivePeriodRun.findMany({
            where: { organizationId },
            orderBy: { yearMonth: 'desc' },
            include: {
                lines: { orderBy: [{ teamName: 'asc' }, { agentName: 'asc' }] },
            },
        });
        const scope = await this.resolveViewerScope(organizationId, viewer);
        return rows.map((row) => this.scopePeriod(this.toPeriod(row), scope));
    }
    async getPeriod(organizationId, yearMonth, viewer) {
        const ym = this.validateYearMonth(yearMonth);
        const row = await this.prisma.incentivePeriodRun.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
            include: {
                lines: { orderBy: [{ teamName: 'asc' }, { agentName: 'asc' }] },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Incentive period not found');
        return this.scopePeriod(this.toPeriod(row), await this.resolveViewerScope(organizationId, viewer));
    }
    async generatePeriod(organizationId, yearMonth, user) {
        const ym = this.validateYearMonth(yearMonth);
        const report = await this.performance(organizationId, ym);
        await this.prisma.$transaction(async (tx) => {
            const existing = await tx.incentivePeriodRun.findUnique({
                where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
            });
            if (existing?.status === 'paid') {
                throw new common_1.ConflictException('Paid incentive periods cannot be regenerated');
            }
            if (existing?.status === 'approved') {
                throw new common_1.ConflictException('Approved incentive periods cannot be regenerated');
            }
            const lineData = report.lines.map((line) => ({
                assignmentId: line.assignmentId,
                agentName: line.agentName,
                planId: line.planId,
                planName: line.planName,
                teamName: line.teamName ?? null,
                metricType: line.metricType,
                actualValue: line.actualValue,
                incentiveBdt: line.incentiveBdt,
                specialBonusBdt: line.specialBonusBdt ?? 0,
                attendanceBonusBdt: line.attendanceBonusBdt ?? 0,
                totalPayBdt: line.totalPayBdt ?? line.incentiveBdt,
                matchedSlabLabel: line.matchedSlabLabel ?? null,
                warning: line.warning ?? null,
                hrStatus: line.hrStatus ?? null,
                notes: line.notes ?? null,
            }));
            for (const line of report.lines) {
                const terminated = line.hrStatus === 'terminated';
                await tx.incentiveAssignment.updateMany({
                    where: { id: line.assignmentId, organizationId },
                    data: {
                        consecutiveMissMonths: line.consecutiveMissMonths ?? 0,
                        hrStatus: line.hrStatus ?? 'active',
                        ...(terminated
                            ? { isActive: false, endsOn: this.periodBounds(ym).end }
                            : {}),
                    },
                });
            }
            if (existing) {
                await tx.incentivePayoutLine.deleteMany({
                    where: { runId: existing.id },
                });
                await tx.incentivePeriodRun.update({
                    where: { id: existing.id },
                    data: {
                        status: 'draft',
                        totalIncentiveBdt: report.totalIncentiveBdt,
                        totalSpecialBonusBdt: report.totalSpecialBonusBdt ?? 0,
                        totalAttendanceBonusBdt: report.totalAttendanceBonusBdt ?? 0,
                        totalPayBdt: report.totalPayBdt ?? report.totalIncentiveBdt,
                        calculatedAt: new Date(),
                        lines: { create: lineData },
                    },
                });
            }
            else {
                await tx.incentivePeriodRun.create({
                    data: {
                        organizationId,
                        yearMonth: ym,
                        status: 'draft',
                        totalIncentiveBdt: report.totalIncentiveBdt,
                        totalSpecialBonusBdt: report.totalSpecialBonusBdt ?? 0,
                        totalAttendanceBonusBdt: report.totalAttendanceBonusBdt ?? 0,
                        totalPayBdt: report.totalPayBdt ?? report.totalIncentiveBdt,
                        calculatedAt: new Date(),
                        notes: `Generated by ${user.name?.trim() || user.email}`,
                        lines: { create: lineData },
                    },
                });
            }
        });
        return this.getPeriod(organizationId, ym);
    }
    async approvePeriod(organizationId, yearMonth, user) {
        return this.transitionPeriod(organizationId, yearMonth, 'draft', 'approved', user);
    }
    async markPeriodPaid(organizationId, yearMonth, user) {
        const paid = await this.transitionPeriod(organizationId, yearMonth, 'approved', 'paid', user);
        // Audit trail on notes (CRM owns calc + lock; finance pays externally)
        const stamp = `Paid marked by ${user.name?.trim() || user.email} at ${new Date().toISOString()}`;
        await this.prisma.incentivePeriodRun.update({
            where: { id: paid.id },
            data: {
                notes: paid.notes ? `${paid.notes}\n${stamp}` : stamp,
            },
        });
        return this.getPeriod(organizationId, yearMonth);
    }
    async lockMonth(organizationId, yearMonth, user) {
        const ym = this.validateYearMonth(yearMonth);
        const existing = await this.prisma.incentivePeriodRun.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
        });
        if (existing?.status === 'approved' || existing?.status === 'paid') {
            return this.getPeriod(organizationId, ym);
        }
        await this.generatePeriod(organizationId, ym, user);
        return this.approvePeriod(organizationId, ym, user);
    }
    async unlockMonth(organizationId, yearMonth) {
        const ym = this.validateYearMonth(yearMonth);
        const existing = await this.prisma.incentivePeriodRun.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Incentive period not found');
        if (existing.status === 'paid') {
            throw new common_1.ConflictException('Paid months cannot be unlocked');
        }
        if (existing.status !== 'approved') {
            throw new common_1.BadRequestException('Only locked months can be unlocked');
        }
        await this.prisma.incentivePeriodRun.update({
            where: { id: existing.id },
            data: {
                status: 'draft',
                approvedAt: null,
                approvedByUserId: null,
                approvedByName: null,
            },
        });
        return this.getPeriod(organizationId, ym);
    }
    /**
     * Agent / TL dashboard: live incentive summary for the signed-in user.
     */
    async mySummary(organizationId, actor, yearMonth) {
        const ym = yearMonth?.trim() || this.currentYearMonth();
        const report = await this.performance(organizationId, ym);
        const nameKey = (actor.name ?? '').trim().toLowerCase();
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: {
                organizationId,
                isActive: true,
                OR: [
                    { userId: actor.userId },
                    ...(actor.name?.trim()
                        ? [
                            {
                                agentName: {
                                    equals: actor.name.trim(),
                                    mode: 'insensitive',
                                },
                            },
                        ]
                        : []),
                ],
            },
            select: { id: true },
        });
        const assignmentIds = new Set(assignments.map((a) => a.id));
        const mine = report.lines.filter((line) => assignmentIds.has(line.assignmentId));
        const fallback = report.lines.filter((line) => nameKey && line.agentName.trim().toLowerCase() === nameKey);
        const useLines = mine.length ? mine : fallback;
        const totalEarned = useLines.reduce((s, l) => s + (l.totalPayBdt ?? l.incentiveBdt), 0);
        const breakdown = useLines.map((l) => ({
            id: l.assignmentId,
            label: l.planName,
            amount: l.totalPayBdt ?? l.incentiveBdt,
        }));
        const periods = await this.prisma.incentivePeriodRun.findMany({
            where: { organizationId, status: { in: ['paid', 'approved'] } },
            orderBy: { yearMonth: 'desc' },
            take: 6,
            include: { lines: true },
        });
        const history = periods.flatMap((p) => {
            const agentLines = p.lines.filter((l) => {
                if (assignmentIds.size && l.assignmentId && assignmentIds.has(l.assignmentId)) {
                    return true;
                }
                return nameKey && l.agentName.trim().toLowerCase() === nameKey;
            });
            return agentLines.map((l) => ({
                id: `${p.id}-${l.id}`,
                date: `${p.yearMonth}-01`,
                description: `${l.planName} · ${p.yearMonth}`,
                type: p.status,
                amount: l.totalPayBdt ?? l.incentiveBdt,
            }));
        });
        const [y, m] = ym.split('-').map(Number);
        const settingsRow = await this.prisma.incentiveOrgSettings.findUnique({
            where: { organizationId },
        });
        const configuredDay = this.parseSalary(settingsRow?.salaryTemplate)?.payoutDay;
        let nextPayoutDate = '';
        if (configuredDay != null && configuredDay >= 1 && configuredDay <= 28) {
            // Next calendar month after the summary period, org-configured day
            const nextPayout = new Date(Date.UTC(y, m, configuredDay));
            nextPayoutDate = nextPayout.toISOString().slice(0, 10);
        }
        return {
            totalEarned,
            periodLabel: ym,
            breakdown,
            nextPayoutDate,
            history,
        };
    }
    async myKpi(organizationId, actor, yearMonth) {
        const summary = await this.mySummary(organizationId, actor, yearMonth);
        const ym = summary.periodLabel;
        const empty = {
            hasPlan: false,
            yearMonth: ym,
            planName: null,
            metricType: null,
            actualValue: 0,
            monthlyTarget: null,
            incentiveBdt: 0,
            nextSlabLabel: null,
            nextSlabTarget: null,
            remainingToNext: null,
            nextPayoutDate: summary.nextPayoutDate,
            slabs: [],
        };
        const report = await this.performance(organizationId, ym);
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: {
                organizationId,
                isActive: true,
                OR: [
                    { userId: actor.userId },
                    ...(actor.name?.trim()
                        ? [
                            {
                                agentName: {
                                    equals: actor.name.trim(),
                                    mode: 'insensitive',
                                },
                            },
                        ]
                        : []),
                ],
            },
            select: { id: true, planId: true },
        });
        const assignmentIds = new Set(assignments.map((row) => row.id));
        const nameKey = (actor.name ?? '').trim().toLowerCase();
        const mine = report.lines.filter((line) => assignmentIds.has(line.assignmentId));
        const fallback = report.lines.filter((line) => nameKey && line.agentName.trim().toLowerCase() === nameKey);
        const line = (mine.length ? mine : fallback).sort((a, b) => (b.totalPayBdt ?? b.incentiveBdt) - (a.totalPayBdt ?? a.incentiveBdt))[0];
        if (!line)
            return empty;
        const plan = await this.prisma.incentivePlan.findFirst({
            where: { id: line.planId, organizationId },
            include: { slabs: { orderBy: { monthlyTarget: 'asc' } } },
        });
        const direction = line.metricType === 'return_ratio' ? 'lower' : 'higher';
        const slabs = plan?.slabs ?? [];
        const payableValue = line.actualValue;
        const actionValue = line.actionValue ?? line.actualValue;
        const next = direction === 'higher'
            ? slabs.find((slab) => slab.monthlyTarget > payableValue) ?? null
            : null;
        const remainingToNext = next != null
            ? Math.max(0, next.monthlyTarget - payableValue)
            : null;
        // Same peer set as Team rank (CRM team), not whole plan roster.
        const teamBoard = await this.teamKpiRank(organizationId, actor, {
            yearMonth: ym,
        });
        const rank = teamBoard.myRank;
        const teamSize = teamBoard.teamSize;
        const matchedId = line.matchedSlabId ?? null;
        const nextId = next?.id ?? null;
        const slabsOut = slabs.map((slab) => {
            const reached = direction === 'higher'
                ? payableValue >= slab.monthlyTarget
                : payableValue > 0 && payableValue <= slab.monthlyTarget;
            return {
                id: slab.id,
                label: slab.label?.trim() || `Target ${slab.monthlyTarget}`,
                monthlyTarget: slab.monthlyTarget,
                incentiveBdt: slab.incentiveBdt,
                reached,
                isCurrent: matchedId != null ? slab.id === matchedId : false,
                isNext: nextId != null ? slab.id === nextId : false,
            };
        });
        return {
            hasPlan: true,
            yearMonth: ym,
            planName: line.planName,
            metricType: line.metricType,
            actualValue: payableValue,
            actionValue,
            payableValue,
            rank,
            teamSize,
            monthlyTarget: line.monthlyTarget ?? next?.monthlyTarget ?? null,
            incentiveBdt: line.totalPayBdt ?? line.incentiveBdt,
            nextSlabLabel: next?.label ?? (next ? `Target ${next.monthlyTarget}` : null),
            nextSlabTarget: next?.monthlyTarget ?? null,
            remainingToNext,
            nextPayoutDate: summary.nextPayoutDate,
            slabs: slabsOut,
        };
    }
    /**
     * CRM team leaderboard by KPI payable (then incentive) for the incentive month.
     * Same rule for every team; peer set matches My KPI rank.
     * Management (`allowAnyTeam`) / multi-team leaders can pass `teamId` to switch teams.
     */
    async teamKpiRank(organizationId, actor, options) {
        const yearMonth = options?.yearMonth;
        const allowAnyTeam = Boolean(options?.allowAnyTeam);
        const requestedTeamId = options?.teamId?.trim() || null;
        const ym = yearMonth?.trim()
            ? this.validateYearMonth(yearMonth.trim())
            : this.toYearMonth(new Date());
        const me = await this.prisma.user.findFirst({
            where: { id: actor.userId, organizationId },
            select: {
                id: true,
                name: true,
                teamId: true,
                team: { select: { id: true, name: true, leaderUserId: true } },
                ledTeams: { select: { id: true, name: true, leaderUserId: true } },
            },
        });
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
            select: { id: true, name: true, leaderUserId: true },
        });
        const ledIds = new Set((me?.ledTeams ?? []).map((row) => row.id));
        const selectableTeams = (allowAnyTeam
            ? orgTeams
            : orgTeams.filter((row) => row.id === me?.teamId ||
                ledIds.has(row.id) ||
                row.leaderUserId === actor.userId)).map((row) => ({ id: row.id, name: row.name }));
        const canPickTeam = allowAnyTeam
            ? orgTeams.length > 0
            : selectableTeams.length > 1;
        let team = null;
        if (requestedTeamId) {
            const found = orgTeams.find((row) => row.id === requestedTeamId) ?? null;
            if (!found) {
                throw new common_1.NotFoundException('Team not found');
            }
            if (!allowAnyTeam &&
                !selectableTeams.some((row) => row.id === found.id)) {
                throw new common_1.ForbiddenException('Not allowed to view this team rank');
            }
            team = found;
        }
        else {
            team = me?.team ?? me?.ledTeams[0] ?? null;
        }
        const emptyMeta = {
            selectedTeamId: team?.id ?? null,
            canPickTeam,
            selectableTeams,
        };
        const emptyRow = {
            id: actor.userId,
            rank: 1,
            name: me?.name?.trim() || 'You',
            actionValue: 0,
            payableValue: 0,
            incentiveBdt: 0,
            matchedSlabLabel: null,
            isMe: true,
        };
        const report = await this.performance(organizationId, ym);
        const nameKey = (actor.name ?? me?.name ?? '').trim().toLowerCase();
        const myLines = report.lines.filter((line) => {
            if (line.userId && line.userId === actor.userId)
                return true;
            return nameKey && line.agentName.trim().toLowerCase() === nameKey;
        });
        if (!team) {
            const line = myLines
                .slice()
                .sort((a, b) => (b.totalPayBdt ?? b.incentiveBdt) -
                (a.totalPayBdt ?? a.incentiveBdt))[0] ?? null;
            if (!line) {
                return {
                    teamName: null,
                    teamSize: 1,
                    myRank: 1,
                    teamAveragePayable: 0,
                    planName: null,
                    metricType: null,
                    yearMonth: ym,
                    ...emptyMeta,
                    rows: [emptyRow],
                };
            }
            const payable = line.actualValue;
            const action = line.actionValue ?? line.actualValue;
            const pay = line.totalPayBdt ?? line.incentiveBdt;
            return {
                teamName: null,
                teamSize: 1,
                myRank: 1,
                teamAveragePayable: payable,
                planName: line.planName,
                metricType: line.metricType,
                yearMonth: ym,
                ...emptyMeta,
                rows: [
                    {
                        id: actor.userId,
                        rank: 1,
                        name: me?.name?.trim() || 'You',
                        actionValue: action,
                        payableValue: payable,
                        incentiveBdt: pay,
                        matchedSlabLabel: line.matchedSlabLabel ?? null,
                        isMe: true,
                    },
                ],
            };
        }
        const members = await this.prisma.user.findMany({
            where: {
                organizationId,
                status: { not: 'suspended' },
                OR: [{ teamId: team.id }, { id: team.leaderUserId }],
            },
            select: { id: true, name: true },
        });
        const memberIds = new Set(members.map((row) => row.id));
        const nameById = new Map(members.map((row) => [row.id, row.name.trim() || 'Agent']));
        const nameKeys = new Map(members.map((row) => [row.name.trim().toLowerCase(), row.id]));
        const resolveMemberId = (line) => {
            if (line.userId && memberIds.has(line.userId))
                return line.userId;
            const byName = nameKeys.get(line.agentName.trim().toLowerCase());
            return byName ?? null;
        };
        const actorOnTeam = memberIds.has(actor.userId);
        const preferenceSource = actorOnTeam
            ? myLines
            : report.lines.filter((line) => resolveMemberId(line) != null);
        const preferredPlanId = preferenceSource
            .slice()
            .sort((a, b) => (b.totalPayBdt ?? b.incentiveBdt) - (a.totalPayBdt ?? a.incentiveBdt))[0]?.planId ?? null;
        const preferredMetric = preferenceSource.find((line) => line.planId === preferredPlanId)
            ?.metricType ??
            preferenceSource[0]?.metricType ??
            null;
        const byUser = new Map();
        for (const line of report.lines) {
            const userId = resolveMemberId(line);
            if (!userId)
                continue;
            const payable = line.actualValue;
            const action = line.actionValue ?? line.actualValue;
            const pay = line.totalPayBdt ?? line.incentiveBdt;
            const preferred = preferredPlanId
                ? line.planId === preferredPlanId
                : preferredMetric
                    ? line.metricType === preferredMetric
                    : true;
            const prev = byUser.get(userId);
            if (prev?.preferred && !preferred)
                continue;
            const betterPayable = payable > (prev?.payableValue ?? -1) ||
                (payable === prev?.payableValue && pay > (prev?.incentiveBdt ?? -1));
            if (prev &&
                !(preferred && !prev.preferred) &&
                !(preferred === prev.preferred && betterPayable)) {
                continue;
            }
            byUser.set(userId, {
                userId,
                actionValue: action,
                payableValue: payable,
                incentiveBdt: pay,
                matchedSlabLabel: line.matchedSlabLabel ?? null,
                planName: line.planName,
                metricType: line.metricType,
                planId: line.planId,
                preferred,
            });
        }
        const direction = preferredMetric === 'return_ratio' ? 'lower' : 'higher';
        const ranked = members
            .map((member) => {
            const agg = byUser.get(member.id);
            return {
                id: member.id,
                name: nameById.get(member.id) || 'Agent',
                actionValue: agg?.actionValue ?? 0,
                payableValue: agg?.payableValue ?? 0,
                incentiveBdt: agg?.incentiveBdt ?? 0,
                matchedSlabLabel: agg?.matchedSlabLabel ?? null,
                isMe: member.id === actor.userId,
                planName: agg?.planName ?? null,
                metricType: agg?.metricType ?? null,
            };
        })
            .sort((a, b) => {
            if (direction === 'lower') {
                if (a.payableValue !== b.payableValue) {
                    if (a.payableValue === 0)
                        return 1;
                    if (b.payableValue === 0)
                        return -1;
                    return a.payableValue - b.payableValue;
                }
            }
            else if (a.payableValue !== b.payableValue) {
                return b.payableValue - a.payableValue;
            }
            if (a.incentiveBdt !== b.incentiveBdt) {
                return b.incentiveBdt - a.incentiveBdt;
            }
            return a.name.localeCompare(b.name);
        })
            .map((row, index) => ({
            id: row.id,
            rank: index + 1,
            name: row.name,
            actionValue: row.actionValue,
            payableValue: row.payableValue,
            incentiveBdt: row.incentiveBdt,
            matchedSlabLabel: row.matchedSlabLabel,
            isMe: row.isMe,
            planName: row.planName,
            metricType: row.metricType,
        }));
        const mine = ranked.find((row) => row.isMe);
        const top = ranked.find((row) => row.planName && row.isMe) ??
            ranked.find((row) => row.planName) ??
            ranked[0];
        const totalPayable = ranked.reduce((sum, row) => sum + row.payableValue, 0);
        return {
            teamName: team.name,
            teamSize: ranked.length,
            myRank: mine?.rank ?? null,
            teamAveragePayable: ranked.length > 0
                ? Math.round((totalPayable / ranked.length) * 10) / 10
                : 0,
            planName: top?.planName ?? null,
            metricType: top?.metricType ?? preferredMetric,
            yearMonth: ym,
            selectedTeamId: team.id,
            canPickTeam,
            selectableTeams,
            rows: ranked.map(({ id, rank, name, actionValue, payableValue, incentiveBdt, matchedSlabLabel, isMe, }) => ({
                id,
                rank,
                name,
                actionValue,
                payableValue,
                incentiveBdt,
                matchedSlabLabel,
                isMe,
            })),
        };
    }
    /**
     * Management team performance: date-wise Actions + month incentive totals.
     * Same team picker rules as Team rank (`allowAnyTeam` / led teams).
     */
    async teamKpiPerformance(organizationId, actor, options) {
        const allowAnyTeam = Boolean(options?.allowAnyTeam);
        const requestedTeamId = options?.teamId?.trim() || null;
        const ym = options?.yearMonth?.trim()
            ? this.validateYearMonth(options.yearMonth.trim())
            : this.toYearMonth(new Date());
        const me = await this.prisma.user.findFirst({
            where: { id: actor.userId, organizationId },
            select: {
                id: true,
                teamId: true,
                team: { select: { id: true, name: true, leaderUserId: true } },
                ledTeams: { select: { id: true, name: true, leaderUserId: true } },
            },
        });
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
            select: { id: true, name: true, leaderUserId: true },
        });
        const ledIds = new Set((me?.ledTeams ?? []).map((row) => row.id));
        const selectableTeams = (allowAnyTeam
            ? orgTeams
            : orgTeams.filter((row) => row.id === me?.teamId ||
                ledIds.has(row.id) ||
                row.leaderUserId === actor.userId)).map((row) => ({ id: row.id, name: row.name }));
        const canPickTeam = allowAnyTeam
            ? orgTeams.length > 0
            : selectableTeams.length > 1;
        let team = null;
        if (requestedTeamId) {
            const found = orgTeams.find((row) => row.id === requestedTeamId) ?? null;
            if (!found) {
                throw new common_1.NotFoundException('Team not found');
            }
            if (!allowAnyTeam &&
                !selectableTeams.some((row) => row.id === found.id)) {
                throw new common_1.ForbiddenException('Not allowed to view this team performance');
            }
            team = found;
        }
        else {
            const fallbackId = me?.team?.id ?? me?.ledTeams[0]?.id ?? selectableTeams[0]?.id ?? null;
            team = fallbackId
                ? (orgTeams.find((row) => row.id === fallbackId) ?? null)
                : null;
        }
        const empty = {
            teamName: team?.name ?? null,
            selectedTeamId: team?.id ?? null,
            canPickTeam,
            selectableTeams,
            yearMonth: ym,
            planName: null,
            metricType: null,
            agentCount: 0,
            totalActions: 0,
            totalPayable: 0,
            totalIncentiveBdt: 0,
            points: [],
        };
        if (!team) {
            return empty;
        }
        const members = await this.prisma.user.findMany({
            where: {
                organizationId,
                status: { not: 'suspended' },
                OR: [{ teamId: team.id }, { id: team.leaderUserId }],
            },
            select: { id: true, name: true },
        });
        const memberIds = new Set(members.map((row) => row.id));
        const memberNameKeys = new Set(members.map((row) => row.name.trim().toLowerCase()).filter(Boolean));
        const report = await this.performance(organizationId, ym);
        const matchesTeam = (row) => {
            if (row.orgTeamId && row.orgTeamId === team.id)
                return true;
            if (row.userId && memberIds.has(row.userId))
                return true;
            const nameKey = row.agentName.trim().toLowerCase();
            if (nameKey && memberNameKeys.has(nameKey))
                return true;
            if (row.teamName && row.teamName === team.name)
                return true;
            return false;
        };
        const teamLines = report.lines.filter((line) => matchesTeam(line));
        if (!teamLines.length) {
            return { ...empty, agentCount: members.length };
        }
        const planScores = new Map();
        for (const line of teamLines) {
            const prev = planScores.get(line.planId);
            const pay = line.totalPayBdt ?? line.incentiveBdt;
            if (!prev) {
                planScores.set(line.planId, {
                    planId: line.planId,
                    planName: line.planName,
                    metricType: line.metricType,
                    pay,
                    agents: 1,
                });
            }
            else {
                prev.pay += pay;
                prev.agents += 1;
            }
        }
        const preferred = [...planScores.values()].sort((a, b) => b.pay - a.pay || b.agents - a.agents)[0] ?? null;
        const scopedLines = preferred
            ? teamLines.filter((line) => line.planId === preferred.planId)
            : teamLines;
        const totalActions = scopedLines.reduce((sum, line) => sum + (line.actionValue ?? line.actualValue), 0);
        const totalPayable = scopedLines.reduce((sum, line) => sum + line.actualValue, 0);
        const totalIncentiveBdt = scopedLines.reduce((sum, line) => sum + (line.totalPayBdt ?? line.incentiveBdt), 0);
        const agentKeys = new Set(scopedLines.map((line) => line.userId?.trim() ||
            line.agentName.trim().toLowerCase() ||
            line.assignmentId));
        const daily = (report.daily ?? []).filter((point) => matchesTeam(point) &&
            (!preferred || point.planId === preferred.planId));
        const byDate = new Map();
        for (const point of daily) {
            const actions = point.actionValue ?? point.actualValue;
            byDate.set(point.date, (byDate.get(point.date) ?? 0) + actions);
        }
        const points = [];
        if (byDate.size) {
            const ordered = [...byDate.keys()].sort();
            const firstDate = this.parseDate(ordered[0]);
            const lastDate = this.parseDate(ordered[ordered.length - 1]);
            for (const date of this.eachUtcDate(firstDate, lastDate)) {
                points.push({
                    date,
                    label: date.slice(5),
                    actions: byDate.get(date) ?? 0,
                });
            }
        }
        return {
            teamName: team.name,
            selectedTeamId: team.id,
            canPickTeam,
            selectableTeams,
            yearMonth: ym,
            planName: preferred?.planName ?? scopedLines[0]?.planName ?? null,
            metricType: preferred?.metricType ?? scopedLines[0]?.metricType ?? null,
            agentCount: agentKeys.size || members.length,
            totalActions: Math.round(totalActions * 10) / 10,
            totalPayable: Math.round(totalPayable * 10) / 10,
            totalIncentiveBdt: Math.round(totalIncentiveBdt),
            points,
        };
    }
    async exportPayrollCsv(organizationId, yearMonth) {
        const ym = this.validateYearMonth(yearMonth);
        const period = await this.prisma.incentivePeriodRun.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
            include: { lines: { orderBy: { agentName: 'asc' } } },
        });
        if (!period) {
            throw new common_1.NotFoundException(`No incentive period for ${ym}`);
        }
        if (period.status === 'draft') {
            throw new common_1.BadRequestException('Approve the period before payroll export');
        }
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: {
                organizationId,
                id: { in: period.lines.map((l) => l.assignmentId).filter(Boolean) },
            },
            select: { id: true, userId: true },
        });
        const userByAssignment = new Map(assignments.map((a) => [a.id, a.userId ?? '']));
        const header = [
            'yearMonth',
            'periodStatus',
            'agentName',
            'userId',
            'planName',
            'teamName',
            'metricType',
            'actualValue',
            'incentiveBdt',
            'attendanceBonusBdt',
            'specialBonusBdt',
            'totalPayBdt',
            'hrStatus',
        ];
        const rows = period.lines.map((l) => [
            ym,
            period.status,
            l.agentName,
            l.assignmentId ? userByAssignment.get(l.assignmentId) ?? '' : '',
            l.planName,
            l.teamName ?? '',
            l.metricType,
            l.actualValue,
            l.incentiveBdt,
            l.attendanceBonusBdt,
            l.specialBonusBdt,
            l.totalPayBdt,
            l.hrStatus ?? '',
        ]
            .map((cell) => {
            const text = String(cell ?? '');
            return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
            .join(','));
        return {
            filename: `incentive-payroll-${ym}.csv`,
            csv: [header.join(','), ...rows].join('\n'),
        };
    }
    currentYearMonth() {
        const now = new Date();
        return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    }
    // --- calc helpers ---
    parseEventCredits(raw) {
        if (!Array.isArray(raw))
            return [];
        const out = [];
        for (const row of raw) {
            if (!row || typeof row !== 'object' || Array.isArray(row))
                continue;
            const rec = row;
            const kind = rec.kind;
            if (kind !== 'order' &&
                kind !== 'cross_sell' &&
                kind !== 'upsell' &&
                kind !== 'recovery' &&
                kind !== 'survey') {
                continue;
            }
            const agentName = typeof rec.agentName === 'string' ? rec.agentName.trim() : '';
            if (!agentName && typeof rec.userId !== 'string')
                continue;
            out.push({
                userId: typeof rec.userId === 'string' ? rec.userId : null,
                agentName: agentName || 'Member',
                at: typeof rec.at === 'string' ? rec.at : '',
                kind,
                teamId: typeof rec.teamId === 'string' ? rec.teamId : null,
                teamName: typeof rec.teamName === 'string' ? rec.teamName.trim() || null : null,
            });
        }
        return out;
    }
    matchesAssignmentKeys(assignment, candidate) {
        const candidateKeys = (0, incentive_calc_1.assignmentMatchKeys)({
            userId: candidate.userId,
            agentName: candidate.agentName ?? '',
        });
        if (!candidateKeys.length)
            return false;
        return (0, incentive_calc_1.assignmentMatchKeys)(assignment).some((key) => candidateKeys.includes(key));
    }
    matchesOrderCredit(assignment, order) {
        return this.matchesAssignmentKeys(assignment, {
            userId: order.orderCreditUserId,
            agentName: order.orderCreditAgentName,
        });
    }
    matchesEventCredit(assignment, order, kinds) {
        const kindSet = new Set(kinds);
        return this.parseEventCredits(order.incentiveEventCredits).some((credit) => kindSet.has(credit.kind) &&
            this.matchesAssignmentKeys(assignment, {
                userId: credit.userId,
                agentName: credit.agentName,
            }));
    }
    attributionModeOf(config) {
        return config.attributionMode === 'actor' ? 'actor' : 'assignee';
    }
    kpiEventDate(metricType, order, assignment) {
        if (assignment &&
            (metricType === 'order_count' ||
                metricType === 'cross_sell_count' ||
                metricType === 'recovery_count' ||
                metricType === 'survey_count')) {
            const kinds = metricType === 'order_count'
                ? ['order']
                : metricType === 'cross_sell_count'
                    ? ['cross_sell', 'upsell']
                    : metricType === 'survey_count'
                        ? ['survey']
                        : ['recovery'];
            const match = this.parseEventCredits(order.incentiveEventCredits).find((credit) => kinds.includes(credit.kind) &&
                this.matchesAssignmentKeys(assignment, {
                    userId: credit.userId,
                    agentName: credit.agentName,
                }));
            if (match?.at) {
                const parsed = new Date(match.at);
                if (!Number.isNaN(parsed.getTime()))
                    return parsed;
            }
        }
        if (metricType === 'order_count' || metricType === 'cross_sell_count') {
            return order.orderCreditedAt ?? order.orderDate;
        }
        return order.orderDate;
    }
    ordersForAssignment(assignment, month, ordersByKey, metricType) {
        const { start, end } = this.periodBounds(month);
        return this.ordersForAssignmentRange(assignment, start, end, ordersByKey, metricType);
    }
    ordersForAssignmentRange(assignment, start, end, ordersByKey, metricType) {
        const windowStart = assignment.startsOn > start ? assignment.startsOn : start;
        const windowEnd = assignment.endsOn && assignment.endsOn < end
            ? assignment.endsOn
            : end;
        if (windowStart > windowEnd)
            return [];
        const seen = new Set();
        const out = [];
        for (const key of (0, incentive_calc_1.assignmentMatchKeys)(assignment)) {
            for (const order of ordersByKey.get(key) ?? []) {
                if (seen.has(order.id))
                    continue;
                const eventAt = this.kpiEventDate(metricType, order, assignment);
                if (eventAt < windowStart || eventAt > windowEnd)
                    continue;
                seen.add(order.id);
                out.push(order);
            }
        }
        return out;
    }
    dailyTargetFor(plan) {
        const fromSlab = plan.slabs.find((slab) => slab.dailyTarget != null && slab.dailyTarget > 0)?.dailyTarget;
        if (fromSlab != null)
            return fromSlab;
        return this.parseConfig(plan.metricConfig).entryDailyTarget ?? null;
    }
    buildDailyPoints(assignments, ordersByKey, statusActivities, start, end) {
        const dailyMetrics = new Set([
            'order_count',
            'cross_sell_count',
            'return_ratio',
            'recovery_count',
            'survey_count',
        ]);
        const points = [];
        for (const assignment of assignments) {
            if (!assignment.plan.isActive)
                continue;
            const metricType = assignment.plan.metricType;
            if (!dailyMetrics.has(metricType))
                continue;
            const dailyTarget = this.dailyTargetFor(assignment.plan);
            for (const date of this.eachUtcDate(start, end)) {
                const dayStart = this.parseDate(date);
                const dayEnd = this.endOfIsoDate(date);
                const dayOrders = this.ordersForAssignmentRange(assignment, dayStart, dayEnd, ordersByKey, metricType);
                if (!dayOrders.length)
                    continue;
                const dayActivities = statusActivities.filter((act) => act.createdAt >= dayStart &&
                    act.createdAt <= dayEnd &&
                    dayOrders.some((order) => order.id === act.orderId));
                const point = this.calcLine(assignment, dayOrders, undefined, 0, [], 1, dayActivities, dayStart, dayEnd);
                const dayAction = point.actionValue ?? point.actualValue;
                if (metricType !== 'return_ratio' && dayAction === 0)
                    continue;
                points.push({
                    date,
                    assignmentId: assignment.id,
                    agentName: assignment.agentName,
                    userId: assignment.userId,
                    planId: assignment.planId,
                    teamName: assignment.plan.orgTeam?.name ?? assignment.plan.team?.name,
                    orgTeamId: assignment.plan.orgTeamId ?? null,
                    metricType,
                    actualValue: dayAction,
                    actionValue: dayAction,
                    dailyTarget,
                });
            }
        }
        return points;
    }
    calcLine(assignment, orders, manualActual, surveyCount = 0, channelLogs = [], workingDaysInMonth = 0, statusActivities = [], periodStart = new Date(0), periodEnd = new Date()) {
        const plan = assignment.plan;
        const metricType = plan.metricType;
        const config = this.parseConfig(plan.metricConfig);
        const direction = this.directionFor(metricType, config);
        let actualValue = 0;
        /** Action KPI — credits without includeStatuses (where applicable). */
        let actionValue = 0;
        let notes;
        /** return_ratio with zero delivered+returned must not pay the best slab. */
        let returnRatioNoVolume = false;
        if (metricType === 'manual') {
            if (manualActual === undefined) {
                notes = 'Manual actual is required for this period';
            }
            else {
                actualValue = manualActual;
            }
        }
        if (metricType === 'survey_count') {
            const exclude = new Set((0, incentive_calc_1.statusListOrDefault)(config.excludeStatuses, [
                'cancelled',
                'canceled',
                'failed',
                'duplicate',
            ]));
            const include = config.includeStatuses?.length
                ? config.includeStatuses.map((s) => s.toLowerCase())
                : null;
            const surveyCredit = (o, payableOnly) => {
                if (!this.matchesEventCredit(assignment, o, ['survey']))
                    return false;
                const gate = (0, incentive_calc_1.passesStatusFilters)(o.status, { exclude, include });
                if (gate === 'none')
                    return false;
                return payableOnly ? gate === 'payable' : true;
            };
            const taggedPayable = orders.filter((o) => surveyCredit(o, true)).length;
            const taggedAction = orders.filter((o) => surveyCredit(o, false)).length;
            // Ops manual log still allowed; tag-based Survey Completed credits add on top.
            actualValue = taggedPayable + surveyCount;
            actionValue = taggedAction + surveyCount;
        }
        else if (metricType === 'channel_activity') {
            const configuredChannels = config.channels?.length
                ? new Set(config.channels)
                : null;
            actualValue = channelLogs.reduce((sum, row) => configuredChannels &&
                !configuredChannels.has(row.channel)
                ? sum
                : sum + row.activityCount, 0);
        }
        else if (metricType === 'return_ratio') {
            const deliveredStatuses = (0, incentive_calc_1.statusListOrDefault)(config.deliveredStatuses, [
                'delivered',
                'completed',
                'hand_delivery_completed',
            ]);
            const returnedStatuses = (0, incentive_calc_1.statusListOrDefault)(config.returnedStatuses, [
                'returned',
                'pending_return',
            ]);
            let delivered = 0;
            let returned = 0;
            const returnOrders = orders.filter((o) => (0, incentive_calc_1.assignmentMatchKeys)(assignment).some((key) => (0, incentive_calc_1.assignmentMatchKeys)({
                userId: o.logisticAssignedUserId,
                agentName: o.logisticAssignedAgentName ?? '',
            }).includes(key)));
            for (const o of returnOrders) {
                const st = o.status.toLowerCase();
                if (deliveredStatuses.includes(st))
                    delivered += 1;
                if (returnedStatuses.includes(st))
                    returned += 1;
            }
            // 0/0 must not earn the best “≤4%” slab — no volume = no quality bonus.
            if (delivered + returned <= 0) {
                actualValue = 0;
                returnRatioNoVolume = true;
                notes =
                    'No delivered/returned volume this period — return incentive not earned';
            }
            else {
                actualValue = (0, incentive_calc_1.computeReturnRatioPct)({ delivered, returned });
            }
            actionValue = actualValue;
        }
        else if (metricType === 'cross_sell_count') {
            const minItems = config.minItems ?? 2;
            const exclude = new Set((0, incentive_calc_1.statusListOrDefault)(config.excludeStatuses, [
                'cancelled',
                'canceled',
                'failed',
                'duplicate',
            ]));
            const include = config.includeStatuses?.length
                ? config.includeStatuses.map((s) => s.toLowerCase())
                : undefined;
            const orderTags = new Set((config.orderTags ?? []).map((tag) => tag.toLowerCase()));
            const attribution = this.attributionModeOf(config);
            const qualifiesCrossSell = (o, requireInclude) => {
                const source = o.source.toLowerCase();
                if (source !== 'website' && source !== 'ecommerce')
                    return false;
                const st = o.status.toLowerCase();
                if (exclude.has(st))
                    return false;
                if (requireInclude && include?.length && !include.includes(st)) {
                    return false;
                }
                if (attribution === 'actor') {
                    if (this.matchesEventCredit(assignment, o, ['cross_sell', 'upsell'])) {
                        return true;
                    }
                    if (this.parseEventCredits(o.incentiveEventCredits).length === 0 &&
                        this.matchesOrderCredit(assignment, o)) {
                        const flags = o.incentiveFlags;
                        return Boolean(flags?.crossSell || flags?.upsell);
                    }
                    return false;
                }
                if (!this.matchesOrderCredit(assignment, o))
                    return false;
                const flags = o.incentiveFlags;
                const flagged = Boolean(flags?.crossSell || flags?.upsell);
                if (flagged)
                    return true;
                return (o.itemsCount >= minItems ||
                    (!!o.orderTag && orderTags.has(o.orderTag.toLowerCase())));
            };
            const split = (0, incentive_calc_1.splitActionPayableCount)(orders, (o) => qualifiesCrossSell(o, false), (o) => qualifiesCrossSell(o, true));
            actionValue = split.actionValue;
            actualValue = split.payableValue;
        }
        else if (metricType === 'recovery_count') {
            const successStatuses = (0, incentive_calc_1.statusListOrDefault)(config.includeStatuses, [
                'confirmed',
                'delivered',
                'completed',
                'in_courier',
            ]);
            const recoveryFromStatuses = (0, incentive_calc_1.statusListOrDefault)(config.recoveryFromStatuses, ['pending', 'hold', 'hold_followup', 'incomplete', 'pending_incomplete']);
            const exclude = (0, incentive_calc_1.statusListOrDefault)(config.excludeStatuses, [
                'cancelled',
                'canceled',
                'failed',
                'duplicate',
            ]);
            const attribution = this.attributionModeOf(config);
            if (attribution === 'actor') {
                const success = new Set(successStatuses.map((s) => s.toLowerCase()));
                const split = (0, incentive_calc_1.splitActionPayableCount)(orders, (o) => this.matchesEventCredit(assignment, o, ['recovery']), (o) => success.has(o.status.toLowerCase()) &&
                    this.matchesEventCredit(assignment, o, ['recovery']));
                actionValue = split.actionValue;
                actualValue = split.payableValue;
            }
            else {
                const creditedOrders = orders.filter((o) => this.matchesOrderCredit(assignment, o));
                const tags = new Map(creditedOrders.map((o) => [o.id, o.orderTag]));
                const base = {
                    orderIds: creditedOrders.map((o) => o.id),
                    activities: statusActivities,
                    successStatuses,
                    recoveryFromStatuses,
                    periodStart,
                    periodEnd,
                    orderTagsById: tags,
                };
                actualValue = (0, incentive_calc_1.countRecoveries)(base);
                actionValue = (0, incentive_calc_1.countRecoveries)({
                    ...base,
                    relaxSuccessFilter: true,
                    excludeStatuses: exclude,
                });
            }
        }
        else if (metricType !== 'manual') {
            // order_count
            const exclude = new Set((0, incentive_calc_1.statusListOrDefault)(config.excludeStatuses, [
                'cancelled',
                'canceled',
                'failed',
                'duplicate',
            ]));
            const include = (0, incentive_calc_1.statusListOrDefault)(config.includeStatuses, [
                'confirmed',
                'delivered',
                'completed',
                'in_courier',
            ]);
            const attribution = this.attributionModeOf(config);
            const qualifiesOrder = (o, requireInclude) => {
                const st = o.status.toLowerCase();
                if (exclude.has(st))
                    return false;
                if (requireInclude && !include.includes(st))
                    return false;
                if (attribution === 'actor') {
                    if (this.matchesEventCredit(assignment, o, ['order']))
                        return true;
                    return (this.parseEventCredits(o.incentiveEventCredits).length === 0 &&
                        this.matchesOrderCredit(assignment, o));
                }
                return this.matchesOrderCredit(assignment, o);
            };
            const split = (0, incentive_calc_1.splitActionPayableCount)(orders, (o) => qualifiesOrder(o, false), (o) => qualifiesOrder(o, true));
            actionValue = split.actionValue;
            actualValue = split.payableValue;
        }
        if (metricType === 'manual' ||
            metricType === 'channel_activity' ||
            metricType === 'return_ratio') {
            actionValue = actualValue;
        }
        let match = (0, incentive_calc_1.matchIncentiveSlab)(plan.slabs, actualValue, direction, plan.prorataAboveTop);
        if (returnRatioNoVolume) {
            match = { slab: null, incentiveBdt: 0, prorataApplied: false };
        }
        // Personal return-ratio quality gate (PDF) — applies to order-like metrics.
        let returnCapped = false;
        if (metricType !== 'return_ratio' &&
            metricType !== 'manual' &&
            metricType !== 'survey_count' &&
            metricType !== 'channel_activity' &&
            config.maxAgentReturnRatioPct != null) {
            const deliveredStatuses = (0, incentive_calc_1.statusListOrDefault)(config.deliveredStatuses, [
                'delivered',
                'completed',
                'hand_delivery_completed',
            ]);
            const returnedStatuses = (0, incentive_calc_1.statusListOrDefault)(config.returnedStatuses, [
                'returned',
                'pending_return',
            ]);
            let delivered = 0;
            let returned = 0;
            for (const o of orders) {
                const st = o.status.toLowerCase();
                if (deliveredStatuses.includes(st))
                    delivered += 1;
                if (returnedStatuses.includes(st))
                    returned += 1;
            }
            const returnRatioPct = (0, incentive_calc_1.computeReturnRatioPct)({ delivered, returned });
            const capped = (0, incentive_calc_1.applyReturnRatioCap)({
                incentiveBdt: match.incentiveBdt,
                returnRatioPct,
                maxAgentReturnRatioPct: config.maxAgentReturnRatioPct,
            });
            if (capped.capped) {
                returnCapped = true;
                match = { ...match, incentiveBdt: 0 };
                notes = [
                    notes,
                    `Return ratio ${returnRatioPct}% exceeds plan max ${config.maxAgentReturnRatioPct}% — incentive zeroed`,
                ]
                    .filter(Boolean)
                    .join('. ');
            }
        }
        const entryTarget = direction === 'higher' && plan.slabs.length
            ? Math.min(...plan.slabs.map((slab) => slab.monthlyTarget))
            : null;
        const manualMissing = metricType === 'manual' && manualActual === undefined;
        const missed = returnRatioNoVolume ||
            (0, incentive_calc_1.evaluateMiss)(direction, actualValue, plan.slabs);
        const dailyAverage = workingDaysInMonth > 0 && direction === 'higher'
            ? Math.round((actualValue / workingDaysInMonth) * 100) / 100
            : null;
        const belowDailyEntry = config.entryDailyTarget != null &&
            dailyAverage != null &&
            dailyAverage < config.entryDailyTarget;
        const warning = returnCapped
            ? 'above_return_cap'
            : returnRatioNoVolume
                ? 'below_target'
                : manualMissing
                    ? 'manual_missing'
                    : belowDailyEntry
                        ? 'below_daily_entry'
                        : missed
                            ? direction === 'higher'
                                ? 'below_target'
                                : 'above_return_cap'
                            : 'none';
        return {
            assignmentId: assignment.id,
            agentName: assignment.agentName,
            userId: assignment.userId,
            planId: plan.id,
            planName: plan.name,
            teamName: plan.orgTeam?.name ?? plan.team?.name,
            orgTeamId: plan.orgTeamId ?? null,
            metricType,
            actualValue,
            actionValue,
            matchedSlabId: match.slab?.id ?? null,
            matchedSlabLabel: match.slab?.label ?? null,
            monthlyTarget: match.slab?.monthlyTarget ?? null,
            entryTarget,
            dailyTarget: this.dailyTargetFor(plan),
            dailyAverage,
            incentiveBdt: match.incentiveBdt,
            prorataApplied: match.prorataApplied,
            manualOverride: metricType === 'manual' && manualActual !== undefined,
            warning,
            notes,
        };
    }
    directionFor(metricType, config) {
        if (config.direction)
            return config.direction;
        return metricType === 'return_ratio' ? 'lower' : 'higher';
    }
    channelsForAssignment(rows, assignment) {
        const linked = rows.filter((row) => row.assignmentId === assignment.id);
        if (linked.length)
            return linked;
        const legacy = rows.filter((row) => !row.assignmentId);
        const match = (0, incentive_calc_1.pickOpsRowForAssignment)(legacy, assignment);
        if (!match)
            return [];
        const nameKey = (0, incentive_calc_1.normalizeAgentKey)(match.agentName);
        return legacy.filter((row) => (0, incentive_calc_1.normalizeAgentKey)(row.agentName) === nameKey);
    }
    // --- mappers ---
    toPlan(row) {
        return {
            id: row.id,
            teamId: row.orgTeamId ?? row.teamId,
            teamName: row.orgTeam?.name ?? row.team?.name,
            name: row.name,
            slug: row.slug,
            description: row.description ?? undefined,
            metricType: row.metricType,
            metricConfig: this.parseConfig(row.metricConfig),
            teamMonthlyTarget: row.teamMonthlyTarget,
            periodType: 'monthly',
            isActive: row.isActive,
            prorataAboveTop: row.prorataAboveTop,
            sortOrder: row.sortOrder,
            slabs: row.slabs.map((s) => this.toSlab(s)),
            assignmentCount: row._count?.assignments,
        };
    }
    toSlab(row) {
        return {
            id: row.id,
            label: row.label ?? undefined,
            dailyTarget: row.dailyTarget,
            monthlyTarget: row.monthlyTarget,
            incentiveBdt: row.incentiveBdt,
            sortOrder: row.sortOrder,
        };
    }
    toAssignment(row, planName, teamName) {
        return {
            id: row.id,
            planId: row.planId,
            planName,
            teamName,
            agentName: row.agentName,
            userId: row.userId,
            shift: row.shift,
            startsOn: row.startsOn.toISOString().slice(0, 10),
            endsOn: row.endsOn ? row.endsOn.toISOString().slice(0, 10) : null,
            isActive: row.isActive,
            hrStatus: row.hrStatus,
            consecutiveMissMonths: row.consecutiveMissMonths,
        };
    }
    slabCreates(slabs) {
        return slabs.map((s, i) => ({
            label: s.label?.trim() || null,
            dailyTarget: s.dailyTarget ?? null,
            monthlyTarget: s.monthlyTarget,
            incentiveBdt: s.incentiveBdt,
            sortOrder: s.sortOrder ?? i,
        }));
    }
    parseConfig(raw) {
        if (!raw || typeof raw !== 'object')
            return {};
        const config = { ...raw };
        // Empty arrays from the plan form mean “use defaults”, not “match nothing”.
        if (config.includeStatuses && config.includeStatuses.length === 0) {
            delete config.includeStatuses;
        }
        if (config.excludeStatuses && config.excludeStatuses.length === 0) {
            delete config.excludeStatuses;
        }
        if (config.deliveredStatuses && config.deliveredStatuses.length === 0) {
            delete config.deliveredStatuses;
        }
        if (config.returnedStatuses && config.returnedStatuses.length === 0) {
            delete config.returnedStatuses;
        }
        if (config.recoveryFromStatuses && config.recoveryFromStatuses.length === 0) {
            delete config.recoveryFromStatuses;
        }
        return config;
    }
    parseSalary(raw) {
        if (!raw || typeof raw !== 'object')
            return null;
        return raw;
    }
    parseShifts(raw) {
        if (!Array.isArray(raw))
            return [];
        return raw;
    }
    toPeriod(row) {
        return {
            id: row.id,
            yearMonth: row.yearMonth,
            status: row.status,
            totalIncentiveBdt: row.totalIncentiveBdt,
            totalSpecialBonusBdt: row.totalSpecialBonusBdt,
            totalAttendanceBonusBdt: row.totalAttendanceBonusBdt,
            totalPayBdt: row.totalPayBdt,
            calculatedAt: row.calculatedAt.toISOString(),
            approvedAt: row.approvedAt?.toISOString() ?? null,
            approvedByName: row.approvedByName,
            paidAt: row.paidAt?.toISOString() ?? null,
            paidByName: row.paidByName,
            notes: row.notes,
            lines: row.lines.map((line) => ({
                id: line.id,
                assignmentId: line.assignmentId,
                agentName: line.agentName,
                planId: line.planId,
                planName: line.planName,
                teamName: line.teamName ?? undefined,
                metricType: line.metricType,
                actualValue: line.actualValue,
                incentiveBdt: line.incentiveBdt,
                specialBonusBdt: line.specialBonusBdt,
                attendanceBonusBdt: line.attendanceBonusBdt,
                totalPayBdt: line.totalPayBdt,
                matchedSlabLabel: line.matchedSlabLabel,
                warning: line.warning ??
                    undefined,
                hrStatus: line.hrStatus ??
                    undefined,
                notes: line.notes ?? undefined,
            })),
        };
    }
    async resolveViewerScope(organizationId, viewer) {
        if (!viewer || viewer.manage) {
            return {
                full: true,
                assignmentIds: new Set(),
                planIds: new Set(),
                userIds: new Set(),
                nameKeys: new Set(),
            };
        }
        const userIds = new Set([viewer.userId]);
        const nameKeys = new Set();
        const selfName = (0, incentive_calc_1.normalizeAgentKey)(viewer.name);
        if (selfName)
            nameKeys.add(selfName);
        if (viewer.systemRole === 'team_leader') {
            const me = await this.prisma.user.findFirst({
                where: { id: viewer.userId, organizationId },
                select: { teamId: true },
            });
            if (me?.teamId) {
                const mates = await this.prisma.user.findMany({
                    where: { organizationId, teamId: me.teamId, status: 'active' },
                    select: { id: true, name: true },
                });
                for (const mate of mates) {
                    userIds.add(mate.id);
                    const key = (0, incentive_calc_1.normalizeAgentKey)(mate.name);
                    if (key)
                        nameKeys.add(key);
                }
            }
        }
        const nameList = [...nameKeys];
        const assignments = await this.prisma.incentiveAssignment.findMany({
            where: {
                organizationId,
                OR: [
                    { userId: { in: [...userIds] } },
                    ...(nameList.length
                        ? nameList.map((name) => ({
                            agentName: { equals: name, mode: 'insensitive' },
                        }))
                        : []),
                ],
            },
            select: { id: true, planId: true },
        });
        return {
            full: false,
            assignmentIds: new Set(assignments.map((row) => row.id)),
            planIds: new Set(assignments.map((row) => row.planId)),
            userIds,
            nameKeys,
        };
    }
    inAssignmentScope(row, scope) {
        if (scope.full)
            return true;
        if (scope.assignmentIds.has(row.id))
            return true;
        if (row.userId && scope.userIds.has(row.userId))
            return true;
        return scope.nameKeys.has((0, incentive_calc_1.normalizeAgentKey)(row.agentName));
    }
    inLineScope(line, scope) {
        if (scope.full)
            return true;
        if (line.assignmentId && scope.assignmentIds.has(line.assignmentId)) {
            return true;
        }
        return scope.nameKeys.has((0, incentive_calc_1.normalizeAgentKey)(line.agentName));
    }
    inOpsScope(row, scope) {
        if (scope.full)
            return true;
        if (row.assignmentId && scope.assignmentIds.has(row.assignmentId)) {
            return true;
        }
        if (row.userId && scope.userIds.has(row.userId))
            return true;
        return scope.nameKeys.has((0, incentive_calc_1.normalizeAgentKey)(row.agentName));
    }
    scopePerformance(report, scope) {
        if (scope.full)
            return report;
        const lines = report.lines.filter((line) => this.inLineScope(line, scope));
        return {
            ...report,
            lines,
            totalIncentiveBdt: lines.reduce((sum, line) => sum + line.incentiveBdt, 0),
            totalSpecialBonusBdt: lines.reduce((sum, line) => sum + (line.specialBonusBdt ?? 0), 0),
            totalAttendanceBonusBdt: lines.reduce((sum, line) => sum + (line.attendanceBonusBdt ?? 0), 0),
            totalPayBdt: lines.reduce((sum, line) => sum + (line.totalPayBdt ?? 0), 0),
            warningCount: lines.filter((line) => line.warning && line.warning !== 'none').length,
            teamRollups: report.teamRollups?.filter((rollup) => lines.some((line) => line.planId === rollup.planId)),
            daily: report.daily?.filter((point) => lines.some((line) => line.assignmentId === point.assignmentId)),
        };
    }
    scopePeriod(period, scope) {
        if (scope.full)
            return period;
        const lines = period.lines.filter((line) => this.inLineScope(line, scope));
        return {
            ...period,
            lines,
            totalIncentiveBdt: lines.reduce((sum, line) => sum + line.incentiveBdt, 0),
            totalSpecialBonusBdt: lines.reduce((sum, line) => sum + (line.specialBonusBdt ?? 0), 0),
            totalAttendanceBonusBdt: lines.reduce((sum, line) => sum + (line.attendanceBonusBdt ?? 0), 0),
            totalPayBdt: lines.reduce((sum, line) => sum + (line.totalPayBdt ?? line.incentiveBdt), 0),
        };
    }
    scopeOps(ops, scope) {
        if (scope.full)
            return ops;
        return {
            ...ops,
            attendance: ops.attendance.filter((row) => this.inOpsScope(row, scope)),
            surveys: ops.surveys.filter((row) => this.inOpsScope(row, scope)),
            channels: ops.channels.filter((row) => this.inOpsScope(row, scope)),
            specialBonuses: ops.specialBonuses.filter((row) => this.inOpsScope(row, scope)),
        };
    }
    async transitionPeriod(organizationId, yearMonth, fromStatus, toStatus, user) {
        const ym = this.validateYearMonth(yearMonth);
        const existing = await this.prisma.incentivePeriodRun.findUnique({
            where: { organizationId_yearMonth: { organizationId, yearMonth: ym } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Incentive period not found');
        if (existing.status !== fromStatus) {
            throw new common_1.ConflictException(`Only ${fromStatus} incentive periods can be marked ${toStatus}`);
        }
        const actorName = user.name?.trim() || user.email;
        await this.prisma.incentivePeriodRun.update({
            where: { id: existing.id },
            data: toStatus === 'approved'
                ? {
                    status: 'approved',
                    approvedAt: new Date(),
                    approvedByUserId: user.userId,
                    approvedByName: actorName,
                }
                : {
                    status: 'paid',
                    paidAt: new Date(),
                    paidByUserId: user.userId,
                    paidByName: actorName,
                },
        });
        return this.getPeriod(organizationId, ym);
    }
    slugify(value) {
        return value
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 64);
    }
    async allocatePlanSlug(organizationId, preferred) {
        const base = this.slugify(preferred) || 'plan';
        for (let i = 0; i < 25; i += 1) {
            const slug = i === 0 ? base : this.slugify(`${base}-${i + 1}`).slice(0, 64);
            const taken = await this.prisma.incentivePlan.findUnique({
                where: { organizationId_slug: { organizationId, slug } },
                select: { id: true },
            });
            if (!taken)
                return slug;
        }
        return this.slugify(`${base}-${Date.now()}`).slice(0, 64);
    }
    parseDate(value) {
        if (!value)
            return null;
        const d = new Date(`${value}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime()))
            throw new common_1.BadRequestException(`Invalid date: ${value}`);
        return d;
    }
    startOfMonth(d) {
        return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    }
    validateYearMonth(value) {
        const ym = value.trim();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) {
            throw new common_1.BadRequestException('yearMonth must be YYYY-MM');
        }
        return ym;
    }
    periodBounds(yearMonth) {
        const [year, month] = yearMonth.split('-').map(Number);
        return {
            start: new Date(Date.UTC(year, month - 1, 1)),
            end: new Date(Date.UTC(year, month, 0, 23, 59, 59, 999)),
        };
    }
    offsetYearMonth(yearMonth, offset) {
        const [year, month] = yearMonth.split('-').map(Number);
        const date = new Date(Date.UTC(year, month - 1 + offset, 1));
        return this.toYearMonth(date);
    }
    toYearMonth(date) {
        return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    }
    assignmentActiveInMonth(assignment, yearMonth) {
        const { start, end } = this.periodBounds(yearMonth);
        return (assignment.startsOn <= end &&
            (!assignment.endsOn || assignment.endsOn >= start));
    }
    attendanceEligible(row) {
        return (row.presentDays >= row.workingDays &&
            row.lateCount === 0 &&
            row.earlyLeaveCount === 0 &&
            row.unapprovedAbsence === 0);
    }
    weekdaysInMonth(monthStart) {
        const year = monthStart.getUTCFullYear();
        const month = monthStart.getUTCMonth();
        const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        let weekdays = 0;
        for (let day = 1; day <= days; day += 1) {
            const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
            if (weekday !== 0 && weekday !== 6)
                weekdays += 1;
        }
        return weekdays;
    }
    weekdaysBetween(start, end) {
        let weekdays = 0;
        for (const date of this.eachUtcDate(start, end)) {
            const weekday = this.parseDate(date).getUTCDay();
            if (weekday !== 0 && weekday !== 6)
                weekdays += 1;
        }
        return weekdays;
    }
    resolvePerformanceWindow(yearMonth, range) {
        const month = this.periodBounds(yearMonth);
        if (!range?.from && !range?.to)
            return month;
        if (!range.from || !range.to) {
            throw new common_1.BadRequestException('from and to dates are required together');
        }
        const start = this.parseDate(range.from);
        const end = this.endOfIsoDate(range.to);
        if (!start || Number.isNaN(end.getTime())) {
            throw new common_1.BadRequestException('from and to must be YYYY-MM-DD');
        }
        if (end < start) {
            throw new common_1.BadRequestException('to must be on or after from');
        }
        const days = this.eachUtcDate(start, end).length;
        if (days > 93) {
            throw new common_1.BadRequestException('Date range cannot exceed 93 days');
        }
        return { start, end };
    }
    eachUtcDate(start, end) {
        const dates = [];
        const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
        const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
        while (cursor.getTime() <= last.getTime()) {
            dates.push(cursor.toISOString().slice(0, 10));
            cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
        return dates;
    }
    endOfIsoDate(value) {
        const start = this.parseDate(value);
        if (!start)
            throw new common_1.BadRequestException(`Invalid date: ${value}`);
        return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 23, 59, 59, 999));
    }
    hrStatusForMisses(consecutiveMissMonths) {
        if (consecutiveMissMonths >= 3)
            return 'terminated';
        if (consecutiveMissMonths === 2)
            return 'final_warning';
        if (consecutiveMissMonths === 1)
            return 'warning';
        return 'active';
    }
    async assertNoOverlappingAssignment(organizationId, candidate, excludeId) {
        if (!candidate.isActive)
            return;
        if (candidate.endsOn && candidate.endsOn < candidate.startsOn) {
            throw new common_1.BadRequestException('Assignment end date cannot be before start date');
        }
        const overlap = await this.prisma.incentiveAssignment.findFirst({
            where: {
                organizationId,
                planId: candidate.planId,
                agentName: { equals: candidate.agentName, mode: 'insensitive' },
                isActive: true,
                ...(excludeId ? { id: { not: excludeId } } : {}),
                startsOn: candidate.endsOn ? { lte: candidate.endsOn } : undefined,
                OR: [{ endsOn: null }, { endsOn: { gte: candidate.startsOn } }],
            },
            select: { id: true },
        });
        if (overlap) {
            throw new common_1.ConflictException('An overlapping active assignment already exists for this agent and plan');
        }
    }
    async loadHubTeams(organizationId) {
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
            include: {
                members: { select: { id: true } },
            },
        });
        const plans = await this.prisma.incentivePlan.findMany({
            where: { organizationId, orgTeamId: { not: null }, isActive: true },
            select: { id: true, orgTeamId: true, metricType: true },
        });
        const plansByTeam = new Map();
        for (const plan of plans) {
            const teamId = plan.orgTeamId;
            const list = plansByTeam.get(teamId) ?? [];
            list.push({ id: plan.id, metricType: plan.metricType });
            plansByTeam.set(teamId, list);
        }
        return orgTeams.map((team, index) => {
            const memberIds = new Set(team.members.map((m) => m.id));
            memberIds.add(team.leaderUserId);
            const teamPlans = plansByTeam.get(team.id) ?? [];
            const metricTypes = [
                ...new Set(teamPlans
                    .map((plan) => plan.metricType)
                    .filter((metric) => [
                    'order_count',
                    'cross_sell_count',
                    'return_ratio',
                    'recovery_count',
                    'survey_count',
                    'channel_activity',
                    'manual',
                ].includes(metric))),
            ];
            return {
                id: team.id,
                name: team.name,
                slug: this.slugify(team.name),
                sortOrder: index,
                isActive: true,
                planCount: teamPlans.length,
                memberCount: memberIds.size,
                planId: teamPlans[0]?.id ?? null,
                hasStructure: teamPlans.length > 0,
                metricTypes,
            };
        });
    }
    matchSeedOrgTeam(orgTeams, seed) {
        const seedSlug = this.slugify(seed.slug || seed.name);
        const seedNameSlug = this.slugify(seed.name);
        return orgTeams.find((team) => {
            const teamSlug = this.slugify(team.name);
            return teamSlug === seedSlug || teamSlug === seedNameSlug;
        });
    }
    async upsertSeedSettings(organizationId) {
        const existing = await this.prisma.incentiveOrgSettings.findUnique({
            where: { organizationId },
        });
        if (existing)
            return;
        await this.prisma.incentiveOrgSettings.create({
            data: {
                organizationId,
                salaryTemplate: incentive_seed_1.LAAM_INCENTIVE_SEED.salary,
                shiftTemplates: incentive_seed_1.LAAM_INCENTIVE_SEED.shifts,
            },
        });
    }
    async attachSeedPlansToOrgTeams(organizationId, orgTeams) {
        for (const [index, seed] of incentive_seed_1.LAAM_INCENTIVE_SEED.teams.entries()) {
            if (!seed.plan)
                continue;
            const match = this.matchSeedOrgTeam(orgTeams, seed);
            if (!match)
                continue;
            const existingForTeam = await this.prisma.incentivePlan.findFirst({
                where: { organizationId, orgTeamId: match.id },
            });
            if (existingForTeam)
                continue;
            const slugTaken = await this.prisma.incentivePlan.findUnique({
                where: {
                    organizationId_slug: { organizationId, slug: seed.plan.slug },
                },
            });
            const slug = slugTaken
                ? `${seed.plan.slug}-${match.id.slice(0, 8)}`
                : seed.plan.slug;
            await this.prisma.incentivePlan.create({
                data: {
                    organizationId,
                    teamId: null,
                    orgTeamId: match.id,
                    name: seed.plan.name,
                    slug,
                    description: seed.plan.description,
                    metricType: seed.plan.metricType,
                    metricConfig: seed.plan.metricConfig,
                    teamMonthlyTarget: seed.plan.teamMonthlyTarget ?? null,
                    prorataAboveTop: seed.plan.prorataAboveTop ?? false,
                    sortOrder: index,
                    isActive: true,
                    slabs: {
                        create: seed.plan.slabs.map((slab, slabIndex) => ({
                            label: slab.label ?? null,
                            dailyTarget: 'dailyTarget' in slab ? (slab.dailyTarget ?? null) : null,
                            monthlyTarget: slab.monthlyTarget,
                            incentiveBdt: slab.incentiveBdt,
                            sortOrder: slabIndex,
                        })),
                    },
                },
            });
        }
    }
    async backfillOrgTeamLinks(organizationId) {
        const orgTeams = await this.prisma.team.findMany({
            where: { organizationId },
            select: { id: true, name: true },
        });
        if (!orgTeams.length)
            return;
        const taken = new Set((await this.prisma.incentivePlan.findMany({
            where: { organizationId, orgTeamId: { not: null } },
            select: { orgTeamId: true },
        }))
            .map((p) => p.orgTeamId)
            .filter((id) => Boolean(id)));
        const unlinked = await this.prisma.incentivePlan.findMany({
            where: { organizationId, orgTeamId: null },
            include: { team: true },
        });
        for (const plan of unlinked) {
            const seed = incentive_seed_1.LAAM_INCENTIVE_SEED.teams.find((row) => row.plan?.slug === plan.slug);
            const bySeed = seed
                ? this.matchSeedOrgTeam(orgTeams, seed)
                : undefined;
            const byLegacyName = plan.team?.name
                ? this.matchSeedOrgTeam(orgTeams, {
                    name: plan.team.name,
                    slug: this.slugify(plan.team.name),
                })
                : undefined;
            const byPlanName = this.matchSeedOrgTeam(orgTeams, {
                name: plan.name,
                slug: this.slugify(plan.name),
            });
            const match = bySeed ?? byLegacyName ?? byPlanName;
            if (!match || taken.has(match.id))
                continue;
            await this.prisma.incentivePlan.update({
                where: { id: plan.id },
                data: { orgTeamId: match.id },
            });
            taken.add(match.id);
        }
    }
    async syncOrgTeamAssignments(organizationId) {
        const plans = await this.prisma.incentivePlan.findMany({
            where: {
                organizationId,
                isActive: true,
                orgTeamId: { not: null },
            },
            select: { id: true, orgTeamId: true },
        });
        const now = new Date();
        const startsOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        const endsOnToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        for (const plan of plans) {
            const orgTeam = await this.prisma.team.findFirst({
                where: { id: plan.orgTeamId, organizationId },
                include: {
                    members: { select: { id: true, name: true } },
                    leader: { select: { id: true, name: true } },
                },
            });
            if (!orgTeam)
                continue;
            const users = new Map();
            users.set(orgTeam.leader.id, {
                id: orgTeam.leader.id,
                name: orgTeam.leader.name,
            });
            for (const member of orgTeam.members) {
                users.set(member.id, { id: member.id, name: member.name });
            }
            const existing = await this.prisma.incentiveAssignment.findMany({
                where: { organizationId, planId: plan.id },
                orderBy: [{ startsOn: 'desc' }, { createdAt: 'desc' }],
            });
            const byUserId = new Map();
            for (const row of existing) {
                if (!row.userId)
                    continue;
                const prev = byUserId.get(row.userId);
                if (!prev) {
                    byUserId.set(row.userId, row);
                    continue;
                }
                // Prefer active stint over ended history (rows are newest-first).
                if (row.isActive && !prev.isActive) {
                    byUserId.set(row.userId, row);
                }
            }
            for (const user of users.values()) {
                const current = byUserId.get(user.id);
                if (current) {
                    // Never revive HR-terminated agents via roster sync.
                    if (current.hrStatus === 'terminated') {
                        if (current.agentName !== user.name) {
                            await this.prisma.incentiveAssignment.update({
                                where: { id: current.id },
                                data: { agentName: user.name },
                            });
                        }
                        continue;
                    }
                    // Re-join after leave → new stint row so month-end keeps prior team history.
                    if (!current.isActive) {
                        if (current.agentName !== user.name) {
                            await this.prisma.incentiveAssignment.update({
                                where: { id: current.id },
                                data: { agentName: user.name },
                            });
                        }
                        await this.prisma.incentiveAssignment.create({
                            data: {
                                organizationId,
                                planId: plan.id,
                                agentName: user.name,
                                userId: user.id,
                                startsOn,
                                isActive: true,
                                hrStatus: 'active',
                            },
                        });
                        continue;
                    }
                    if (current.agentName !== user.name) {
                        await this.prisma.incentiveAssignment.update({
                            where: { id: current.id },
                            data: { agentName: user.name },
                        });
                    }
                    continue;
                }
                const nameMatch = existing.find((row) => !row.userId &&
                    this.slugify(row.agentName) === this.slugify(user.name));
                if (nameMatch) {
                    if (nameMatch.hrStatus === 'terminated') {
                        await this.prisma.incentiveAssignment.update({
                            where: { id: nameMatch.id },
                            data: { userId: user.id, agentName: user.name },
                        });
                        continue;
                    }
                    if (!nameMatch.isActive) {
                        await this.prisma.incentiveAssignment.update({
                            where: { id: nameMatch.id },
                            data: { userId: user.id, agentName: user.name },
                        });
                        await this.prisma.incentiveAssignment.create({
                            data: {
                                organizationId,
                                planId: plan.id,
                                agentName: user.name,
                                userId: user.id,
                                startsOn,
                                isActive: true,
                                hrStatus: 'active',
                            },
                        });
                        continue;
                    }
                    await this.prisma.incentiveAssignment.update({
                        where: { id: nameMatch.id },
                        data: { userId: user.id, agentName: user.name },
                    });
                    continue;
                }
                await this.prisma.incentiveAssignment.create({
                    data: {
                        organizationId,
                        planId: plan.id,
                        agentName: user.name,
                        userId: user.id,
                        startsOn,
                        isActive: true,
                        hrStatus: 'active',
                    },
                });
            }
            for (const row of existing) {
                if (row.userId && !users.has(row.userId) && row.isActive) {
                    await this.prisma.incentiveAssignment.update({
                        where: { id: row.id },
                        data: {
                            isActive: false,
                            endsOn: endsOnToday,
                        },
                    });
                }
            }
        }
    }
    async requireOrgTeam(organizationId, id) {
        const row = await this.prisma.team.findFirst({
            where: { id, organizationId },
        });
        if (!row) {
            throw new common_1.NotFoundException('Team not found. Create it on the Users page.');
        }
        return row;
    }
    async requirePlan(organizationId, id) {
        const row = await this.prisma.incentivePlan.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Incentive plan not found');
        return row;
    }
    async assertTeamMetricFree(organizationId, orgTeamId, metricType, excludePlanId) {
        const existing = await this.prisma.incentivePlan.findFirst({
            where: {
                organizationId,
                orgTeamId,
                metricType,
                isActive: true,
                ...(excludePlanId ? { id: { not: excludePlanId } } : {}),
            },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.ConflictException('This team already has a KPI structure for that metric. Edit it instead.');
        }
    }
    async requireAssignment(organizationId, id) {
        const row = await this.prisma.incentiveAssignment.findFirst({
            where: { id, organizationId },
        });
        if (!row)
            throw new common_1.NotFoundException('Assignment not found');
        return row;
    }
    rethrowUnique(e, message) {
        if (e &&
            typeof e === 'object' &&
            'code' in e &&
            e.code === 'P2002') {
            const target = e.meta?.target ?? [];
            if (target.includes('orgTeamId')) {
                throw new common_1.ConflictException('This team already has a KPI plan. That database limit is removed in a later migration — apply it, or edit the existing plan.');
            }
            throw new common_1.ConflictException(message);
        }
        throw e;
    }
};
exports.IncentiveService = IncentiveService;
exports.IncentiveService = IncentiveService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], IncentiveService);
