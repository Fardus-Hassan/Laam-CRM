import { PrismaService } from '../prisma/prisma.service';
/**
 * Shared HR ↔ CRM people provisioning.
 * AttendanceEmployee is the org person record; User is optional CRM login.
 */
export declare class HrPeopleService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    allocateDevicePin(organizationId: string): Promise<string>;
    /**
     * Ensure a CRM user has an AttendanceEmployee row (idempotent).
     * Prefer link-by-userId, then attach to unlinked employee with same email,
     * otherwise create a new employee.
     */
    ensureEmployeeForUser(organizationId: string, user: {
        id: string;
        name: string;
        email: string;
    }): Promise<{
        created: boolean;
        linked: boolean;
        employeeId: string;
    }>;
    syncEmployeesFromUsers(organizationId: string): Promise<{
        created: number;
        alreadyLinked: number;
        linkedByEmail: number;
    }>;
}
//# sourceMappingURL=hr-people.service.d.ts.map