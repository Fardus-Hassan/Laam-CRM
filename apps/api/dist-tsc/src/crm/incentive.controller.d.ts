import type { IncentiveMetricType } from '@laam/types';
import { type AuthUserPayload } from '../common/decorators';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { IncentiveService } from './incentive.service';
declare const HR_STATUSES: readonly ["active", "warning", "final_warning", "terminated"];
declare const INCENTIVE_CHANNELS: readonly ["call", "facebook_comment", "messenger", "whatsapp"];
declare class SlabDto {
    label?: string | null;
    dailyTarget?: number | null;
    monthlyTarget: number;
    incentiveBdt: number;
    sortOrder?: number;
}
declare class CreateTeamDto {
    name: string;
    slug?: string;
    description?: string | null;
    sortOrder?: number;
    isActive?: boolean;
}
declare class UpdateTeamDto {
    name?: string;
    slug?: string;
    description?: string | null;
    sortOrder?: number;
    isActive?: boolean;
}
declare class CreatePlanDto {
    name: string;
    slug?: string;
    teamId?: string | null;
    description?: string | null;
    metricType: IncentiveMetricType;
    metricConfig?: Record<string, unknown> | null;
    teamMonthlyTarget?: number | null;
    isActive?: boolean;
    prorataAboveTop?: boolean;
    sortOrder?: number;
    slabs?: SlabDto[];
}
declare class UpdatePlanDto {
    name?: string;
    slug?: string;
    teamId?: string | null;
    description?: string | null;
    metricType?: IncentiveMetricType;
    metricConfig?: Record<string, unknown> | null;
    teamMonthlyTarget?: number | null;
    isActive?: boolean;
    prorataAboveTop?: boolean;
    sortOrder?: number;
    slabs?: SlabDto[];
}
declare class CreateAssignmentDto {
    planId: string;
    agentName: string;
    userId?: string | null;
    shift?: string | null;
    startsOn?: string;
    endsOn?: string | null;
    isActive?: boolean;
    hrStatus?: (typeof HR_STATUSES)[number];
}
declare class UpdateAssignmentDto {
    planId?: string;
    agentName?: string;
    userId?: string | null;
    shift?: string | null;
    startsOn?: string;
    endsOn?: string | null;
    isActive?: boolean;
    hrStatus?: (typeof HR_STATUSES)[number];
    consecutiveMissMonths?: number;
}
declare class SalaryDto {
    basicBdt: number;
    houseRentBdt: number;
    medicalBdt: number;
    conveyanceBdt: number;
    grossBdt: number;
    attendanceBonusBdt: number;
    lunchBdt: number;
    totalBdt: number;
    notes?: string;
    expectedWorkingDays?: number;
    payoutDay?: number;
}
declare class ShiftTemplateDto {
    id: string;
    name: string;
    startTime: string;
    endTime: string;
    reportingTime?: string;
    notes?: string;
}
declare class ShiftsDto {
    shifts: ShiftTemplateDto[];
}
declare class ManualActualDto {
    assignmentId: string;
    yearMonth: string;
    actualValue: number;
    note?: string | null;
}
declare class AttendanceDto {
    agentName: string;
    userId?: string | null;
    yearMonth: string;
    presentDays: number;
    workingDays: number;
    lateCount?: number;
    earlyLeaveCount?: number;
    unapprovedAbsence?: number;
    note?: string | null;
}
declare class SurveyDto {
    agentName: string;
    assignmentId?: string | null;
    yearMonth: string;
    surveyCount: number;
    note?: string | null;
}
declare class ChannelDto {
    agentName: string;
    assignmentId?: string | null;
    yearMonth: string;
    channel: (typeof INCENTIVE_CHANNELS)[number];
    activityCount: number;
    note?: string | null;
}
declare class SpecialBonusDto {
    yearMonth: string;
    agentName: string;
    assignmentId?: string | null;
    amountBdt: number;
    reason: string;
}
declare class UpdateSpecialBonusDto {
    amountBdt: number;
    reason: string;
}
export declare class IncentiveController {
    private readonly incentive;
    private readonly permissions;
    constructor(incentive: IncentiveService, permissions: PermissionResolverService);
    private viewer;
    overview(user: AuthUserPayload): Promise<{
        teams: {
            id: string;
            name: string;
            slug: string;
            sortOrder: number;
            isActive: boolean;
            description?: string | undefined;
            planCount?: number | undefined;
            memberCount?: number | undefined;
            planId?: string | null | undefined;
            hasStructure?: boolean | undefined;
            metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
        }[];
        plans: {
            id: string;
            name: string;
            slug: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            periodType: "monthly";
            isActive: boolean;
            prorataAboveTop: boolean;
            sortOrder: number;
            slabs: {
                id: string;
                monthlyTarget: number;
                incentiveBdt: number;
                sortOrder: number;
                label?: string | undefined;
                dailyTarget?: number | null | undefined;
            }[];
            teamId?: string | null | undefined;
            teamName?: string | undefined;
            description?: string | undefined;
            metricConfig?: {
                includeStatuses?: string[] | undefined;
                excludeStatuses?: string[] | undefined;
                minItems?: number | undefined;
                orderTags?: string[] | undefined;
                direction?: "higher" | "lower" | undefined;
                deliveredStatuses?: string[] | undefined;
                returnedStatuses?: string[] | undefined;
                maxAgentReturnRatioPct?: number | undefined;
                entryDailyTarget?: number | undefined;
                channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
                recoveryFromStatuses?: string[] | undefined;
                attributionMode?: "assignee" | "actor" | undefined;
            } | undefined;
            teamMonthlyTarget?: number | null | undefined;
            assignmentCount?: number | undefined;
        }[];
        assignments: {
            id: string;
            planId: string;
            agentName: string;
            startsOn: string;
            isActive: boolean;
            planName?: string | undefined;
            teamName?: string | undefined;
            userId?: string | null | undefined;
            shift?: string | null | undefined;
            endsOn?: string | null | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            consecutiveMissMonths?: number | undefined;
        }[];
        teamCount: number;
        planCount: number;
        assignmentCount: number;
        salaryTemplate?: {
            basicBdt: number;
            houseRentBdt: number;
            medicalBdt: number;
            conveyanceBdt: number;
            grossBdt: number;
            attendanceBonusBdt: number;
            lunchBdt: number;
            totalBdt: number;
            expectedWorkingDays?: number | undefined;
            payoutDay?: number | undefined;
            notes?: string | undefined;
        } | null | undefined;
        shiftTemplates?: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            reportingTime?: string | undefined;
            notes?: string | undefined;
        }[] | undefined;
    }>;
    performance(user: AuthUserPayload, yearMonth?: string, from?: string, to?: string): Promise<{
        yearMonth: string;
        periodStart: string;
        periodEnd: string;
        lines: {
            assignmentId: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            userId?: string | null | undefined;
            teamName?: string | undefined;
            orgTeamId?: string | null | undefined;
            actionValue?: number | undefined;
            rangeActualValue?: number | null | undefined;
            matchedSlabId?: string | null | undefined;
            matchedSlabLabel?: string | null | undefined;
            monthlyTarget?: number | null | undefined;
            entryTarget?: number | null | undefined;
            dailyTarget?: number | null | undefined;
            dailyAverage?: number | null | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            prorataApplied?: boolean | undefined;
            manualOverride?: boolean | undefined;
            consecutiveMissMonths?: number | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            attendanceBonusEligible?: boolean | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            notes?: string | undefined;
        }[];
        totalIncentiveBdt: number;
        workingDaysInMonth?: number | undefined;
        daily?: {
            date: string;
            assignmentId: string;
            agentName: string;
            planId: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            userId?: string | null | undefined;
            teamName?: string | undefined;
            orgTeamId?: string | null | undefined;
            actionValue?: number | undefined;
            dailyTarget?: number | null | undefined;
        }[] | undefined;
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        warningCount?: number | undefined;
        teamRollups?: {
            planId: string;
            planName: string;
            actualTotal: number;
            teamName?: string | undefined;
            orgTeamId?: string | null | undefined;
            teamMonthlyTarget?: number | null | undefined;
            actionTotal?: number | undefined;
            met?: boolean | undefined;
        }[] | undefined;
        periodStatus?: "paid" | "approved" | "live" | "draft" | undefined;
    }>;
    mySummary(user: AuthUserPayload, yearMonth?: string): Promise<{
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
    exportPayroll(user: AuthUserPayload, yearMonth: string): Promise<{
        filename: string;
        csv: string;
    }>;
    getOps(user: AuthUserPayload, yearMonth?: string): Promise<{
        yearMonth: string;
        attendance: {
            id: string;
            agentName: string;
            yearMonth: string;
            presentDays: number;
            workingDays: number;
            lateCount: number;
            earlyLeaveCount: number;
            unapprovedAbsence: number;
            fullAttendance: boolean;
            attendanceBonusEligible: boolean;
            userId?: string | null | undefined;
            note?: string | null | undefined;
        }[];
        surveys: {
            id: string;
            agentName: string;
            yearMonth: string;
            surveyCount: number;
            recordedAt: string;
            assignmentId?: string | null | undefined;
            note?: string | null | undefined;
        }[];
        channels: {
            id: string;
            agentName: string;
            yearMonth: string;
            channel: "call" | "whatsapp" | "facebook_comment" | "messenger";
            activityCount: number;
            assignmentId?: string | null | undefined;
            note?: string | null | undefined;
        }[];
        specialBonuses: {
            id: string;
            yearMonth: string;
            agentName: string;
            amountBdt: number;
            reason: string;
            createdAt: string;
            assignmentId?: string | null | undefined;
            createdByName?: string | undefined;
        }[];
    }>;
    upsertAttendance(user: AuthUserPayload, body: AttendanceDto): Promise<{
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
    patchAttendance(user: AuthUserPayload, body: AttendanceDto): Promise<{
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
    upsertSurvey(user: AuthUserPayload, body: SurveyDto): Promise<{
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
    patchSurvey(user: AuthUserPayload, body: SurveyDto): Promise<{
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
    upsertChannel(user: AuthUserPayload, body: ChannelDto): Promise<{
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
    patchChannel(user: AuthUserPayload, body: ChannelDto): Promise<{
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
    createSpecialBonus(user: AuthUserPayload, body: SpecialBonusDto): Promise<{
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
    updateSpecialBonus(user: AuthUserPayload, id: string, body: UpdateSpecialBonusDto): Promise<{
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
    deleteSpecialBonus(user: AuthUserPayload, id: string): Promise<void>;
    listPeriods(user: AuthUserPayload): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }[]>;
    getPeriod(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    generatePeriod(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    approvePeriod(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    lockMonth(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    unlockMonth(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    markPeriodPaid(user: AuthUserPayload, yearMonth: string): Promise<{
        id: string;
        yearMonth: string;
        status: "paid" | "approved" | "draft";
        totalIncentiveBdt: number;
        calculatedAt: string;
        lines: {
            id: string;
            agentName: string;
            planId: string;
            planName: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            actualValue: number;
            incentiveBdt: number;
            assignmentId?: string | null | undefined;
            teamName?: string | undefined;
            specialBonusBdt?: number | undefined;
            attendanceBonusBdt?: number | undefined;
            totalPayBdt?: number | undefined;
            matchedSlabLabel?: string | null | undefined;
            warning?: "none" | "final_warning" | "terminated" | "below_target" | "below_daily_entry" | "above_return_cap" | "manual_missing" | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            notes?: string | undefined;
        }[];
        totalSpecialBonusBdt?: number | undefined;
        totalAttendanceBonusBdt?: number | undefined;
        totalPayBdt?: number | undefined;
        approvedAt?: string | null | undefined;
        approvedByName?: string | null | undefined;
        paidAt?: string | null | undefined;
        paidByName?: string | null | undefined;
        notes?: string | null | undefined;
    }>;
    seedDefaults(user: AuthUserPayload): Promise<{
        teams: {
            id: string;
            name: string;
            slug: string;
            sortOrder: number;
            isActive: boolean;
            description?: string | undefined;
            planCount?: number | undefined;
            memberCount?: number | undefined;
            planId?: string | null | undefined;
            hasStructure?: boolean | undefined;
            metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
        }[];
        plans: {
            id: string;
            name: string;
            slug: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            periodType: "monthly";
            isActive: boolean;
            prorataAboveTop: boolean;
            sortOrder: number;
            slabs: {
                id: string;
                monthlyTarget: number;
                incentiveBdt: number;
                sortOrder: number;
                label?: string | undefined;
                dailyTarget?: number | null | undefined;
            }[];
            teamId?: string | null | undefined;
            teamName?: string | undefined;
            description?: string | undefined;
            metricConfig?: {
                includeStatuses?: string[] | undefined;
                excludeStatuses?: string[] | undefined;
                minItems?: number | undefined;
                orderTags?: string[] | undefined;
                direction?: "higher" | "lower" | undefined;
                deliveredStatuses?: string[] | undefined;
                returnedStatuses?: string[] | undefined;
                maxAgentReturnRatioPct?: number | undefined;
                entryDailyTarget?: number | undefined;
                channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
                recoveryFromStatuses?: string[] | undefined;
                attributionMode?: "assignee" | "actor" | undefined;
            } | undefined;
            teamMonthlyTarget?: number | null | undefined;
            assignmentCount?: number | undefined;
        }[];
        assignments: {
            id: string;
            planId: string;
            agentName: string;
            startsOn: string;
            isActive: boolean;
            planName?: string | undefined;
            teamName?: string | undefined;
            userId?: string | null | undefined;
            shift?: string | null | undefined;
            endsOn?: string | null | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            consecutiveMissMonths?: number | undefined;
        }[];
        teamCount: number;
        planCount: number;
        assignmentCount: number;
        salaryTemplate?: {
            basicBdt: number;
            houseRentBdt: number;
            medicalBdt: number;
            conveyanceBdt: number;
            grossBdt: number;
            attendanceBonusBdt: number;
            lunchBdt: number;
            totalBdt: number;
            expectedWorkingDays?: number | undefined;
            payoutDay?: number | undefined;
            notes?: string | undefined;
        } | null | undefined;
        shiftTemplates?: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            reportingTime?: string | undefined;
            notes?: string | undefined;
        }[] | undefined;
    }>;
    syncMissingSeed(user: AuthUserPayload): Promise<{
        teams: {
            id: string;
            name: string;
            slug: string;
            sortOrder: number;
            isActive: boolean;
            description?: string | undefined;
            planCount?: number | undefined;
            memberCount?: number | undefined;
            planId?: string | null | undefined;
            hasStructure?: boolean | undefined;
            metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
        }[];
        plans: {
            id: string;
            name: string;
            slug: string;
            metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
            periodType: "monthly";
            isActive: boolean;
            prorataAboveTop: boolean;
            sortOrder: number;
            slabs: {
                id: string;
                monthlyTarget: number;
                incentiveBdt: number;
                sortOrder: number;
                label?: string | undefined;
                dailyTarget?: number | null | undefined;
            }[];
            teamId?: string | null | undefined;
            teamName?: string | undefined;
            description?: string | undefined;
            metricConfig?: {
                includeStatuses?: string[] | undefined;
                excludeStatuses?: string[] | undefined;
                minItems?: number | undefined;
                orderTags?: string[] | undefined;
                direction?: "higher" | "lower" | undefined;
                deliveredStatuses?: string[] | undefined;
                returnedStatuses?: string[] | undefined;
                maxAgentReturnRatioPct?: number | undefined;
                entryDailyTarget?: number | undefined;
                channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
                recoveryFromStatuses?: string[] | undefined;
                attributionMode?: "assignee" | "actor" | undefined;
            } | undefined;
            teamMonthlyTarget?: number | null | undefined;
            assignmentCount?: number | undefined;
        }[];
        assignments: {
            id: string;
            planId: string;
            agentName: string;
            startsOn: string;
            isActive: boolean;
            planName?: string | undefined;
            teamName?: string | undefined;
            userId?: string | null | undefined;
            shift?: string | null | undefined;
            endsOn?: string | null | undefined;
            hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
            consecutiveMissMonths?: number | undefined;
        }[];
        teamCount: number;
        planCount: number;
        assignmentCount: number;
        salaryTemplate?: {
            basicBdt: number;
            houseRentBdt: number;
            medicalBdt: number;
            conveyanceBdt: number;
            grossBdt: number;
            attendanceBonusBdt: number;
            lunchBdt: number;
            totalBdt: number;
            expectedWorkingDays?: number | undefined;
            payoutDay?: number | undefined;
            notes?: string | undefined;
        } | null | undefined;
        shiftTemplates?: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            reportingTime?: string | undefined;
            notes?: string | undefined;
        }[] | undefined;
    }>;
    listTeams(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        slug: string;
        sortOrder: number;
        isActive: boolean;
        description?: string | undefined;
        planCount?: number | undefined;
        memberCount?: number | undefined;
        planId?: string | null | undefined;
        hasStructure?: boolean | undefined;
        metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
    }[]>;
    createTeam(user: AuthUserPayload, body: CreateTeamDto): Promise<{
        id: string;
        name: string;
        slug: string;
        sortOrder: number;
        isActive: boolean;
        description?: string | undefined;
        planCount?: number | undefined;
        memberCount?: number | undefined;
        planId?: string | null | undefined;
        hasStructure?: boolean | undefined;
        metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
    }>;
    updateTeam(user: AuthUserPayload, id: string, body: UpdateTeamDto): Promise<{
        id: string;
        name: string;
        slug: string;
        sortOrder: number;
        isActive: boolean;
        description?: string | undefined;
        planCount?: number | undefined;
        memberCount?: number | undefined;
        planId?: string | null | undefined;
        hasStructure?: boolean | undefined;
        metricTypes?: ("manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity")[] | undefined;
    }>;
    deleteTeam(user: AuthUserPayload, id: string): Promise<void>;
    listPlans(user: AuthUserPayload): Promise<{
        id: string;
        name: string;
        slug: string;
        metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
        periodType: "monthly";
        isActive: boolean;
        prorataAboveTop: boolean;
        sortOrder: number;
        slabs: {
            id: string;
            monthlyTarget: number;
            incentiveBdt: number;
            sortOrder: number;
            label?: string | undefined;
            dailyTarget?: number | null | undefined;
        }[];
        teamId?: string | null | undefined;
        teamName?: string | undefined;
        description?: string | undefined;
        metricConfig?: {
            includeStatuses?: string[] | undefined;
            excludeStatuses?: string[] | undefined;
            minItems?: number | undefined;
            orderTags?: string[] | undefined;
            direction?: "higher" | "lower" | undefined;
            deliveredStatuses?: string[] | undefined;
            returnedStatuses?: string[] | undefined;
            maxAgentReturnRatioPct?: number | undefined;
            entryDailyTarget?: number | undefined;
            channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
            recoveryFromStatuses?: string[] | undefined;
            attributionMode?: "assignee" | "actor" | undefined;
        } | undefined;
        teamMonthlyTarget?: number | null | undefined;
        assignmentCount?: number | undefined;
    }[]>;
    createPlan(user: AuthUserPayload, body: CreatePlanDto): Promise<{
        id: string;
        name: string;
        slug: string;
        metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
        periodType: "monthly";
        isActive: boolean;
        prorataAboveTop: boolean;
        sortOrder: number;
        slabs: {
            id: string;
            monthlyTarget: number;
            incentiveBdt: number;
            sortOrder: number;
            label?: string | undefined;
            dailyTarget?: number | null | undefined;
        }[];
        teamId?: string | null | undefined;
        teamName?: string | undefined;
        description?: string | undefined;
        metricConfig?: {
            includeStatuses?: string[] | undefined;
            excludeStatuses?: string[] | undefined;
            minItems?: number | undefined;
            orderTags?: string[] | undefined;
            direction?: "higher" | "lower" | undefined;
            deliveredStatuses?: string[] | undefined;
            returnedStatuses?: string[] | undefined;
            maxAgentReturnRatioPct?: number | undefined;
            entryDailyTarget?: number | undefined;
            channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
            recoveryFromStatuses?: string[] | undefined;
            attributionMode?: "assignee" | "actor" | undefined;
        } | undefined;
        teamMonthlyTarget?: number | null | undefined;
        assignmentCount?: number | undefined;
    }>;
    updatePlan(user: AuthUserPayload, id: string, body: UpdatePlanDto): Promise<{
        id: string;
        name: string;
        slug: string;
        metricType: "manual" | "order_count" | "cross_sell_count" | "return_ratio" | "recovery_count" | "survey_count" | "channel_activity";
        periodType: "monthly";
        isActive: boolean;
        prorataAboveTop: boolean;
        sortOrder: number;
        slabs: {
            id: string;
            monthlyTarget: number;
            incentiveBdt: number;
            sortOrder: number;
            label?: string | undefined;
            dailyTarget?: number | null | undefined;
        }[];
        teamId?: string | null | undefined;
        teamName?: string | undefined;
        description?: string | undefined;
        metricConfig?: {
            includeStatuses?: string[] | undefined;
            excludeStatuses?: string[] | undefined;
            minItems?: number | undefined;
            orderTags?: string[] | undefined;
            direction?: "higher" | "lower" | undefined;
            deliveredStatuses?: string[] | undefined;
            returnedStatuses?: string[] | undefined;
            maxAgentReturnRatioPct?: number | undefined;
            entryDailyTarget?: number | undefined;
            channels?: ("call" | "whatsapp" | "facebook_comment" | "messenger")[] | undefined;
            recoveryFromStatuses?: string[] | undefined;
            attributionMode?: "assignee" | "actor" | undefined;
        } | undefined;
        teamMonthlyTarget?: number | null | undefined;
        assignmentCount?: number | undefined;
    }>;
    deletePlan(user: AuthUserPayload, id: string): Promise<void>;
    listAssignments(user: AuthUserPayload): Promise<{
        id: string;
        planId: string;
        agentName: string;
        startsOn: string;
        isActive: boolean;
        planName?: string | undefined;
        teamName?: string | undefined;
        userId?: string | null | undefined;
        shift?: string | null | undefined;
        endsOn?: string | null | undefined;
        hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
        consecutiveMissMonths?: number | undefined;
    }[]>;
    createAssignment(user: AuthUserPayload, body: CreateAssignmentDto): Promise<{
        id: string;
        planId: string;
        agentName: string;
        startsOn: string;
        isActive: boolean;
        planName?: string | undefined;
        teamName?: string | undefined;
        userId?: string | null | undefined;
        shift?: string | null | undefined;
        endsOn?: string | null | undefined;
        hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
        consecutiveMissMonths?: number | undefined;
    }>;
    updateAssignment(user: AuthUserPayload, id: string, body: UpdateAssignmentDto): Promise<{
        id: string;
        planId: string;
        agentName: string;
        startsOn: string;
        isActive: boolean;
        planName?: string | undefined;
        teamName?: string | undefined;
        userId?: string | null | undefined;
        shift?: string | null | undefined;
        endsOn?: string | null | undefined;
        hrStatus?: "active" | "warning" | "final_warning" | "terminated" | undefined;
        consecutiveMissMonths?: number | undefined;
    }>;
    deleteAssignment(user: AuthUserPayload, id: string): Promise<void>;
    upsertSalary(user: AuthUserPayload, body: SalaryDto): Promise<{
        basicBdt: number;
        houseRentBdt: number;
        medicalBdt: number;
        conveyanceBdt: number;
        grossBdt: number;
        attendanceBonusBdt: number;
        lunchBdt: number;
        totalBdt: number;
        expectedWorkingDays?: number | undefined;
        payoutDay?: number | undefined;
        notes?: string | undefined;
    }>;
    upsertShifts(user: AuthUserPayload, body: ShiftsDto): Promise<{
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        reportingTime?: string | undefined;
        notes?: string | undefined;
    }[]>;
    putManualActual(user: AuthUserPayload, body: ManualActualDto): Promise<{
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
    patchManualActual(user: AuthUserPayload, body: ManualActualDto): Promise<{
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
}
export {};
//# sourceMappingURL=incentive.controller.d.ts.map