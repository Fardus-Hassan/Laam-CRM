import { type MyRosterSelection, type SelfServiceMeOptions, type UpdateMyRosterPayload, type UpdateAttendanceEmployeePayload, type BulkApproveProfileRequestsResult, type EmployeeProfileChangeQueue, type EmployeeProfileChangeRequest, type EmployeeSelfServiceSettings, type MyProfileUpdateResult, type ProfileChangeItem, type ProfileChangeWarning, type ReviewProfileChangeRequestPayload, type SelfServiceFieldModes, type SelfServiceProfileField, type UpdateEmployeeSelfServiceSettingsPayload, type UpdateMyProfileParsed } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { ObjectStorageService } from './object-storage.service';
/** Fields stored as a single text column on AttendanceEmployee. */
type NonColumnField = 'photo' | 'manager' | 'salary' | 'rosterShift' | 'offDays' | 'rosterBoard';
type ColumnField = Exclude<SelfServiceProfileField, NonColumnField>;
export declare const SELF_SERVICE_TEXT_FIELDS: ColumnField[];
/** Save paths owned by other services (HR employee update, payroll). */
export type SelfServiceAppliers = {
    updateEmployee: (employeeId: string, payload: UpdateAttendanceEmployeePayload) => Promise<unknown>;
    salaryBlockedReason: (employeeId: string, grossBdt: number) => Promise<string | null>;
    setGross: (employeeId: string, grossBdt: number) => Promise<{
        from: number | null;
        to: number;
    }>;
};
export declare function formatShift(start: string | null, end: string | null): string | null;
type UploadedImage = {
    buffer: Buffer;
    mimetype: string;
    size: number;
    originalname: string;
};
/** Profile values used for diffing / stale checks. */
export type ProfileSnapshot = Record<Exclude<ColumnField, 'name' | 'devicePin'>, string | null> & {
    name: string;
    devicePin: string;
    imageUrl: string | null;
    managerUserId: string | null;
    workStartTime: string | null;
    workEndTime: string | null;
};
export declare function normalizeFieldModes(raw: unknown): SelfServiceFieldModes;
export declare function isSelfServiceOpen(row: {
    enabled: boolean;
    openFrom: string | null;
    openUntil: string | null;
} | null, today: string): boolean;
/** Field-level diff between two profile snapshots (salary lives in payroll, not here). */
export declare function diffProfileSnapshots(before: ProfileSnapshot, after: ProfileSnapshot): ProfileChangeItem[];
/**
 * Stale = the profile no longer holds the value the employee saw when asking.
 * Locked = HR has since locked the field for self-service.
 */
export declare function computeRequestWarnings(changes: ProfileChangeItem[], snapshot: ProfileSnapshot, fieldModes: SelfServiceFieldModes): ProfileChangeWarning[];
export declare function describeWarnings(warnings: ProfileChangeWarning[]): string;
export declare class EmployeeSelfServiceService {
    private readonly prisma;
    private readonly storage;
    private readonly notifications;
    private readonly logger;
    constructor(prisma: PrismaService, storage: ObjectStorageService, notifications: NotificationsService);
    private today;
    getSettings(organizationId: string): Promise<EmployeeSelfServiceSettings>;
    updateSettings(organizationId: string, userId: string, payload: UpdateEmployeeSelfServiceSettingsPayload): Promise<EmployeeSelfServiceSettings>;
    getHrSettings(organizationId: string): Promise<EmployeeSelfServiceSettings>;
    /** Tell every linked, active employee that editing is (or will be) open. */
    private announceWindow;
    private requireMyEmployee;
    private requireOpen;
    /** Self-service day-by-day roster board (My roster page). */
    ensureMyRosterBoardEdit(organizationId: string, userId: string): Promise<{
        settings: {
            enabled: boolean;
            openFrom: string | null;
            openUntil: string | null;
            fieldModes: {
                name: "direct" | "locked";
                devicePin: "direct" | "locked";
                employeeCode: "direct" | "locked";
                phone: "direct" | "locked";
                email: "direct" | "locked";
                department: "direct" | "locked";
                designation: "direct" | "locked";
                joiningDate: "direct" | "locked";
                lastWorkingDate: "direct" | "locked";
                employmentType: "direct" | "locked";
                dateOfBirth: "direct" | "locked";
                gender: "direct" | "locked";
                nid: "direct" | "locked";
                address: "direct" | "locked";
                emergencyContactName: "direct" | "locked";
                emergencyContactPhone: "direct" | "locked";
                paymentMethod: "direct" | "locked";
                bankName: "direct" | "locked";
                bankBranch: "direct" | "locked";
                bankRoutingNumber: "direct" | "locked";
                bankAccount: "direct" | "locked";
                photo: "direct" | "locked";
                manager: "direct" | "locked";
                salary: "direct" | "locked";
                rosterShift: "direct" | "locked";
                offDays: "direct" | "locked";
                rosterBoard: "direct" | "locked";
            };
            maxOffDaysPerWeek: number;
            maxOffPerDay: number | null;
            isOpenNow: boolean;
            updatedAt: string | null;
            rosterUsage?: {
                mostOffDaysPicked: number;
                busiestOffDay: {
                    day: number;
                    count: number;
                } | null;
            } | undefined;
        };
        employee: {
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
        };
    }>;
    updateMyProfile(organizationId: string, userId: string, payload: UpdateMyProfileParsed, appliers?: SelfServiceAppliers): Promise<MyProfileUpdateResult>;
    private assertHrOption;
    /** Pick-lists for unlocked job fields. */
    getMeOptions(organizationId: string, userId: string, fieldModes: SelfServiceFieldModes, salaryOf?: (employeeId: string) => Promise<{
        grossBdt: number | null;
        blockedReason: string | null;
    }>): Promise<SelfServiceMeOptions>;
    private rosterPreferenceRows;
    /** Weekdays other employees have already filled up to the per-day limit. */
    private fullOffDays;
    /** Weekday → how many active employees currently pick it as their off day. */
    private offDayCounts;
    /** How close today's picks are to the HR limits (for the settings screen). */
    private rosterLimitUsage;
    getMyRoster(organizationId: string, userId: string): Promise<MyRosterSelection>;
    /** HR view of any employee's shift / off-day pick (same shape as self-service). */
    getEmployeeRoster(organizationId: string, employeeId: string): Promise<MyRosterSelection>;
    private requireOrgEmployee;
    private rosterSelectionFor;
    /**
     * Save the employee's shift / weekly off days. Always starts tomorrow so a
     * late arrival can't be fixed by switching shift, and past days never change.
     */
    updateMyRoster(organizationId: string, userId: string, payload: UpdateMyRosterPayload): Promise<MyRosterSelection>;
    /**
     * HR sets an employee's shift / weekly off days. Ignores the self-service
     * window, field locks and off-day limits (HR owns those rules); still starts
     * tomorrow and is recorded in the employee's change history.
     */
    updateEmployeeRoster(organizationId: string, employeeId: string, actorUserId: string, payload: UpdateMyRosterPayload): Promise<MyRosterSelection>;
    private saveRosterPreference;
    uploadMyPhoto(organizationId: string, userId: string, file: UploadedImage): Promise<MyProfileUpdateResult>;
    getMyPending(organizationId: string, userId: string): Promise<EmployeeProfileChangeRequest | null>;
    listMyRequests(organizationId: string, userId: string, options?: {
        page?: number;
        pageSize?: number;
    }): Promise<{
        items: EmployeeProfileChangeRequest[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    cancelMyRequest(organizationId: string, userId: string, requestId: string): Promise<EmployeeProfileChangeRequest>;
    listRequests(organizationId: string, options?: {
        status?: string;
        employeeId?: string;
        page?: number;
        pageSize?: number;
    }): Promise<{
        items: EmployeeProfileChangeRequest[];
        total: number;
        page: number;
        pageSize: number;
        pendingCount: number;
    }>;
    pendingCount(organizationId: string): Promise<number>;
    getProfileChangeQueue(organizationId: string): Promise<EmployeeProfileChangeQueue>;
    review(organizationId: string, requestId: string, reviewerUserId: string, decision: 'approved' | 'rejected', payload?: ReviewProfileChangeRequestPayload): Promise<EmployeeProfileChangeRequest>;
    /**
     * Approve many at once. Requests with warnings are skipped — they need a
     * one-by-one look so HR doesn't overwrite newer data by accident.
     */
    bulkApprove(organizationId: string, reviewerUserId: string, ids: string[]): Promise<BulkApproveProfileRequestsResult>;
    /**
     * Log an HR edit of self-service fields into the same history, and tell the
     * employee. Never throws — the HR save already succeeded.
     */
    recordHrEdit(input: {
        organizationId: string;
        employeeId: string;
        employeeUserId: string | null;
        actorUserId: string | null | undefined;
        changes: ProfileChangeItem[];
    }): Promise<void>;
    private parseChanges;
    private getOne;
    private mapMany;
}
export {};
//# sourceMappingURL=employee-self-service.service.d.ts.map