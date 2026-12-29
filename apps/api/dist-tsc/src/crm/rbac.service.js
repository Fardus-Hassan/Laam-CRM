"use strict";
var RbacService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.RbacService = void 0;
const tslib_1 = require("tslib");
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const bcrypt = tslib_1.__importStar(require("bcryptjs"));
const effective_permissions_1 = require("../common/effective-permissions");
const order_access_acl_1 = require("../common/order-access-acl");
const email_service_1 = require("../email/email.service");
const prisma_service_1 = require("../prisma/prisma.service");
const tenant_util_1 = require("../common/tenant.util");
const hr_people_service_1 = require("./hr-people.service");
const notifications_service_1 = require("./notifications.service");
const DASHBOARD_TEMPLATES = [
    'platform',
    'executive',
    'sales_head',
    'team_leader',
    'agent',
    'marketing',
    'support',
    'finance',
    'default',
];
function normalizeDashboardTemplate(value) {
    if (!value) {
        return undefined;
    }
    return DASHBOARD_TEMPLATES.includes(value)
        ? value
        : undefined;
}
const TENANT_ROLES = [
    'org_admin',
    'ceo',
    'team_leader',
    'sales_manager',
    'sales_rep',
    'marketing_head',
    'support_agent',
    'finance',
    'viewer',
];
function isTenantRole(role) {
    return TENANT_ROLES.includes(role);
}
const ROLE_LABELS = {
    org_admin: 'Org Admin',
    ceo: 'CEO',
    team_leader: 'Team Leader',
    sales_manager: 'Sales Manager',
    sales_rep: 'Sales Rep',
    marketing_head: 'Marketing Head',
    support_agent: 'Support Agent',
    finance: 'Finance',
    viewer: 'Viewer',
};
/** Old auto-seeded catalog — never recreated; drop leftover rows so delete stays gone. */
const LEGACY_SEEDED_PRESET_NAMES = [
    'Sales Agent',
    'Team Leader',
    'Sales Head',
    'Marketing Head',
    'CEO / Executive',
    'Org Admin',
];
function normalizePermissions(values) {
    if (!values?.length) {
        return [];
    }
    // Platform / super-admin access is never stored on tenant users or roles.
    return values.filter((value) => (0, effective_permissions_1.isValidPermission)(value) &&
        !value.startsWith('platform.') &&
        value !== 'dashboard.widget.platform');
}
let RbacService = RbacService_1 = class RbacService {
    constructor(prisma, email, notifications, hrPeople) {
        this.prisma = prisma;
        this.email = email;
        this.notifications = notifications;
        this.hrPeople = hrPeople;
        this.logger = new common_1.Logger(RbacService_1.name);
    }
    emitSafe(task) {
        void task.catch(() => undefined);
    }
    assertOrgAccess(organizationId) {
        if (!organizationId) {
            throw new common_1.ForbiddenException('Organization context required');
        }
    }
    async listUsers(organizationId) {
        const rows = await this.prisma.user.findMany({
            where: { organizationId },
            include: {
                invitedBy: { select: { id: true, name: true, email: true } },
                attendanceEmployees: {
                    where: { organizationId },
                    select: { email: true },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'asc' },
        });
        return rows.map((row) => {
            const user = this.toTenantUser(row);
            const workEmail = row.attendanceEmployees[0]?.email?.trim();
            if (!workEmail)
                return user;
            return { ...user, dialerAgentEmail: workEmail.toLowerCase() };
        });
    }
    /** Paginated users for pickers (assign agent) with optional search. */
    async listUsersPage(organizationId, opts) {
        const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
        const offset = Math.max(opts?.offset ?? 0, 0);
        const q = opts?.q?.trim() ?? '';
        const rows = await this.prisma.user.findMany({
            where: {
                organizationId,
                ...(opts?.status ? { status: opts.status } : {}),
                ...(q
                    ? {
                        OR: [
                            { name: { contains: q, mode: 'insensitive' } },
                            { email: { contains: q, mode: 'insensitive' } },
                        ],
                    }
                    : {}),
            },
            include: {
                invitedBy: { select: { id: true, name: true, email: true } },
                attendanceEmployees: {
                    where: { organizationId },
                    select: { email: true },
                    take: 1,
                },
            },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            skip: offset,
            take: limit + 1,
        });
        const hasMore = rows.length > limit;
        const page = rows.slice(0, limit);
        return {
            items: page.map((row) => {
                const user = this.toTenantUser(row);
                const workEmail = row.attendanceEmployees[0]?.email?.trim();
                if (!workEmail)
                    return user;
                return { ...user, dialerAgentEmail: workEmail.toLowerCase() };
            }),
            hasMore,
            nextOffset: hasMore ? offset + limit : undefined,
        };
    }
    async createUser(organizationId, input, invitedByUserId) {
        const org = await this.prisma.organization.findFirst({
            where: { id: organizationId, slug: { not: 'platform' } },
        });
        if (!org) {
            throw new common_1.NotFoundException('Organization not found');
        }
        const email = input.email.trim().toLowerCase();
        const existing = await this.prisma.user.findUnique({ where: { email } });
        if (existing) {
            throw new common_1.BadRequestException('Email already registered');
        }
        const systemRole = this.resolveSystemRole(input);
        const customRole = await this.resolveCustomRole(organizationId, input.customRoleId);
        const customRoleId = customRole?.id ?? null;
        let inviterId = null;
        if (invitedByUserId) {
            const inviter = await this.prisma.user.findFirst({
                where: { id: invitedByUserId, organizationId },
            });
            inviterId = inviter?.id ?? null;
        }
        const tempPassword = (0, node_crypto_1.randomBytes)(4).toString('hex') + 'A1!';
        const user = await this.prisma.user.create({
            data: {
                email,
                name: input.name.trim(),
                passwordHash: await bcrypt.hash(tempPassword, 12),
                inviteTempPassword: tempPassword,
                systemRole,
                status: 'invited',
                organizationId,
                customRoleId,
                invitedByUserId: inviterId,
                permissionGrants: normalizePermissions(input.permissionGrants),
                permissionDenies: normalizePermissions(input.permissionDenies),
            },
            include: { invitedBy: { select: { id: true, name: true, email: true } } },
        });
        const loginUrl = `${(0, tenant_util_1.tenantWebUrl)(org.slug)}/login`;
        const roleLabel = customRole?.name ?? ROLE_LABELS[systemRole] ?? systemRole;
        const emailResult = await this.email.sendTenantInviteEmail({
            to: email,
            ownerName: input.name.trim(),
            companyName: org.name,
            loginUrl,
            email,
            tempPassword,
            roleLabel,
        });
        this.logger.log(`Invited ${email} to ${org.slug} as ${roleLabel} (emailSent=${emailResult.sent})`);
        this.emitSafe(this.notifications.notifyUsersWithPermission({
            organizationId,
            type: 'system',
            title: 'Team invite sent',
            body: `${input.name.trim()} (${email}) was invited as ${roleLabel}.`,
            href: '/dashboard/users',
            excludeUserId: user.id,
        }));
        // CRM user = company person → always provision HR employee profile
        await this.hrPeople.ensureEmployeeForUser(organizationId, {
            id: user.id,
            name: user.name,
            email: user.email,
        });
        return this.toTenantUser(user);
    }
    async resendInvite(organizationId, userId) {
        const org = await this.prisma.organization.findFirst({
            where: { id: organizationId, slug: { not: 'platform' } },
        });
        if (!org) {
            throw new common_1.NotFoundException('Organization not found');
        }
        const user = await this.prisma.user.findFirst({
            where: { id: userId, organizationId },
            include: {
                invitedBy: { select: { id: true, name: true, email: true } },
                customRole: { select: { name: true } },
            },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        if (user.status !== 'invited') {
            throw new common_1.BadRequestException('Only invited users can be resent an invite');
        }
        const tempPassword = (0, node_crypto_1.randomBytes)(4).toString('hex') + 'A1!';
        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                passwordHash: await bcrypt.hash(tempPassword, 12),
                inviteTempPassword: tempPassword,
            },
            include: {
                invitedBy: { select: { id: true, name: true, email: true } },
                customRole: { select: { name: true } },
            },
        });
        const loginUrl = `${(0, tenant_util_1.tenantWebUrl)(org.slug)}/login`;
        const roleLabel = updated.customRole?.name ??
            ROLE_LABELS[updated.systemRole] ??
            updated.systemRole;
        const emailResult = await this.email.sendTenantInviteEmail({
            to: updated.email,
            ownerName: updated.name,
            companyName: org.name,
            loginUrl,
            email: updated.email,
            tempPassword,
            roleLabel,
        });
        this.logger.log(`Resent invite to ${updated.email} on ${org.slug} (emailSent=${emailResult.sent})`);
        return this.toTenantUser(updated);
    }
    async updateUser(organizationId, userId, patch) {
        const user = await this.requireOrgUser(organizationId, userId);
        if (patch.systemRole === 'super_admin') {
            throw new common_1.BadRequestException('Cannot set super admin role');
        }
        if (patch.teamId) {
            const team = await this.prisma.team.findFirst({
                where: { id: patch.teamId, organizationId },
            });
            if (!team) {
                throw new common_1.BadRequestException('Team not found in this organization');
            }
        }
        let nextRole = patch.systemRole && isTenantRole(patch.systemRole) ? patch.systemRole : undefined;
        if (patch.customRoleId?.startsWith('system:')) {
            const role = patch.customRoleId.slice('system:'.length);
            if (isTenantRole(role)) {
                nextRole = role;
            }
        }
        const customRoleId = patch.customRoleId === undefined
            ? undefined
            : (await this.resolveCustomRole(organizationId, patch.customRoleId))?.id ?? null;
        const dialerAgentEmail = patch.dialerAgentEmail === undefined
            ? undefined
            : patch.dialerAgentEmail == null || !patch.dialerAgentEmail.trim()
                ? null
                : patch.dialerAgentEmail.trim().toLowerCase();
        const updated = await this.prisma.user.update({
            where: { id: user.id },
            data: {
                name: patch.name?.trim() ?? undefined,
                systemRole: nextRole ?? undefined,
                customRoleId,
                permissionGrants: patch.permissionGrants === undefined
                    ? undefined
                    : normalizePermissions(patch.permissionGrants),
                permissionDenies: patch.permissionDenies === undefined
                    ? undefined
                    : normalizePermissions(patch.permissionDenies),
                teamId: patch.teamId === undefined ? undefined : patch.teamId,
                dialerAgentEmail,
            },
            include: { invitedBy: { select: { id: true, name: true, email: true } } },
        });
        // Click-to-call dials the employee Work email — keep HR profile in sync.
        if (dialerAgentEmail !== undefined) {
            await this.prisma.attendanceEmployee.updateMany({
                where: { organizationId, userId: user.id },
                data: { email: dialerAgentEmail },
            });
        }
        return this.toTenantUser(updated);
    }
    async updateUserStatus(organizationId, userId, status) {
        const user = await this.requireOrgUser(organizationId, userId);
        const updated = await this.prisma.user.update({
            where: { id: user.id },
            data: { status },
            include: { invitedBy: { select: { id: true, name: true, email: true } } },
        });
        const verb = status === 'suspended' ? 'suspended' : 'reactivated';
        this.emitSafe(this.notifications.create({
            organizationId,
            userId: updated.id,
            type: 'system',
            title: `Account ${verb}`,
            body: status === 'suspended'
                ? 'Your account was suspended. Contact an organization admin if this is unexpected.'
                : 'Your account was reactivated. You can sign in again.',
            href: '/dashboard/settings/security',
        }));
        this.emitSafe(this.notifications.notifyUsersWithPermission({
            organizationId,
            type: 'system',
            title: `User ${verb}`,
            body: `${updated.name} (${updated.email}) was ${verb}.`,
            href: '/dashboard/users',
            excludeUserId: updated.id,
        }));
        return this.toTenantUser(updated);
    }
    async deleteUser(organizationId, userId, actorUserId) {
        if (userId === actorUserId) {
            throw new common_1.BadRequestException('You cannot delete your own account');
        }
        const user = await this.requireOrgUser(organizationId, userId);
        if (user.systemRole === 'org_admin') {
            const adminCount = await this.prisma.user.count({
                where: { organizationId, systemRole: 'org_admin', status: { not: 'suspended' } },
            });
            if (adminCount <= 1) {
                throw new common_1.BadRequestException('Cannot delete the last organization admin');
            }
        }
        if (user.status !== 'invited') {
            throw new common_1.BadRequestException('Only invited users who never activated can be permanently deleted. Suspend active users instead.');
        }
        const ledTeams = await this.prisma.team.findMany({
            where: { organizationId, leaderUserId: userId },
        });
        if (ledTeams.length) {
            throw new common_1.BadRequestException('Reassign or delete teams this user leads before deleting them');
        }
        await this.prisma.user.delete({ where: { id: userId } });
        return true;
    }
    async bulkUsers(organizationId, actorUserId, input) {
        const uniqueIds = [...new Set(input.userIds.filter(Boolean))];
        if (!uniqueIds.length) {
            throw new common_1.BadRequestException('No users selected');
        }
        let processed = 0;
        if (input.action === 'set_role') {
            if (!input.customRoleId) {
                throw new common_1.BadRequestException('customRoleId is required for set_role');
            }
            for (const userId of uniqueIds) {
                await this.updateUser(organizationId, userId, {
                    customRoleId: input.customRoleId,
                    systemRole: input.customRoleId.startsWith('system:')
                        ? input.customRoleId.slice('system:'.length)
                        : undefined,
                });
                processed += 1;
            }
            return { processed };
        }
        for (const userId of uniqueIds) {
            if (input.action === 'suspend') {
                await this.updateUserStatus(organizationId, userId, 'suspended');
                processed += 1;
            }
            else if (input.action === 'activate') {
                await this.updateUserStatus(organizationId, userId, 'active');
                processed += 1;
            }
            else if (input.action === 'delete') {
                await this.deleteUser(organizationId, userId, actorUserId);
                processed += 1;
            }
        }
        return { processed };
    }
    async listRoles(organizationId) {
        const custom = await this.prisma.customRole.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
        });
        return custom.map((row) => this.toCustomRole(row));
    }
    async createRole(organizationId, input) {
        const name = input.name.trim();
        if (!name) {
            throw new common_1.BadRequestException('Role name is required');
        }
        const existing = await this.prisma.customRole.findFirst({
            where: { organizationId, name },
        });
        if (existing) {
            throw new common_1.BadRequestException('A role with this name already exists');
        }
        const orderAccess = (0, order_access_acl_1.normalizeOrderAccess)(input.orderAccess);
        const row = await this.prisma.customRole.create({
            data: {
                organizationId,
                name,
                description: input.description?.trim() || null,
                permissions: normalizePermissions(input.permissions),
                dashboardTemplate: normalizeDashboardTemplate(input.dashboardTemplate) ?? null,
                restrictOrderAccess: orderAccess.restricted,
                allowedOrderAccessSlugs: orderAccess.allowedSlugs,
                orderAssignedOnly: Boolean(orderAccess.assignedOnly),
                customerAssignedOnly: Boolean(input.customerAccess?.assignedOnly),
            },
        });
        return this.toCustomRole(row);
    }
    async updateRole(organizationId, roleId, patch) {
        if (roleId.startsWith('system:')) {
            throw new common_1.BadRequestException('System roles cannot be edited');
        }
        const role = await this.prisma.customRole.findFirst({
            where: { id: roleId, organizationId },
        });
        if (!role) {
            throw new common_1.NotFoundException('Role not found');
        }
        if (patch.name?.trim() && patch.name.trim() !== role.name) {
            const clash = await this.prisma.customRole.findFirst({
                where: { organizationId, name: patch.name.trim(), NOT: { id: roleId } },
            });
            if (clash) {
                throw new common_1.BadRequestException('A role with this name already exists');
            }
        }
        const orderAccess = patch.orderAccess === undefined
            ? null
            : (0, order_access_acl_1.normalizeOrderAccess)(patch.orderAccess);
        const customerAccess = patch.customerAccess === undefined
            ? null
            : {
                assignedOnly: Boolean(patch.customerAccess.assignedOnly),
            };
        const updated = await this.prisma.customRole.update({
            where: { id: roleId },
            data: {
                name: patch.name?.trim() ?? undefined,
                description: patch.description === undefined ? undefined : patch.description.trim() || null,
                permissions: patch.permissions === undefined
                    ? undefined
                    : normalizePermissions(patch.permissions),
                dashboardTemplate: patch.dashboardTemplate === undefined
                    ? undefined
                    : normalizeDashboardTemplate(patch.dashboardTemplate) ?? null,
                ...(orderAccess
                    ? {
                        restrictOrderAccess: orderAccess.restricted,
                        allowedOrderAccessSlugs: orderAccess.allowedSlugs,
                        orderAssignedOnly: Boolean(orderAccess.assignedOnly),
                    }
                    : {}),
                ...(customerAccess
                    ? {
                        customerAssignedOnly: customerAccess.assignedOnly,
                    }
                    : {}),
            },
        });
        return this.toCustomRole(updated);
    }
    async deleteRole(organizationId, roleId) {
        if (roleId.startsWith('system:')) {
            throw new common_1.BadRequestException('System roles cannot be deleted');
        }
        const role = await this.prisma.customRole.findFirst({
            where: { id: roleId, organizationId },
        });
        if (!role) {
            return false;
        }
        const assigned = await this.prisma.user.count({
            where: { organizationId, customRoleId: roleId },
        });
        if (assigned > 0) {
            throw new common_1.BadRequestException(`Cannot delete role — ${assigned} user(s) still assigned. Reassign them first.`);
        }
        await this.prisma.customRole.delete({ where: { id: roleId } });
        return true;
    }
    async listPresets(organizationId) {
        await this.prisma.permissionPreset.deleteMany({
            where: {
                organizationId,
                name: { in: LEGACY_SEEDED_PRESET_NAMES },
            },
        });
        const rows = await this.prisma.permissionPreset.findMany({
            where: { organizationId },
            orderBy: { name: 'asc' },
        });
        return rows.map((row) => this.toPreset(row));
    }
    async createPreset(organizationId, input) {
        const name = input.name.trim();
        if (!name) {
            throw new common_1.BadRequestException('Preset name is required');
        }
        const existing = await this.prisma.permissionPreset.findFirst({
            where: { organizationId, name },
        });
        if (existing) {
            throw new common_1.BadRequestException('A preset with this name already exists');
        }
        const row = await this.prisma.permissionPreset.create({
            data: {
                organizationId,
                name,
                description: input.description?.trim() || null,
                permissions: normalizePermissions(input.permissions),
                dashboardTemplate: normalizeDashboardTemplate(input.dashboardTemplate) ?? null,
            },
        });
        return this.toPreset(row);
    }
    async updatePreset(organizationId, presetId, input) {
        const preset = await this.prisma.permissionPreset.findFirst({
            where: { id: presetId, organizationId },
        });
        if (!preset) {
            throw new common_1.NotFoundException('Preset not found');
        }
        if (input.name?.trim() && input.name.trim() !== preset.name) {
            const clash = await this.prisma.permissionPreset.findFirst({
                where: { organizationId, name: input.name.trim(), NOT: { id: presetId } },
            });
            if (clash) {
                throw new common_1.BadRequestException('A preset with this name already exists');
            }
        }
        const updated = await this.prisma.permissionPreset.update({
            where: { id: presetId },
            data: {
                name: input.name?.trim() ?? undefined,
                description: input.description === undefined ? undefined : input.description.trim() || null,
                permissions: input.permissions === undefined
                    ? undefined
                    : normalizePermissions(input.permissions),
                dashboardTemplate: input.dashboardTemplate === undefined
                    ? undefined
                    : normalizeDashboardTemplate(input.dashboardTemplate) ?? null,
            },
        });
        return this.toPreset(updated);
    }
    async deletePreset(organizationId, presetId) {
        const preset = await this.prisma.permissionPreset.findFirst({
            where: { id: presetId, organizationId },
        });
        if (!preset) {
            return false;
        }
        await this.prisma.permissionPreset.delete({ where: { id: presetId } });
        return true;
    }
    async listTeams(organizationId) {
        const teams = await this.prisma.team.findMany({
            where: { organizationId },
            include: { members: { select: { id: true } } },
            orderBy: { createdAt: 'asc' },
        });
        return teams.map((team) => ({
            id: team.id,
            organizationId: team.organizationId,
            name: team.name,
            leaderUserId: team.leaderUserId,
            memberUserIds: team.members.map((m) => m.id).filter((id) => id !== team.leaderUserId),
            createdAt: team.createdAt.toISOString(),
        }));
    }
    async createTeam(organizationId, input) {
        await this.assertUsersInOrg(organizationId, [input.leaderUserId, ...input.memberUserIds]);
        const memberIds = input.memberUserIds.filter((id) => id !== input.leaderUserId);
        const team = await this.prisma.team.create({
            data: {
                organizationId,
                name: input.name.trim(),
                leaderUserId: input.leaderUserId,
            },
        });
        await this.syncTeamMembers(organizationId, team.id, input.leaderUserId, memberIds);
        return {
            id: team.id,
            organizationId,
            name: team.name,
            leaderUserId: team.leaderUserId,
            memberUserIds: memberIds,
            createdAt: team.createdAt.toISOString(),
        };
    }
    async updateTeam(organizationId, teamId, patch) {
        const team = await this.prisma.team.findFirst({
            where: { id: teamId, organizationId },
        });
        if (!team) {
            throw new common_1.NotFoundException('Team not found');
        }
        const leaderUserId = patch.leaderUserId ?? team.leaderUserId;
        let nextMembers;
        if (patch.memberUserIds !== undefined) {
            nextMembers = patch.memberUserIds.filter((id) => id !== leaderUserId);
        }
        else {
            const current = await this.prisma.user.findMany({
                where: { organizationId, teamId, id: { not: leaderUserId } },
                select: { id: true },
            });
            nextMembers = current.map((u) => u.id);
        }
        await this.assertUsersInOrg(organizationId, [leaderUserId, ...nextMembers]);
        const updated = await this.prisma.team.update({
            where: { id: teamId },
            data: {
                name: patch.name?.trim() ?? undefined,
                leaderUserId,
            },
        });
        await this.syncTeamMembers(organizationId, teamId, leaderUserId, nextMembers);
        return {
            id: updated.id,
            organizationId,
            name: updated.name,
            leaderUserId: updated.leaderUserId,
            memberUserIds: nextMembers,
            createdAt: updated.createdAt.toISOString(),
        };
    }
    async deleteTeam(organizationId, teamId) {
        const team = await this.prisma.team.findFirst({
            where: { id: teamId, organizationId },
        });
        if (!team) {
            return false;
        }
        await this.prisma.user.updateMany({
            where: { organizationId, teamId },
            data: { teamId: null },
        });
        await this.prisma.team.delete({ where: { id: teamId } });
        return true;
    }
    resolveSystemRole(input) {
        if (input.customRoleId?.startsWith('system:')) {
            const role = input.customRoleId.slice('system:'.length);
            if (isTenantRole(role)) {
                return role;
            }
        }
        if (input.systemRole && isTenantRole(input.systemRole)) {
            return input.systemRole;
        }
        return 'sales_rep';
    }
    /** System role ids are not FKs — only real CustomRole UUIDs are stored. */
    async resolveCustomRole(organizationId, customRoleId) {
        if (!customRoleId || customRoleId.startsWith('system:')) {
            return null;
        }
        const role = await this.prisma.customRole.findFirst({
            where: { id: customRoleId, organizationId },
        });
        if (!role) {
            throw new common_1.BadRequestException('Custom role not found in this organization');
        }
        return { id: role.id, name: role.name };
    }
    async requireOrgUser(organizationId, userId) {
        const user = await this.prisma.user.findFirst({
            where: { id: userId, organizationId },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found');
        }
        return user;
    }
    async assertUsersInOrg(organizationId, userIds) {
        const unique = [...new Set(userIds.filter(Boolean))];
        if (!unique.length) {
            return;
        }
        const count = await this.prisma.user.count({
            where: { organizationId, id: { in: unique } },
        });
        if (count !== unique.length) {
            throw new common_1.BadRequestException('One or more users do not belong to this organization');
        }
    }
    async syncTeamMembers(organizationId, teamId, leaderUserId, memberIds) {
        await this.prisma.user.updateMany({
            where: {
                organizationId,
                teamId,
                id: { notIn: [leaderUserId, ...memberIds] },
            },
            data: { teamId: null },
        });
        const leader = await this.prisma.user.findUnique({ where: { id: leaderUserId } });
        if (!leader) {
            throw new common_1.BadRequestException('Team leader not found');
        }
        await this.prisma.user.update({
            where: { id: leaderUserId },
            data: { teamId },
        });
        for (const memberId of memberIds) {
            await this.prisma.user.update({
                where: { id: memberId },
                data: { teamId },
            });
        }
    }
    toCustomRole(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            name: row.name,
            description: row.description ?? undefined,
            permissions: normalizePermissions(row.permissions),
            dashboardTemplate: normalizeDashboardTemplate(row.dashboardTemplate),
            orderAccess: (0, order_access_acl_1.orderAccessFromRoleRow)(row),
            customerAccess: {
                assignedOnly: Boolean(row.customerAssignedOnly),
            },
            isSystem: false,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    toPreset(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            name: row.name,
            description: row.description ?? undefined,
            permissions: normalizePermissions(row.permissions),
            dashboardTemplate: normalizeDashboardTemplate(row.dashboardTemplate),
            isSystem: false,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
        };
    }
    toTenantUser(row) {
        return {
            id: row.id,
            organizationId: row.organizationId,
            name: row.name,
            email: row.email,
            systemRole: row.systemRole,
            customRoleId: row.customRoleId ?? undefined,
            permissionGrants: normalizePermissions(row.permissionGrants),
            permissionDenies: normalizePermissions(row.permissionDenies),
            status: row.status,
            lastSeenAt: row.lastSeenAt?.toISOString(),
            teamId: row.teamId ?? undefined,
            dialerAgentEmail: row.dialerAgentEmail ?? null,
            invitedByUserId: row.invitedByUserId ?? undefined,
            invitedBy: row.invitedBy ?? null,
        };
    }
};
exports.RbacService = RbacService;
exports.RbacService = RbacService = RbacService_1 = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        email_service_1.EmailService,
        notifications_service_1.NotificationsService,
        hr_people_service_1.HrPeopleService])
], RbacService);
