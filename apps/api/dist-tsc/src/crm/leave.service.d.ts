import type { AdjustLeaveWithoutPayPayload, AttendanceLeaveDayMeta, BulkReviewLeaveRequestsPayload, CreateLeaveRequestPayload, CreateLeaveTypePayload, CreateOrgHolidayPayload, LeaveActivity, LeaveBalance, LeaveCalendarItem, LeaveDayPart, LeaveInboxQueue, LeaveOffToday, LeaveRequest, LeaveType, OrgHoliday, ReviewLeaveRequestPayload, UpdateLeaveTypePayload, UpdateOrgHolidayPayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { type LeaveTypeRef } from './leave-allocations.util';
import { NotificationsService } from './notifications.service';
export declare class LeaveService {
    private readonly prisma;
    private readonly notifications;
    private readonly permissions;
    constructor(prisma: PrismaService, notifications: NotificationsService, permissions: PermissionResolverService);
    private actorCanManageLeave;
    /**
     * Usable line manager for leave routing: assigned, active CRM user,
     * not the same as the actor (self-manage → HR direct).
     */
    private resolveLeaveManagerUserId;
    /**
     * HR (`leave.manage`) sees org-wide leave data.
     * Others only see self + direct reports (attendance employees they manage).
     * Missing actor fails closed (empty scope) — never org-wide by default.
     */
    private resolveLeaveEmployeeScope;
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    private mapType;
    private normalizeDayPart;
    private mapRequest;
    private resolveReviewerSignatures;
    /** Snapshot written on LM review — used by leave PDF signature. */
    private resolveManagerSignatureSnapshot;
    private mapRequests;
    private notifyEmployeeLeaveUpdate;
    /** Prefer frozen create-time map (keeps half-day + avoids policy drift). */
    private resolveRequestDaysByYear;
    ensureDefaultTypes(organizationId: string): Promise<void>;
    ensureLwpType(organizationId: string): Promise<LeaveTypeRef>;
    /**
     * @param audience `employee` hides types with employeeVisible=false (e.g. LWP).
     */
    listTypes(organizationId: string, options?: {
        audience?: 'employee' | 'hr';
    }): Promise<LeaveType[]>;
    createType(organizationId: string, payload: CreateLeaveTypePayload, actorUserId?: string): Promise<LeaveType>;
    updateType(organizationId: string, typeId: string, payload: UpdateLeaveTypePayload, actorUserId?: string): Promise<LeaveType>;
    deleteType(organizationId: string, typeId: string, actorUserId?: string): Promise<void>;
    private actorName;
    private recordActivity;
    /** The employee's rest days (HR roster → own pick → office weekend). */
    private employeeRestDays;
    private workingDaysByYear;
    /** Dates this request actually covers. Empty selectedDates means the full from–to span. */
    private coveredDates;
    private workingDaysForRequest;
    private limitToSelected;
    private assertEnoughBalance;
    private parseWithoutPayOrThrow;
    /** Atomically reserve pending days (create). Fails if not enough available. */
    private reservePendingDays;
    /** Release pending reservation (cancel/reject) or convert on approve. */
    private adjustPendingDays;
    private applyUsedDelta;
    /**
     * Atomic status transition. Only one concurrent caller wins (updateMany count).
     * Balance mutations must run in the same transaction after this claim so a
     * failed balance check rolls the status change back.
     */
    private claimRequestStatus;
    private requestInclude;
    private loadRequestMapped;
    private holidaySet;
    ensureBalancesForEmployee(organizationId: string, employeeId: string, year: number): Promise<void>;
    /** Non-override balances follow joining-month pro-rata, not the full year up front. */
    private syncProratedBalances;
    listBalances(organizationId: string, options?: {
        employeeId?: string;
        year?: number;
        actorUserId?: string;
        q?: string;
        page?: number;
        pageSize?: number;
    }): Promise<LeaveBalance[] | {
        items: LeaveBalance[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    /**
     * Org/manager-scoped remaining leave days for KPI cards.
     * Uses SQL aggregate — never loads all balance rows into memory.
     */
    balancesSummary(organizationId: string, options?: {
        year?: number;
        actorUserId?: string;
    }): Promise<{
        year: number;
        remainingTotal: number;
        balanceRows: number;
    }>;
    listMyBalances(organizationId: string, userId: string): Promise<LeaveBalance[]>;
    getApplicationContext(organizationId: string, userId: string): Promise<{
        linked: boolean;
        today: string;
        employee: {
            id: string;
            name: string;
            employeeCode: string | null;
            department: string | null;
            designation: string | null;
            joiningDate: string | null;
            managerUserId: string | null;
            managerName: string | null;
            managerDesignation: string | null;
            managerEmployeeCode: string | null;
            emergencyContactName: string | null;
            emergencyContactPhone: string | null;
            address: string | null;
        } | null;
        lastLeaveTakenDate: string | null;
        lastLeaveAppliedAt: string | null;
        approvalRoute: 'manager_then_hr' | 'hr_direct';
        restWeekdays: number[];
    }>;
    /** Working-day count for picked dates (roster offs + org holidays). */
    previewLeaveDays(organizationId: string, actorUserId: string, payload: {
        selectedDates: string[];
        dayPart?: 'full' | 'am' | 'pm';
        employeeId?: string;
    }): Promise<{
        days: number;
        workingDates: string[];
        skippedRestDates: string[];
        skippedHolidayDates: string[];
        restWeekdays: number[];
    }>;
    createMyRequest(organizationId: string, userId: string, payload: CreateLeaveRequestPayload): Promise<LeaveRequest>;
    createRequest(organizationId: string, actorUserId: string, employeeId: string, payload: {
        leaveTypeId: string;
        fromDate: string;
        toDate: string;
        selectedDates?: string[];
        dayPart?: LeaveDayPart;
        reason: string;
        reasonKind?: 'planned' | 'unplanned';
        withoutPayDays?: number;
        handoverName?: string | null;
        handoverDesignation?: string | null;
        handoverMobile?: string | null;
        leaveAddress?: string | null;
        emergencyName?: string | null;
        emergencyRelation?: string | null;
        emergencyMobile?: string | null;
        attachmentNames?: string[];
        attachmentUrls?: string[];
    }): Promise<LeaveRequest>;
    updateMyRequest(organizationId: string, userId: string, requestId: string, payload: CreateLeaveRequestPayload): Promise<LeaveRequest>;
    updatePendingRequest(organizationId: string, actorUserId: string, requestId: string, payload: CreateLeaveRequestPayload, employeeId?: string): Promise<LeaveRequest>;
    listRequests(organizationId: string, options?: {
        status?: string;
        employeeId?: string;
        actorUserId?: string;
        /** Own/my leave list — skip manager-only inbox filter. */
        asSelf?: boolean;
        q?: string;
        page?: number;
        pageSize?: number;
        from?: string;
        to?: string;
    }): Promise<LeaveRequest[] | {
        items: LeaveRequest[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    listMyRequests(organizationId: string, userId: string, options?: {
        status?: string;
        page?: number;
        pageSize?: number;
    }): Promise<LeaveRequest[] | {
        items: LeaveRequest[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    pendingCount(organizationId: string, actorUserId?: string): Promise<number>;
    /** Compact inbox for dashboard — same ACL as pendingCount / listRequests. */
    getInboxQueue(organizationId: string, actorUserId: string): Promise<LeaveInboxQueue>;
    reviewRequest(organizationId: string, requestId: string, reviewerUserId: string, decision: 'approved' | 'rejected', payload?: ReviewLeaveRequestPayload): Promise<LeaveRequest>;
    private advanceManagerToHr;
    private finalizeReject;
    private loadTypesById;
    private resolveReviewAllocationsOrThrow;
    private replaceRequestAllocations;
    private finalizeApprove;
    cancelMyRequest(organizationId: string, userId: string, requestId: string): Promise<LeaveRequest>;
    revokeApprovedRequest(organizationId: string, requestId: string, actorUserId: string, payload?: ReviewLeaveRequestPayload): Promise<LeaveRequest>;
    listHolidays(organizationId: string, options?: {
        from?: string;
        to?: string;
    }): Promise<OrgHoliday[]>;
    createHoliday(organizationId: string, payload: CreateOrgHolidayPayload, actorUserId?: string): Promise<OrgHoliday>;
    updateHoliday(organizationId: string, holidayId: string, payload: UpdateOrgHolidayPayload, actorUserId?: string): Promise<OrgHoliday>;
    deleteHoliday(organizationId: string, holidayId: string, actorUserId?: string): Promise<void>;
    listActivities(organizationId: string, options?: {
        leaveRequestId?: string;
        page?: number;
        pageSize?: number;
        /** @deprecated Prefer page/pageSize */
        take?: number;
        actorUserId?: string;
    }): Promise<{
        items: LeaveActivity[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    calendar(organizationId: string, from: string, to: string, options?: {
        employeeId?: string;
        leaveTypeId?: string;
        actorUserId?: string;
    }): Promise<LeaveCalendarItem[]>;
    getOffToday(organizationId: string, actorUserId: string): Promise<LeaveOffToday>;
    /** Self-scoped calendar: org holidays + only this user's approved leave. */
    myCalendar(organizationId: string, userId: string, from: string, to: string, options?: {
        leaveTypeId?: string;
    }): Promise<LeaveCalendarItem[]>;
    bulkReviewRequests(organizationId: string, reviewerUserId: string, payload: BulkReviewLeaveRequestsPayload): Promise<{
        ok: number;
        failed: Array<{
            id: string;
            error: string;
        }>;
    }>;
    /**
     * HR: change type split / LWP on an approved request and rebalance used days.
     */
    adjustApprovedWithoutPay(organizationId: string, requestId: string, actorUserId: string, payload: AdjustLeaveWithoutPayPayload): Promise<LeaveRequest>;
    getLwpSettings(organizationId: string): Promise<{
        lwpDeductionBase: 'basic' | 'gross';
    }>;
    updateLwpSettings(organizationId: string, payload: {
        lwpDeductionBase: 'basic' | 'gross';
    }): Promise<{
        lwpDeductionBase: 'basic' | 'gross';
    }>;
    estimateLwpCutForEmployee(organizationId: string, employeeId: string, unpaidDays: number): Promise<{
        unpaidDays: number;
        basis: 'basic' | 'gross';
        basicBdt: number;
        allowancesBdt: number;
        expectedWorkingDays: number;
        estimatedCutBdt: number;
    }>;
    exportRequestsCsv(organizationId: string, options?: {
        status?: string;
        employeeId?: string;
        actorUserId?: string;
    }): Promise<string>;
    private mergeLeaveDayPart;
    private mergeLeaveDayMeta;
    /**
     * For attendance daily: holiday dates + approved leave day-parts by employeeId/date.
     * Also returns leave meta (approved + pending) for UI labels / period counts.
     * AM+PM on the same day merges to `full`.
     * `leaveByEmployee` stays approved-only so payroll / roster callers are unchanged.
     */
    getAttendanceOffDays(organizationId: string, from: string, to: string): Promise<{
        holidays: Set<string>;
        leaveByEmployee: Map<string, Map<string, LeaveDayPart>>;
        leaveMetaByEmployee: Map<string, Map<string, AttendanceLeaveDayMeta>>;
    }>;
    updateBalanceEntitlement(organizationId: string, balanceId: string, entitledDays: number, actorUserId?: string): Promise<LeaveBalance>;
    /**
     * Public kiosk: resolve employee by device PIN (+ optional employeeCode) and create leave.
     */
    createPublicRequest(organizationSlug: string, payload: {
        devicePin: string;
        employeeCode?: string | null;
        leaveTypeId: string;
        fromDate: string;
        toDate: string;
        dayPart?: LeaveDayPart;
        reason: string;
    }): Promise<LeaveRequest>;
    listPublicTypes(organizationSlug: string): Promise<LeaveType[]>;
}
//# sourceMappingURL=leave.service.d.ts.map