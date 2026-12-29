"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionResolverService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const types_1 = require("@laam/types");
const effective_permissions_1 = require("./effective-permissions");
const customer_access_acl_1 = require("./customer-access-acl");
const order_access_acl_1 = require("./order-access-acl");
const prisma_service_1 = require("../prisma/prisma.service");
let PermissionResolverService = class PermissionResolverService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async resolveForUserId(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            include: { customRole: true },
        });
        if (!user) {
            return [];
        }
        return this.resolveFromUserRow(user);
    }
    async resolveFromUserRow(user) {
        let customRolePermissions;
        if (user.customRole?.permissions?.length) {
            customRolePermissions = user.customRole.permissions.filter(effective_permissions_1.isValidPermission);
        }
        else if (user.customRoleId && !user.customRoleId.startsWith('system:')) {
            const role = await this.prisma.customRole.findUnique({
                where: { id: user.customRoleId },
            });
            if (role) {
                customRolePermissions = role.permissions.filter(effective_permissions_1.isValidPermission);
            }
        }
        return (0, effective_permissions_1.resolveUserPermissions)({
            role: user.systemRole,
            customRolePermissions,
            permissionGrants: user.permissionGrants,
            permissionDenies: user.permissionDenies,
        });
    }
    async resolveOrderAccessForUserId(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            include: {
                customRole: {
                    select: {
                        restrictOrderAccess: true,
                        allowedOrderAccessSlugs: true,
                        orderAssignedOnly: true,
                    },
                },
            },
        });
        if (!user)
            return { ...order_access_acl_1.UNRESTRICTED_ORDER_ACCESS };
        if (user.systemRole === 'org_admin' || user.systemRole === 'super_admin') {
            return { ...order_access_acl_1.UNRESTRICTED_ORDER_ACCESS };
        }
        return (0, order_access_acl_1.orderAccessFromRoleRow)(user.customRole);
    }
    async resolveCustomerAccessForUserId(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            include: {
                customRole: {
                    select: { customerAssignedOnly: true },
                },
            },
        });
        if (!user)
            return { ...types_1.UNRESTRICTED_CUSTOMER_ACCESS };
        if (user.systemRole === 'org_admin' || user.systemRole === 'super_admin') {
            return { ...types_1.UNRESTRICTED_CUSTOMER_ACCESS };
        }
        return (0, customer_access_acl_1.customerAccessFromRoleRow)(user.customRole);
    }
    async userHasPermission(userId, required, match = 'any') {
        const permissions = await this.resolveForUserId(userId);
        return (0, effective_permissions_1.hasPermission)(permissions, required, match);
    }
};
exports.PermissionResolverService = PermissionResolverService;
exports.PermissionResolverService = PermissionResolverService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PermissionResolverService);
