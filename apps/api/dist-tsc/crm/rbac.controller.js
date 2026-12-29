"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RbacController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const rbac_service_1 = require("./rbac.service");
const TENANT_ROLE_VALUES = [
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
class CreateUserDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateUserDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsEmail)(),
    tslib_1.__metadata("design:type", String)
], CreateUserDto.prototype, "email", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(TENANT_ROLE_VALUES),
    tslib_1.__metadata("design:type", String)
], CreateUserDto.prototype, "systemRole", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateUserDto.prototype, "customRoleId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateUserDto.prototype, "permissionGrants", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateUserDto.prototype, "permissionDenies", void 0);
class UpdateUserDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateUserDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(TENANT_ROLE_VALUES),
    tslib_1.__metadata("design:type", String)
], UpdateUserDto.prototype, "systemRole", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateUserDto.prototype, "customRoleId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateUserDto.prototype, "permissionGrants", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateUserDto.prototype, "permissionDenies", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    tslib_1.__metadata("design:type", Object)
], UpdateUserDto.prototype, "teamId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateUserDto.prototype, "dialerAgentEmail", void 0);
class UpdateUserStatusDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['active', 'suspended']),
    tslib_1.__metadata("design:type", String)
], UpdateUserStatusDto.prototype, "status", void 0);
class BulkUsersDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsUUID)('4', { each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkUsersDto.prototype, "userIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['suspend', 'activate', 'delete', 'set_role']),
    tslib_1.__metadata("design:type", String)
], BulkUsersDto.prototype, "action", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], BulkUsersDto.prototype, "customRoleId", void 0);
class CreateTeamDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateTeamDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsUUID)(),
    tslib_1.__metadata("design:type", String)
], CreateTeamDto.prototype, "leaderUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsUUID)('4', { each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateTeamDto.prototype, "memberUserIds", void 0);
class UpdateTeamDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateTeamDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    tslib_1.__metadata("design:type", String)
], UpdateTeamDto.prototype, "leaderUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsUUID)('4', { each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateTeamDto.prototype, "memberUserIds", void 0);
class CreateRoleDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreateRoleDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateRoleDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateRoleDto.prototype, "permissions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)([
        'platform',
        'executive',
        'sales_head',
        'team_leader',
        'agent',
        'marketing',
        'support',
        'finance',
        'default',
    ]),
    tslib_1.__metadata("design:type", String)
], CreateRoleDto.prototype, "dashboardTemplate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], CreateRoleDto.prototype, "orderAccess", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], CreateRoleDto.prototype, "customerAccess", void 0);
class UpdateRoleDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdateRoleDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateRoleDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateRoleDto.prototype, "permissions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)([
        'platform',
        'executive',
        'sales_head',
        'team_leader',
        'agent',
        'marketing',
        'support',
        'finance',
        'default',
    ]),
    tslib_1.__metadata("design:type", Object)
], UpdateRoleDto.prototype, "dashboardTemplate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpdateRoleDto.prototype, "orderAccess", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    tslib_1.__metadata("design:type", Object)
], UpdateRoleDto.prototype, "customerAccess", void 0);
class CreatePresetDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], CreatePresetDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreatePresetDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreatePresetDto.prototype, "permissions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)([
        'platform',
        'executive',
        'sales_head',
        'team_leader',
        'agent',
        'marketing',
        'support',
        'finance',
        'default',
    ]),
    tslib_1.__metadata("design:type", String)
], CreatePresetDto.prototype, "dashboardTemplate", void 0);
class UpdatePresetDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpdatePresetDto.prototype, "name", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdatePresetDto.prototype, "description", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdatePresetDto.prototype, "permissions", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)([
        'platform',
        'executive',
        'sales_head',
        'team_leader',
        'agent',
        'marketing',
        'support',
        'finance',
        'default',
    ]),
    tslib_1.__metadata("design:type", Object)
], UpdatePresetDto.prototype, "dashboardTemplate", void 0);
let RbacController = class RbacController {
    constructor(rbac) {
        this.rbac = rbac;
    }
    listUsers(user, q, status, offset, limit) {
        this.rbac.assertOrgAccess(user.organizationId);
        const parsedLimit = limit ? Number.parseInt(limit, 10) : undefined;
        if (parsedLimit && Number.isFinite(parsedLimit)) {
            const parsedOffset = offset ? Number.parseInt(offset, 10) : 0;
            const statusFilter = status === 'active' || status === 'invited' || status === 'suspended'
                ? status
                : undefined;
            return this.rbac.listUsersPage(user.organizationId, {
                q: q?.trim() || undefined,
                status: statusFilter,
                offset: Number.isFinite(parsedOffset) ? parsedOffset : 0,
                limit: parsedLimit,
            });
        }
        return this.rbac.listUsers(user.organizationId);
    }
    createUser(user, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.createUser(user.organizationId, {
            name: body.name,
            email: body.email,
            systemRole: body.systemRole ?? 'sales_rep',
            customRoleId: body.customRoleId,
            permissionGrants: (body.permissionGrants ?? []),
            permissionDenies: (body.permissionDenies ?? []),
        }, user.userId);
    }
    resendInvite(user, id) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.resendInvite(user.organizationId, id);
    }
    bulkUsers(user, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.bulkUsers(user.organizationId, user.userId, body);
    }
    updateUser(user, id, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.updateUser(user.organizationId, id, {
            name: body.name,
            systemRole: body.systemRole,
            customRoleId: body.customRoleId,
            permissionGrants: body.permissionGrants,
            permissionDenies: body.permissionDenies,
            teamId: body.teamId,
            dialerAgentEmail: body.dialerAgentEmail,
        });
    }
    updateUserStatus(user, id, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.updateUserStatus(user.organizationId, id, body.status);
    }
    async deleteUser(user, id) {
        this.rbac.assertOrgAccess(user.organizationId);
        const deleted = await this.rbac.deleteUser(user.organizationId, id, user.userId);
        return { deleted };
    }
    listRoles(user) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.listRoles(user.organizationId);
    }
    createRole(user, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.createRole(user.organizationId, body);
    }
    updateRole(user, id, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.updateRole(user.organizationId, id, body);
    }
    async deleteRole(user, id) {
        this.rbac.assertOrgAccess(user.organizationId);
        const deleted = await this.rbac.deleteRole(user.organizationId, id);
        return { deleted };
    }
    listPresets(user) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.listPresets(user.organizationId);
    }
    createPreset(user, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.createPreset(user.organizationId, body);
    }
    updatePreset(user, id, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.updatePreset(user.organizationId, id, body);
    }
    async deletePreset(user, id) {
        this.rbac.assertOrgAccess(user.organizationId);
        const deleted = await this.rbac.deletePreset(user.organizationId, id);
        return { deleted };
    }
    listTeams(user) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.listTeams(user.organizationId);
    }
    createTeam(user, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.createTeam(user.organizationId, {
            name: body.name,
            leaderUserId: body.leaderUserId,
            memberUserIds: body.memberUserIds ?? [],
        });
    }
    updateTeam(user, id, body) {
        this.rbac.assertOrgAccess(user.organizationId);
        return this.rbac.updateTeam(user.organizationId, id, {
            name: body.name,
            leaderUserId: body.leaderUserId,
            memberUserIds: body.memberUserIds,
        });
    }
    async deleteTeam(user, id) {
        this.rbac.assertOrgAccess(user.organizationId);
        const deleted = await this.rbac.deleteTeam(user.organizationId, id);
        return { deleted };
    }
};
exports.RbacController = RbacController;
tslib_1.__decorate([
    (0, common_1.Get)('users'),
    (0, decorators_1.RequirePermissions)('users.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('q')),
    tslib_1.__param(2, (0, common_1.Query)('status')),
    tslib_1.__param(3, (0, common_1.Query)('offset')),
    tslib_1.__param(4, (0, common_1.Query)('limit')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "listUsers", null);
tslib_1.__decorate([
    (0, common_1.Post)('users'),
    (0, decorators_1.RequirePermissions)('users.manage', 'users.invite'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateUserDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "createUser", null);
tslib_1.__decorate([
    (0, common_1.Post)('users/:id/resend-invite'),
    (0, decorators_1.RequirePermissions)('users.manage', 'users.invite'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "resendInvite", null);
tslib_1.__decorate([
    (0, common_1.Post)('users/bulk'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkUsersDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "bulkUsers", null);
tslib_1.__decorate([
    (0, common_1.Patch)('users/:id'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateUserDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "updateUser", null);
tslib_1.__decorate([
    (0, common_1.Patch)('users/:id/status'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateUserStatusDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "updateUserStatus", null);
tslib_1.__decorate([
    (0, common_1.Delete)('users/:id'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RbacController.prototype, "deleteUser", null);
tslib_1.__decorate([
    (0, common_1.Get)('roles'),
    (0, decorators_1.RequirePermissions)('roles.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "listRoles", null);
tslib_1.__decorate([
    (0, common_1.Post)('roles'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateRoleDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "createRole", null);
tslib_1.__decorate([
    (0, common_1.Patch)('roles/:id'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateRoleDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "updateRole", null);
tslib_1.__decorate([
    (0, common_1.Delete)('roles/:id'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RbacController.prototype, "deleteRole", null);
tslib_1.__decorate([
    (0, common_1.Get)('permission-presets'),
    (0, decorators_1.RequirePermissions)('roles.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "listPresets", null);
tslib_1.__decorate([
    (0, common_1.Post)('permission-presets'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreatePresetDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "createPreset", null);
tslib_1.__decorate([
    (0, common_1.Patch)('permission-presets/:id'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdatePresetDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "updatePreset", null);
tslib_1.__decorate([
    (0, common_1.Delete)('permission-presets/:id'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RbacController.prototype, "deletePreset", null);
tslib_1.__decorate([
    (0, common_1.Get)('teams'),
    (0, decorators_1.RequirePermissions)('users.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "listTeams", null);
tslib_1.__decorate([
    (0, common_1.Post)('teams'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateTeamDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "createTeam", null);
tslib_1.__decorate([
    (0, common_1.Patch)('teams/:id'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateTeamDto]),
    tslib_1.__metadata("design:returntype", void 0)
], RbacController.prototype, "updateTeam", null);
tslib_1.__decorate([
    (0, common_1.Delete)('teams/:id'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RbacController.prototype, "deleteTeam", null);
exports.RbacController = RbacController = tslib_1.__decorate([
    (0, common_1.Controller)('crm'),
    tslib_1.__metadata("design:paramtypes", [rbac_service_1.RbacService])
], RbacController);
