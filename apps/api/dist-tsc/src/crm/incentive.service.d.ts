import type { CreateIncentiveSpecialBonusPayload, UpdateIncentiveSpecialBonusPayload, CreateIncentiveAssignmentPayload, CreateIncentivePlanPayload, CreateIncentiveTeamPayload, IncentiveAssignment, IncentiveOpsMonth, IncentiveOverview, IncentivePerformanceReport, IncentivePeriodRun, IncentivePlan, IncentiveSalaryTemplate, IncentiveShiftTemplate, IncentiveTeam, UpdateIncentiveAssignmentPayload, UpdateIncentivePlanPayload, UpdateIncentiveTeamPayload, UpsertIncentiveAttendancePayload, UpsertIncentiveChannelPayload, UpsertIncentiveManualActualPayload, UpsertIncentiveSalaryPayload, UpsertIncentiveSurveyPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
export type IncentiveViewer = {
    userId: string;
    name?: string | null;
    systemRole?: string;
    manage: boolean;
};
export declare class IncentiveService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    overview(organizationId: string, viewer?: IncentiveViewer): Promise<IncentiveOverview>;
    listTeams(organizationId: string): Promise<IncentiveTeam[]>;
    createTeam(_organizationId: string, _payload: CreateIncentiveTeamPayload): Promise<IncentiveTeam>;
    updateTeam(_organizationId: string, _id: string, _payload: UpdateIncentiveTeamPayload): Promise<IncentiveTeam>;
    deleteTeam(_organizationId: string, _id: string): Promise<void>;
    listPlans(organizationId: string): Promise<IncentivePlan[]>;
    createPlan(organizationId: string, payload: CreateIncentivePlanPayload): Promise<IncentivePlan>;
    updatePlan(organizationId: string, id: string, payload: UpdateIncentivePlanPayload): Promise<IncentivePlan>;
    deletePlan(organizationId: string, id: string): Promise<void>;
    listAssignments(organizationId: string, viewer?: IncentiveViewer): Promise<IncentiveAssignment[]>;
    createAssignment(organizationId: string, payload: CreateIncentiveAssignmentPayload): Promise<IncentiveAssignment>;
    updateAssignment(organizationId: string, id: string, payload: UpdateIncentiveAssignmentPayload): Promise<IncentiveAssignment>;
    deleteAssignment(organizationId: string, id: string): Promise<void>;
    upsertSalary(organizationId: string, payload: UpsertIncentiveSalaryPayload): Promise<IncentiveSalaryTemplate>;
    upsertShifts(organizationId: string, shifts: IncentiveShiftTemplate[]): Promise<IncentiveShiftTemplate[]>;
    upsertManualActual(organizationId: string, payload: UpsertIncentiveManualActualPayload, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        updatedAt: Date;
        note: string | null;
        yearMonth: string;
        updatedByUserId: string | null;
        assignmentId: string;
        actualValue: number;
        updatedByName: string | null;
    }>;
    getOps(organizationId: string, yearMonth: string, viewer?: IncentiveViewer): Promise<IncentiveOpsMonth>;
    upsertAttendance(organizationId: string, payload: UpsertIncentiveAttendancePayload): Promise<{
        fullAttendance: boolean;
        attendanceBonusEligible: boolean;
        id: string;
        createdAt: Date;
        organizationId: string;
        userId: string | null;
        updatedAt: Date;
        note: string | null;
        presentDays: number;
        workingDays: number;
        lateCount: number;
        earlyLeaveCount: number;
        agentName: string;
        yearMonth: string;
        unapprovedAbsence: number;
    }>;
    upsertSurvey(organizationId: string, payload: UpsertIncentiveSurveyPayload): Promise<{
        id: string;
        organizationId: string;
        updatedAt: Date;
        note: string | null;
        agentName: string;
        yearMonth: string;
        assignmentId: string | null;
        surveyCount: number;
        recordedAt: Date;
    }>;
    upsertChannel(organizationId: string, payload: UpsertIncentiveChannelPayload): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        updatedAt: Date;
        note: string | null;
        agentName: string;
        yearMonth: string;
        channel: string;
        assignmentId: string | null;
        activityCount: number;
    }>;
    createSpecialBonus(organizationId: string, payload: CreateIncentiveSpecialBonusPayload, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        createdByName: string | null;
        createdByUserId: string | null;
        reason: string;
        amountBdt: number;
        agentName: string;
        yearMonth: string;
        assignmentId: string | null;
    }>;
    deleteSpecialBonus(organizationId: string, id: string): Promise<void>;
    updateSpecialBonus(organizationId: string, id: string, payload: UpdateIncentiveSpecialBonusPayload): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        createdByName: string | null;
        createdByUserId: string | null;
        reason: string;
        amountBdt: number;
        agentName: string;
        yearMonth: string;
        assignmentId: string | null;
    }>;
    /** Attach PDF KPI structure to matching Users-page teams. Does not create teams. */
    seedDefaults(organizationId: string): Promise<IncentiveOverview>;
    /** Add missing PDF structures for Users teams that still have none. */
    syncMissingSeed(organizationId: string): Promise<IncentiveOverview>;
    performance(organizationId: string, yearMonth: string, viewer?: IncentiveViewer, range?: {
        from?: string;
        to?: string;
    }): Promise<IncentivePerformanceReport>;
    listPeriods(organizationId: string, viewer?: IncentiveViewer): Promise<IncentivePeriodRun[]>;
    getPeriod(organizationId: string, yearMonth: string, viewer?: IncentiveViewer): Promise<IncentivePeriodRun>;
    generatePeriod(organizationId: string, yearMonth: string, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<IncentivePeriodRun>;
    approvePeriod(organizationId: string, yearMonth: string, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<IncentivePeriodRun>;
    markPeriodPaid(organizationId: string, yearMonth: string, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<IncentivePeriodRun>;
    lockMonth(organizationId: string, yearMonth: string, user: {
        userId: string;
        name?: string;
        email: string;
    }): Promise<IncentivePeriodRun>;
    unlockMonth(organizationId: string, yearMonth: string): Promise<IncentivePeriodRun>;
    /**
     * Agent / TL dashboard: live incentive summary for the signed-in user.
     */
    mySummary(organizationId: string, actor: {
        userId: string;
        name?: string | null;
    }, yearMonth?: string): Promise<{
        totalEarned: number;
        periodLabel: string;
        breakdown: Array<{
            id: string;
            label: string;
            amount: number;
        }>;
        nextPayoutDate: string;
        history: Array<{
            id: string;
            date: string;
            description: string;
            type: string;
            amount: number;
        }>;
    }>;
    myKpi(organizationId: string, actor: {
        userId: string;
        name?: string | null;
    }, yearMonth?: string): Promise<{
        hasPlan: boolean;
        yearMonth: string;
        planName: string | null;
        metricType: string | null;
        actualValue: number;
        actionValue?: number;
        payableValue?: number;
        rank?: number | null;
        teamSize?: number;
        monthlyTarget: number | null;
        incentiveBdt: number;
        nextSlabLabel: string | null;
        nextSlabTarget: number | null;
        remainingToNext: number | null;
        nextPayoutDate: string;
        slabs: Array<{
            id: string;
            label: string;
            monthlyTarget: number;
            incentiveBdt: number;
            reached: boolean;
            isCurrent: boolean;
            isNext: boolean;
        }>;
    }>;
    /**
     * CRM team leaderboard by KPI payable (then incentive) for the incentive month.
     * Same rule for every team; peer set matches My KPI rank.
     * Management (`allowAnyTeam`) / multi-team leaders can pass `teamId` to switch teams.
     */
    teamKpiRank(organizationId: string, actor: {
        userId: string;
        name?: string | null;
    }, options?: {
        yearMonth?: string;
        teamId?: string;
        allowAnyTeam?: boolean;
    }): Promise<{
        teamName: string | null;
        teamSize: number;
        myRank: number | null;
        teamAveragePayable: number;
        planName: string | null;
        metricType: string | null;
        yearMonth: string;
        selectedTeamId: string | null;
        canPickTeam: boolean;
        selectableTeams: Array<{
            id: string;
            name: string;
        }>;
        rows: Array<{
            id: string;
            rank: number;
            name: string;
            actionValue: number;
            payableValue: number;
            incentiveBdt: number;
            matchedSlabLabel: string | null;
            isMe: boolean;
        }>;
    }>;
    /**
     * Management team performance: date-wise Actions + month incentive totals.
     * Same team picker rules as Team rank (`allowAnyTeam` / led teams).
     */
    teamKpiPerformance(organizationId: string, actor: {
        userId: string;
        name?: string | null;
    }, options?: {
        yearMonth?: string;
        teamId?: string;
        allowAnyTeam?: boolean;
    }): Promise<{
        teamName: string | null;
        selectedTeamId: string | null;
        canPickTeam: boolean;
        selectableTeams: Array<{
            id: string;
            name: string;
        }>;
        yearMonth: string;
        planName: string | null;
        metricType: string | null;
        agentCount: number;
        totalActions: number;
        totalPayable: number;
        totalIncentiveBdt: number;
        points: Array<{
            date: string;
            label: string;
            actions: number;
        }>;
    }>;
    exportPayrollCsv(organizationId: string, yearMonth: string): Promise<{
        filename: string;
        csv: string;
    }>;
    private currentYearMonth;
    private parseEventCredits;
    private matchesAssignmentKeys;
    private matchesOrderCredit;
    private matchesEventCredit;
    private attributionModeOf;
    private kpiEventDate;
    private ordersForAssignment;
    private ordersForAssignmentRange;
    private dailyTargetFor;
    private buildDailyPoints;
    private calcLine;
    private directionFor;
    private channelsForAssignment;
    private toPlan;
    private toSlab;
    private toAssignment;
    private slabCreates;
    private parseConfig;
    private parseSalary;
    private parseShifts;
    private toPeriod;
    private resolveViewerScope;
    private inAssignmentScope;
    private inLineScope;
    private inOpsScope;
    private scopePerformance;
    private scopePeriod;
    private scopeOps;
    private transitionPeriod;
    private slugify;
    private allocatePlanSlug;
    private parseDate;
    private startOfMonth;
    private validateYearMonth;
    private periodBounds;
    private offsetYearMonth;
    private toYearMonth;
    private assignmentActiveInMonth;
    private attendanceEligible;
    private weekdaysInMonth;
    private weekdaysBetween;
    private resolvePerformanceWindow;
    private eachUtcDate;
    private endOfIsoDate;
    private hrStatusForMisses;
    private assertNoOverlappingAssignment;
    private loadHubTeams;
    private matchSeedOrgTeam;
    private upsertSeedSettings;
    private attachSeedPlansToOrgTeams;
    private backfillOrgTeamLinks;
    private syncOrgTeamAssignments;
    private requireOrgTeam;
    private requirePlan;
    private assertTeamMetricFree;
    private requireAssignment;
    private rethrowUnique;
}
//# sourceMappingURL=incentive.service.d.ts.map