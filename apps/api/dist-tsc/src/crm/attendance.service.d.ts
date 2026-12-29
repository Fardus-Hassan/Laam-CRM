import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { AttendanceConnectionInfo, AttendanceCorrectionQueue, AttendanceCorrectionRequest, AttendanceDailyRow, AttendanceReport, AttendanceDevice, AttendanceEmployee, AttendanceEmployeeCounts, AttendancePeriodSummary, AttendancePolicy, AttendancePunch, AttendanceTodayAlerts, CreateAttendanceCorrectionRequestPayload, UpdateAttendanceCorrectionRequestPayload, CreateAttendanceDevicePayload, CreateAttendanceEmployeePayload, CreateHrOrgOptionPayload, CreateManualAttendancePunchPayload, UpdateManualAttendancePunchPayload, HrAttendanceDashboard, HrAttendanceStatus, HrAttendanceTrend, HrOrgOption, HrOrgOptionKind, HrRequestsOverview, ListAttendanceEmployeesQuery, ReviewAttendanceCorrectionRequestPayload, SimulateAttendancePunchPayload, UpdateAttendanceDevicePayload, UpdateAttendanceEmployeePayload, UpdateAttendancePolicyPayload, UpdateHrOrgOptionPayload } from '@laam/types';
import { PermissionResolverService } from '../common/permission-resolver.service';
import { PrismaService } from '../prisma/prisma.service';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { HrPeopleService } from './hr-people.service';
import { LeaveService } from './leave.service';
import { NotificationsService } from './notifications.service';
import { ObjectStorageService } from './object-storage.service';
import { PayrollActivityService } from './payroll-activity.service';
import { RbacService } from './rbac.service';
import { RosterService } from './roster.service';
/** payrollAccess: the viewer may see and change full salary account numbers. */
export type EmployeeViewOptions = {
    payrollAccess?: boolean;
};
/** Natural order by Employee ID ("EMP-2" before "EMP-10"); rows without an ID go last. */
export declare function compareEmployeeIds(a: {
    employeeCode: string | null;
    devicePin: string;
    name: string;
}, b: {
    employeeCode: string | null;
    devicePin: string;
    name: string;
}, dir?: 'asc' | 'desc'): number;
export declare class AttendanceService implements OnModuleInit, OnModuleDestroy {
    private readonly prisma;
    private readonly notifications;
    private readonly leave;
    private readonly roster;
    private readonly storage;
    private readonly hrPeople;
    private readonly rbac;
    private readonly selfService;
    private readonly payrollActivity;
    private readonly permissions;
    private readonly moduleRef?;
    private readonly logger;
    private alertScanTimer;
    constructor(prisma: PrismaService, notifications: NotificationsService, leave: LeaveService, roster: RosterService, storage: ObjectStorageService, hrPeople: HrPeopleService, rbac: RbacService, selfService: EmployeeSelfServiceService, payrollActivity: PayrollActivityService, permissions: PermissionResolverService, moduleRef?: ModuleRef | undefined);
    private actorCanManageAttendance;
    /** Active line manager for attendance routing (same rules as leave). */
    private resolveAttendanceManagerUserId;
    onModuleInit(): void;
    onModuleDestroy(): void;
    requireOrg(organizationId: string | null | undefined): asserts organizationId is string;
    getConnectionInfo(organizationId: string, publicApiBase?: string): AttendanceConnectionInfo;
    getConnectionInfoWithCounts(organizationId: string): Promise<AttendanceConnectionInfo>;
    private mapDevice;
    private recordSalaryAccountChange;
    private mapEmployee;
    private resolveLinkedUser;
    listDevices(organizationId: string): Promise<AttendanceDevice[]>;
    createDevice(organizationId: string, payload: CreateAttendanceDevicePayload): Promise<AttendanceDevice>;
    updateDevice(organizationId: string, id: string, payload: UpdateAttendanceDevicePayload): Promise<AttendanceDevice>;
    deleteDevice(organizationId: string, id: string): Promise<void>;
    private readonly employeeInclude;
    private slugifyLabel;
    private mapHrOption;
    ensureHrOption(organizationId: string, kind: HrOrgOptionKind, label: string | null | undefined): Promise<void>;
    listHrOptions(organizationId: string, kind?: HrOrgOptionKind, includeInactive?: boolean): Promise<HrOrgOption[]>;
    createHrOption(organizationId: string, payload: CreateHrOrgOptionPayload): Promise<HrOrgOption>;
    updateHrOption(organizationId: string, id: string, payload: UpdateHrOrgOptionPayload): Promise<HrOrgOption>;
    deleteHrOption(organizationId: string, id: string): Promise<void>;
    employeeCounts(organizationId: string): Promise<AttendanceEmployeeCounts>;
    listActiveEmployeeIds(organizationId: string): Promise<string[]>;
    listEmployees(organizationId: string, filters?: ListAttendanceEmployeesQuery): Promise<AttendanceEmployee[]>;
    listEmployeesPage(organizationId: string, filters?: ListAttendanceEmployeesQuery, view?: EmployeeViewOptions): Promise<{
        items: AttendanceEmployee[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    getEmployee(organizationId: string, employeeId: string, view?: EmployeeViewOptions): Promise<AttendanceEmployee | null>;
    createEmployee(organizationId: string, payload: CreateAttendanceEmployeePayload, invitedByUserId?: string | null, view?: EmployeeViewOptions): Promise<AttendanceEmployee>;
    syncEmployeesFromUsers(organizationId: string): Promise<{
        created: number;
        alreadyLinked: number;
        linkedByEmail: number;
    }>;
    updateEmployee(organizationId: string, id: string, payload: UpdateAttendanceEmployeePayload, invitedByUserId?: string | null, view?: EmployeeViewOptions): Promise<AttendanceEmployee>;
    /**
     * After last working day (Asia/Dhaka), mark HR inactive and suspend CRM login.
     * Last working day itself remains allowed.
     */
    applyEmploymentExitIfDue(organizationId: string, employee: {
        id: string;
        userId: string | null;
        lastWorkingDate: string | null;
        isActive: boolean;
    }, now?: Date): Promise<boolean>;
    /** Periodic: anyone whose last working day has passed loses CRM access. */
    sweepExpiredEmploymentAccess(now?: Date): Promise<number>;
    deleteEmployee(organizationId: string, id: string): Promise<void>;
    /**
     * Hard-delete a mistaken / duplicate employee. Blocked when HR history exists.
     */
    purgeEmployee(organizationId: string, id: string): Promise<void>;
    uploadEmployeePhoto(organizationId: string, id: string, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }, actorUserId?: string | null, view?: EmployeeViewOptions): Promise<AttendanceEmployee>;
    listPunches(organizationId: string, options?: {
        limit?: number;
        deviceId?: string;
        devicePin?: string;
        manualOnly?: boolean;
        /** Inclusive YYYY-MM-DD (Asia/Dhaka calendar day). */
        from?: string;
        to?: string;
    }): Promise<AttendancePunch[]>;
    ingestAttLog(serialNumberRaw: string, body: string): Promise<{
        accepted: number;
    }>;
    touchDevice(serialNumberRaw: string): Promise<boolean>;
    simulatePunch(organizationId: string, deviceId: string, payload: SimulateAttendancePunchPayload): Promise<AttendancePunch>;
    /**
     * HR correction punch in Bangladesh local date+time (fixed UTC+6).
     * Stored with serialNumber MANUAL for audit via rawLine.
     */
    createManualPunch(organizationId: string, actorUserId: string, payload: CreateManualAttendancePunchPayload): Promise<AttendancePunch>;
    updateManualPunch(organizationId: string, punchId: string, actorUserId: string, payload: UpdateManualAttendancePunchPayload): Promise<AttendancePunch>;
    private queueLateSms;
    deletePunch(organizationId: string, punchId: string, deletedByUserId: string): Promise<void>;
    /**
     * Like createManualPunch, but if an active MANUAL punch already exists at that
     * exact time, treat as already applied (correction approve idempotency).
     */
    private createManualPunchIfAbsent;
    private mapCorrectionRequest;
    createCorrectionRequest(organizationId: string, userId: string, payload: CreateAttendanceCorrectionRequestPayload): Promise<AttendanceCorrectionRequest>;
    updateMyCorrectionRequest(organizationId: string, userId: string, requestId: string, payload: UpdateAttendanceCorrectionRequestPayload): Promise<AttendanceCorrectionRequest>;
    cancelMyCorrectionRequest(organizationId: string, userId: string, requestId: string): Promise<AttendanceCorrectionRequest>;
    pendingCorrectionCount(organizationId: string, actorUserId?: string): Promise<number>;
    /** Compact inbox for dashboard — actionable items only, oldest first. */
    getCorrectionQueue(organizationId: string, actorUserId?: string): Promise<AttendanceCorrectionQueue>;
    listMyCorrectionRequests(organizationId: string, userId: string): Promise<AttendanceCorrectionRequest[]>;
    listCorrectionRequests(organizationId: string, options: {
        status?: string;
        from: string;
        to: string;
        page?: number;
        pageSize?: number;
        actorUserId?: string;
    }): Promise<{
        items: AttendanceCorrectionRequest[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    reviewCorrectionRequest(organizationId: string, requestId: string, reviewerUserId: string, decision: 'approved' | 'rejected', payload?: ReviewAttendanceCorrectionRequestPayload): Promise<AttendanceCorrectionRequest>;
    private finalizeCorrectionReview;
    private mapLateConsideration;
    uploadLateConsiderationAttachment(organizationId: string, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }): Promise<{
        key: string;
        url: string;
        name: string;
    }>;
    listLateConsiderations(organizationId: string, options: {
        from: string;
        to: string;
        employeeId?: string;
        status?: 'pending_manager' | 'pending' | 'approved' | 'rejected';
        page?: number;
        pageSize?: number;
        actorUserId?: string;
    }): Promise<{
        items: {
            id: string;
            employeeId: string;
            employeeName: string;
            devicePin: string;
            department: string | null;
            date: string;
            remark: string;
            status: string;
            createdByUserId: string;
            reviewedByUserId: string | null;
            reviewedAt: string | null;
            reviewNote: string | null;
            attachmentNames: string[];
            attachmentUrls: string[];
            createdAt: string;
            updatedAt: string;
        }[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    createLateConsideration(organizationId: string, userId: string, payload: {
        employeeId: string;
        date: string;
        remark: string;
        status?: 'pending_manager' | 'pending' | 'approved' | 'rejected';
        attachmentNames?: string[];
        attachmentUrls?: string[];
        /** When true, route pending requests via line manager when one exists. */
        routeViaManager?: boolean;
    }): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department: string | null;
        date: string;
        remark: string;
        status: string;
        createdByUserId: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        reviewNote: string | null;
        attachmentNames: string[];
        attachmentUrls: string[];
        createdAt: string;
        updatedAt: string;
    }>;
    private requireLinkedEmployee;
    createMyLateConsideration(organizationId: string, userId: string, payload: {
        date: string;
        remark: string;
        attachmentNames?: string[];
        attachmentUrls?: string[];
    }): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department: string | null;
        date: string;
        remark: string;
        status: string;
        createdByUserId: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        reviewNote: string | null;
        attachmentNames: string[];
        attachmentUrls: string[];
        createdAt: string;
        updatedAt: string;
    }>;
    listMyLateConsiderations(organizationId: string, userId: string, options?: {
        from?: string;
        to?: string;
    }): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department: string | null;
        date: string;
        remark: string;
        status: string;
        createdByUserId: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        reviewNote: string | null;
        attachmentNames: string[];
        attachmentUrls: string[];
        createdAt: string;
        updatedAt: string;
    }[]>;
    cancelMyLateConsideration(organizationId: string, userId: string, id: string): Promise<{
        deleted: true;
        id: string;
    }>;
    approveLateConsideration(organizationId: string, userId: string, id: string, payload?: {
        reviewNote?: string | null;
    }): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department: string | null;
        date: string;
        remark: string;
        status: string;
        createdByUserId: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        reviewNote: string | null;
        attachmentNames: string[];
        attachmentUrls: string[];
        createdAt: string;
        updatedAt: string;
    }>;
    rejectLateConsideration(organizationId: string, userId: string, id: string, payload?: {
        reviewNote?: string | null;
    }): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        department: string | null;
        date: string;
        remark: string;
        status: string;
        createdByUserId: string;
        reviewedByUserId: string | null;
        reviewedAt: string | null;
        reviewNote: string | null;
        attachmentNames: string[];
        attachmentUrls: string[];
        createdAt: string;
        updatedAt: string;
    }>;
    revokeLateConsideration(organizationId: string, id: string): Promise<{
        deleted: true;
        id: string;
    }>;
    private assertYmd;
    /** Employees in scope who are employed on `date`. */
    private employeesForBulkScope;
    /**
     * HR bulk: approve late-consider for everyone / dept / team / selected members
     * on one date (with shared reason). Only late days that are not already approved.
     */
    bulkLateConsider(organizationId: string, userId: string, payload: {
        date: string;
        remark: string;
        department?: string;
        teamId?: string;
        employeeIds?: string[];
    }): Promise<{
        date: string;
        matched: number;
        applied: number;
        skipped: number;
        skippedReasons: Array<{
            employeeId: string;
            reason: string;
        }>;
    }>;
    /**
     * HR bulk: when devices are offline, mark present via MANUAL check-in/out
     * for everyone / dept / team / selected members on one date.
     */
    bulkMarkPresent(organizationId: string, userId: string, payload: {
        date: string;
        note: string;
        department?: string;
        teamId?: string;
        employeeIds?: string[];
        checkInTime?: string;
        checkOutTime?: string;
    }): Promise<{
        date: string;
        matched: number;
        applied: number;
        skipped: number;
        skippedReasons: Array<{
            employeeId: string;
            reason: string;
        }>;
    }>;
    private loadLateConsiderationMap;
    private applyLateConsiderations;
    private mapPolicy;
    getPolicy(organizationId: string): Promise<AttendancePolicy>;
    upsertPolicy(organizationId: string, payload: UpdateAttendancePolicyPayload): Promise<AttendancePolicy>;
    getEmployeeByUserId(organizationId: string, userId: string): Promise<{
        email: string | null;
        id: string;
        createdAt: Date;
        name: string;
        organizationId: string;
        userId: string | null;
        updatedAt: Date;
        devicePin: string;
        employeeCode: string | null;
        phone: string | null;
        department: string | null;
        designation: string | null;
        joiningDate: string | null;
        lastWorkingDate: string | null;
        employmentType: string | null;
        careerTrack: string | null;
        careerTrackEndsOn: string | null;
        careerRemindDaysBefore: number | null;
        nextPromotionOn: string | null;
        promotionRemindDaysBefore: number | null;
        dateOfBirth: string | null;
        gender: string | null;
        nid: string | null;
        address: string | null;
        emergencyContactName: string | null;
        emergencyContactPhone: string | null;
        paymentMethod: string | null;
        bankName: string | null;
        bankBranch: string | null;
        bankRoutingNumber: string | null;
        bankAccount: string | null;
        imageUrl: string | null;
        imageKey: string | null;
        managerUserId: string | null;
        isActive: boolean;
        workStartTime: string | null;
        workEndTime: string | null;
    } | null>;
    listDaily(organizationId: string, options: {
        from: string;
        to: string;
        employeeId?: string;
        /** Limit the build to these employees. Used by the paged report sheet. */
        employeeIds?: string[];
        teamId?: string;
        teamIds?: string[];
        customRoleId?: string;
        department?: string;
        departments?: string[];
        q?: string;
        status?: string;
        page?: number;
        pageSize?: number;
        sortBy?: 'date' | 'name' | 'employeeId';
        sortDir?: 'asc' | 'desc';
        /**
         * Today with no punch before shift start + grace shows as upcoming, not absent.
         * Today-alerts pass false so "not in yet" still lists before the window opens.
         */
        todayPendingAsUpcoming?: boolean;
    }): Promise<AttendanceDailyRow[] | {
        items: AttendanceDailyRow[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    /** One row per employee, one cell per date, for the attendance report sheet. */
    getAttendanceReport(organizationId: string, query: {
        from: string;
        to: string;
        teamIds?: string[];
        departments?: string[];
        q?: string;
        page?: number;
        pageSize?: number;
    }): Promise<AttendanceReport>;
    /** Team and department lists for the attendance report filters. */
    listAttendanceReportFilters(organizationId: string): Promise<{
        departments: string[];
        teams: {
            id: string;
            name: string;
        }[];
    }>;
    getPeriodSummary(organizationId: string, options: {
        from: string;
        to: string;
        employeeId?: string;
        teamId?: string;
        customRoleId?: string;
        department?: string;
    }): Promise<AttendancePeriodSummary>;
    getTodayAlerts(organizationId: string): Promise<AttendanceTodayAlerts>;
    /** HR dashboard: one listDaily for the range, then status + trend + requests. */
    getHrAttendanceDashboard(organizationId: string, options: {
        from: string;
        to: string;
        date?: string;
    }): Promise<HrAttendanceDashboard>;
    private countHrPendingQueues;
    private buildHrAttendanceStatusFromRows;
    private buildHrAttendanceTrendFromRows;
    getHrAttendanceStatus(organizationId: string, date: string): Promise<HrAttendanceStatus>;
    getHrAttendanceTrend(organizationId: string, from: string, to: string): Promise<HrAttendanceTrend>;
    getHrRequestsOverview(organizationId: string, from: string, to: string): Promise<HrRequestsOverview>;
    /** Confirmed late/absent (after grace) + early leave. */
    todayAlertBadgeCount(organizationId: string): Promise<number>;
    /** Sidebar badge — confirmed alerts + pending correction requests. */
    todayNavBadgeCount(organizationId: string): Promise<number>;
    /** Notify HR when confirmed attendance issues exist today (deduped 12h). */
    scanAndNotifyLateAbsent(): Promise<void>;
}
export declare function employedDuringRangeWhere(from: string, to: string): {
    AND: ({
        OR: ({
            isActive: boolean;
            lastWorkingDate: null;
        } | {
            lastWorkingDate: {
                gte: string;
            };
            isActive?: undefined;
        })[];
    } | {
        OR: ({
            joiningDate: null;
        } | {
            joiningDate: {
                lte: string;
            };
        })[];
    })[];
};
//# sourceMappingURL=attendance.service.d.ts.map