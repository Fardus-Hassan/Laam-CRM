import type { BulkUpsertMyRosterDayPayload, BulkUpsertRosterAssignmentsPayload, CopyRosterWeekPayload, CreateShiftTemplatePayload, RosterAssignment, RosterBoard, RosterMismatchItem, RosterOnDutyItem, ShiftTemplate, UpdateShiftTemplatePayload, UpsertMyRosterDayPayload, UpsertRosterAssignmentPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { LeaveService } from './leave.service';
import { type EffectiveRosterDay } from './roster-schedule';
export type { EffectiveRosterDay } from './roster-schedule';
export declare class RosterService {
    private readonly prisma;
    private readonly leave;
    constructor(prisma: PrismaService, leave: LeaveService);
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private mapTemplate;
    private resolveHours;
    private mapAssignment;
    ensureDefaultTemplates(organizationId: string): Promise<void>;
    listTemplates(organizationId: string): Promise<ShiftTemplate[]>;
    /**
     * Template ids whose hours drive attendance on a day before today. Attendance is
     * computed live from template hours, so changing them would rewrite past days.
     */
    private templatesUsedOnPastDays;
    /**
     * Hard delete always allowed (testing / cleanup). FK is ON DELETE SET NULL:
     * roster days and employee picks lose this shift and fall back to default
     * office hours. Caller should warn in UI (type-to-confirm).
     */
    deleteTemplate(organizationId: string, id: string): Promise<{
        deleted: true;
        id: string;
        clearedRosterDays: number;
        clearedEmployeePrefs: number;
    }>;
    createTemplate(organizationId: string, payload: CreateShiftTemplatePayload): Promise<ShiftTemplate>;
    updateTemplate(organizationId: string, id: string, payload: UpdateShiftTemplatePayload): Promise<ShiftTemplate>;
    softDeactivateTemplate(organizationId: string, id: string): Promise<ShiftTemplate>;
    private assertEmployee;
    private assertTemplate;
    private normalizeUpsertInput;
    private assignmentInclude;
    upsertAssignment(organizationId: string, payload: UpsertRosterAssignmentPayload): Promise<RosterAssignment>;
    private todayYmd;
    private assertFutureAssignmentDate;
    private assertOwnAssignmentEditable;
    private normalizeMyDayInput;
    listActiveTemplates(organizationId: string): Promise<ShiftTemplate[]>;
    upsertMyDayAssignment(organizationId: string, employeeId: string, payload: UpsertMyRosterDayPayload): Promise<RosterAssignment>;
    bulkUpsertMyDayAssignments(organizationId: string, employeeId: string, payload: BulkUpsertMyRosterDayPayload): Promise<{
        upserted: number;
    }>;
    deleteMyDayAssignment(organizationId: string, employeeId: string, date: string): Promise<{
        deleted: boolean;
    }>;
    bulkUpsert(organizationId: string, payload: BulkUpsertRosterAssignmentsPayload): Promise<{
        upserted: number;
    }>;
    deleteAssignment(organizationId: string, employeeId: string, date: string): Promise<{
        deleted: boolean;
    }>;
    /** Board-style rows for employee picks, skipping plain office-hour days. */
    private preferenceAssignments;
    listAssignments(organizationId: string, options: {
        from: string;
        to: string;
        employeeId?: string;
        employeeIds?: string[];
        /** Add employee-picked shifts / off days where HR has no entry. */
        includePreferences?: boolean;
    }): Promise<RosterAssignment[]>;
    /**
     * Map empId:date → effective hours for attendance daily calc.
     * HR roster rows first; employee-picked shift / off days fill the rest.
     * Days with neither are absent from the map (office rules apply).
     */
    getEffectiveScheduleMap(organizationId: string, from: string, to: string, employeeIds?: string[]): Promise<Map<string, EffectiveRosterDay>>;
    getBoard(organizationId: string, options: {
        from: string;
        to: string;
        employeeId?: string;
        q?: string;
        page?: number;
        pageSize?: number;
    }): Promise<RosterBoard>;
    listOnDuty(organizationId: string, date?: string): Promise<RosterOnDutyItem[]>;
    listMismatches(organizationId: string, options: {
        date?: string;
        dailyRows: Array<{
            date: string;
            employeeId: string;
            employeeName: string;
            devicePin: string;
            department?: string | null;
            status: string;
            punchCount: number;
        }>;
        activeEmployeeIds: string[];
    }): Promise<RosterMismatchItem[]>;
    copyRange(organizationId: string, payload: CopyRosterWeekPayload): Promise<{
        copied: number;
    }>;
    myAssignments(organizationId: string, userId: string, from: string, to: string): Promise<RosterAssignment[]>;
}
//# sourceMappingURL=roster.service.d.ts.map