import type { CreateOrgTeamRequest, CreateTenantUserRequest, CustomRole, OrgTeam, PermissionPreset, TenantUser, UpdateOrgTeamRequest, UpdateTenantUserAcl, UserRole } from '@laam/types';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { HrPeopleService } from './hr-people.service';
import { NotificationsService } from './notifications.service';
export declare class RbacService {
    private readonly prisma;
    private readonly email;
    private readonly notifications;
    private readonly hrPeople;
    private readonly logger;
    constructor(prisma: PrismaService, email: EmailService, notifications: NotificationsService, hrPeople: HrPeopleService);
    private emitSafe;
    assertOrgAccess(organizationId: string | null | undefined): asserts organizationId is string;
    listUsers(organizationId: string): Promise<TenantUser[]>;
    /** Paginated users for pickers (assign agent) with optional search. */
    listUsersPage(organizationId: string, opts?: {
        q?: string;
        status?: TenantUser['status'];
        offset?: number;
        limit?: number;
    }): Promise<{
        items: TenantUser[];
        hasMore: boolean;
        nextOffset?: number;
    }>;
    createUser(organizationId: string, input: CreateTenantUserRequest, invitedByUserId?: string | null): Promise<TenantUser>;
    resendInvite(organizationId: string, userId: string): Promise<TenantUser>;
    updateUser(organizationId: string, userId: string, patch: UpdateTenantUserAcl & {
        customRoleId?: string;
        systemRole?: UserRole;
        teamId?: string | null;
        name?: string;
        dialerAgentEmail?: string | null;
    }): Promise<TenantUser>;
    updateUserStatus(organizationId: string, userId: string, status: 'active' | 'suspended'): Promise<TenantUser>;
    deleteUser(organizationId: string, userId: string, actorUserId: string): Promise<boolean>;
    bulkUsers(organizationId: string, actorUserId: string, input: {
        userIds: string[];
        action: 'suspend' | 'activate' | 'delete' | 'set_role';
        customRoleId?: string;
    }): Promise<{
        processed: number;
    }>;
    listRoles(organizationId: string): Promise<CustomRole[]>;
    createRole(organizationId: string, input: {
        name: string;
        description?: string;
        permissions: string[];
        dashboardTemplate?: string;
        orderAccess?: {
            restricted?: boolean;
            allowedSlugs?: string[];
            assignedOnly?: boolean;
        };
        customerAccess?: {
            assignedOnly?: boolean;
        };
    }): Promise<CustomRole>;
    updateRole(organizationId: string, roleId: string, patch: {
        name?: string;
        description?: string;
        permissions?: string[];
        dashboardTemplate?: string | null;
        orderAccess?: {
            restricted?: boolean;
            allowedSlugs?: string[];
            assignedOnly?: boolean;
        };
        customerAccess?: {
            assignedOnly?: boolean;
        };
    }): Promise<CustomRole>;
    deleteRole(organizationId: string, roleId: string): Promise<boolean>;
    listPresets(organizationId: string): Promise<PermissionPreset[]>;
    createPreset(organizationId: string, input: {
        name: string;
        description?: string;
        permissions: string[];
        dashboardTemplate?: string;
    }): Promise<PermissionPreset>;
    updatePreset(organizationId: string, presetId: string, input: {
        name?: string;
        description?: string;
        permissions?: string[];
        dashboardTemplate?: string | null;
    }): Promise<PermissionPreset>;
    deletePreset(organizationId: string, presetId: string): Promise<boolean>;
    listTeams(organizationId: string): Promise<OrgTeam[]>;
    createTeam(organizationId: string, input: CreateOrgTeamRequest): Promise<OrgTeam>;
    updateTeam(organizationId: string, teamId: string, patch: UpdateOrgTeamRequest): Promise<OrgTeam>;
    deleteTeam(organizationId: string, teamId: string): Promise<boolean>;
    private resolveSystemRole;
    /** System role ids are not FKs — only real CustomRole UUIDs are stored. */
    private resolveCustomRole;
    private requireOrgUser;
    private assertUsersInOrg;
    private syncTeamMembers;
    private toCustomRole;
    private toPreset;
    private toTenantUser;
}
//# sourceMappingURL=rbac.service.d.ts.map