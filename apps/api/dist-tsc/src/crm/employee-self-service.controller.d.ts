import { type AuthUserPayload } from '../common/decorators';
import { AttendanceService } from './attendance.service';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { PayrollService } from './payroll.service';
export declare class EmployeeSelfServiceController {
    private readonly selfService;
    private readonly attendance;
    private readonly payroll;
    constructor(selfService: EmployeeSelfServiceService, attendance: AttendanceService, payroll: PayrollService);
    getSettings(user: AuthUserPayload): Promise<{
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
    }>;
    updateSettings(user: AuthUserPayload, body: unknown): Promise<{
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
    }>;
    me(user: AuthUserPayload): Promise<{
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
        pending: {
            id: string;
            employeeId: string;
            employeeName: string;
            devicePin: string;
            requestedByUserId: string;
            requestedByName: string | null;
            changes: {
                field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
                from: string | null;
                to: string | null;
            }[];
            photoUrl: string | null;
            status: "pending" | "cancelled" | "approved" | "rejected" | "applied" | "hr_updated";
            reviewNote: string | null;
            reviewedByUserId: string | null;
            reviewedByName: string | null;
            reviewedAt: string | null;
            createdAt: string;
            warnings: {
                field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
                kind: "stale" | "locked";
                current: string | null;
            }[];
        } | null;
        options: {
            departments: string[];
            designations: string[];
            managers: {
                id: string;
                name: string;
            }[];
            salary: {
                grossBdt: number | null;
                blockedReason: string | null;
            } | null;
        };
    }>;
    myRequests(user: AuthUserPayload, page?: string, pageSize?: string): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).EmployeeProfileChangeRequest[];
        total: number;
        page: number;
        pageSize: number;
    }>;
    updateMyProfile(user: AuthUserPayload, body: unknown): Promise<{
        applied: ("email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays")[];
        pendingApproval: ("email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays")[];
    }>;
    getMyRoster(user: AuthUserPayload): Promise<{
        current: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        upcoming: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        shifts: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            color: string | null;
            isActive: boolean;
        }[];
        officeWeekendDays: number[];
        officeHours: {
            startTime: string;
            endTime: string;
        };
        maxOffDaysPerWeek: number;
        maxOffPerDay: number | null;
        fullOffDays: number[];
    }>;
    updateMyRoster(user: AuthUserPayload, body: unknown): Promise<{
        current: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        upcoming: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        shifts: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            color: string | null;
            isActive: boolean;
        }[];
        officeWeekendDays: number[];
        officeHours: {
            startTime: string;
            endTime: string;
        };
        maxOffDaysPerWeek: number;
        maxOffPerDay: number | null;
        fullOffDays: number[];
    }>;
    getEmployeeRoster(user: AuthUserPayload, employeeId: string): Promise<{
        current: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        upcoming: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        shifts: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            color: string | null;
            isActive: boolean;
        }[];
        officeWeekendDays: number[];
        officeHours: {
            startTime: string;
            endTime: string;
        };
        maxOffDaysPerWeek: number;
        maxOffPerDay: number | null;
        fullOffDays: number[];
    }>;
    updateEmployeeRoster(user: AuthUserPayload, employeeId: string, body: unknown): Promise<{
        current: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        upcoming: {
            effectiveFrom: string;
            shiftTemplateId: string | null;
            shiftName: string | null;
            startTime: string | null;
            endTime: string | null;
            offDays: number[];
        } | null;
        shifts: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            color: string | null;
            isActive: boolean;
        }[];
        officeWeekendDays: number[];
        officeHours: {
            startTime: string;
            endTime: string;
        };
        maxOffDaysPerWeek: number;
        maxOffPerDay: number | null;
        fullOffDays: number[];
    }>;
    uploadMyPhoto(user: AuthUserPayload, file: {
        buffer: Buffer;
        mimetype: string;
        size: number;
        originalname: string;
    }): Promise<{
        applied: ("email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays")[];
        pendingApproval: ("email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays")[];
    }>;
    cancelMyRequest(user: AuthUserPayload, id: string): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        requestedByUserId: string;
        requestedByName: string | null;
        changes: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            from: string | null;
            to: string | null;
        }[];
        photoUrl: string | null;
        status: "pending" | "cancelled" | "approved" | "rejected" | "applied" | "hr_updated";
        reviewNote: string | null;
        reviewedByUserId: string | null;
        reviewedByName: string | null;
        reviewedAt: string | null;
        createdAt: string;
        warnings: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            kind: "stale" | "locked";
            current: string | null;
        }[];
    }>;
    listRequests(user: AuthUserPayload, status?: string, employeeId?: string, page?: string, pageSize?: string): Promise<{
        items: import("@laam/types", { with: { "resolution-mode": "import" } }).EmployeeProfileChangeRequest[];
        total: number;
        page: number;
        pageSize: number;
        pendingCount: number;
    }>;
    pendingCount(user: AuthUserPayload): Promise<{
        count: number;
    }>;
    profileQueue(user: AuthUserPayload): Promise<{
        pendingCount: number;
        items: {
            id: string;
            employeeName: string;
            fieldCount: number;
            createdAt: string;
        }[];
    }>;
    bulkApprove(user: AuthUserPayload, body: unknown): Promise<{
        approved: string[];
        skipped: {
            id: string;
            reason: string;
        }[];
    }>;
    approve(user: AuthUserPayload, id: string, body: unknown): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        requestedByUserId: string;
        requestedByName: string | null;
        changes: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            from: string | null;
            to: string | null;
        }[];
        photoUrl: string | null;
        status: "pending" | "cancelled" | "approved" | "rejected" | "applied" | "hr_updated";
        reviewNote: string | null;
        reviewedByUserId: string | null;
        reviewedByName: string | null;
        reviewedAt: string | null;
        createdAt: string;
        warnings: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            kind: "stale" | "locked";
            current: string | null;
        }[];
    }>;
    reject(user: AuthUserPayload, id: string, body: unknown): Promise<{
        id: string;
        employeeId: string;
        employeeName: string;
        devicePin: string;
        requestedByUserId: string;
        requestedByName: string | null;
        changes: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            from: string | null;
            to: string | null;
        }[];
        photoUrl: string | null;
        status: "pending" | "cancelled" | "approved" | "rejected" | "applied" | "hr_updated";
        reviewNote: string | null;
        reviewedByUserId: string | null;
        reviewedByName: string | null;
        reviewedAt: string | null;
        createdAt: string;
        warnings: {
            field: "email" | "shift" | "name" | "devicePin" | "employeeCode" | "phone" | "department" | "designation" | "joiningDate" | "lastWorkingDate" | "employmentType" | "dateOfBirth" | "gender" | "nid" | "address" | "emergencyContactName" | "emergencyContactPhone" | "paymentMethod" | "bankName" | "bankBranch" | "bankRoutingNumber" | "bankAccount" | "manager" | "salary" | "photo" | "rosterShift" | "offDays";
            kind: "stale" | "locked";
            current: string | null;
        }[];
    }>;
}
//# sourceMappingURL=employee-self-service.controller.d.ts.map