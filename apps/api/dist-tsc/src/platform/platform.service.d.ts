import type { CreateTenantRequest, Tenant, TenantListItem, TenantUser } from '@laam/types';
import type { AuthUserPayload } from '../common/decorators';
import { CustomersService } from '../crm/customers.service';
import { HrPeopleService } from '../crm/hr-people.service';
import { OrgOrderQueuesService } from '../crm/org-order-queues.service';
import { OrgOrderStatusesService } from '../crm/org-order-statuses.service';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
export declare class PlatformService {
    private readonly prisma;
    private readonly email;
    private readonly orgOrderStatuses;
    private readonly orgOrderQueues;
    private readonly customers;
    private readonly hrPeople;
    private readonly logger;
    constructor(prisma: PrismaService, email: EmailService, orgOrderStatuses: OrgOrderStatusesService, orgOrderQueues: OrgOrderQueuesService, customers: CustomersService, hrPeople: HrPeopleService);
    assertSuperAdmin(user: AuthUserPayload): void;
    listTenants(): Promise<TenantListItem[]>;
    getTenant(id: string): Promise<Tenant | null>;
    getTenantOwner(tenantId: string): Promise<TenantUser | null>;
    createTenant(input: CreateTenantRequest): Promise<{
        tenant: {
            id: string;
            name: string;
            slug: string;
            plan: "Enterprise" | "Starter" | "Pro";
            status: "suspended" | "active" | "onboarding";
            ownerUserId: string;
            createdAt: string;
            phone?: string | null | undefined;
        };
        provision: {
            loginUrl: string;
            email: string;
            tempPassword: string;
            emailSent: boolean;
            emailWarning: string | undefined;
            additionalAdmins: {
                email: string;
                emailSent: boolean;
                emailWarning: string | undefined;
            }[];
        };
    }>;
    updateTenantStatus(id: string, status: 'active' | 'suspended' | 'onboarding'): Promise<{
        id: string;
        name: string;
        slug: string;
        plan: "Enterprise" | "Starter" | "Pro";
        status: "suspended" | "active" | "onboarding";
        ownerUserId: string;
        createdAt: string;
        phone?: string | null | undefined;
    }>;
    addTenantAdmin(tenantId: string, input: {
        name: string;
        email: string;
    }): Promise<{
        userId: string;
        email: string;
        tempPassword: string;
        loginUrl: string;
        emailSent: boolean;
        emailWarning: string | undefined;
    }>;
    setTenantAdminStatus(tenantId: string, userId: string, status: 'active' | 'suspended'): Promise<{
        userId: string;
        status: "suspended" | "active";
    }>;
    deleteTenant(id: string): Promise<{
        deleted: true;
        id: string;
    }>;
    private createOrgAdminUser;
    private toTenantUser;
    private toTenant;
}
//# sourceMappingURL=platform.service.d.ts.map