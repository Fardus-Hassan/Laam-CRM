"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NavBadgesController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const accounting_service_1 = require("./accounting.service");
const attendance_service_1 = require("./attendance.service");
const employee_self_service_service_1 = require("./employee-self-service.service");
const leave_service_1 = require("./leave.service");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const courier_hub_service_1 = require("./courier-hub.service");
const followups_service_1 = require("./followups.service");
const inventory_catalog_service_1 = require("./inventory-catalog.service");
const inventory_operations_service_1 = require("./inventory-operations.service");
const security_blocks_service_1 = require("./security-blocks.service");
const support_service_1 = require("./support.service");
const tasks_service_1 = require("./tasks.service");
let NavBadgesController = class NavBadgesController {
    constructor(courierHub, followups, tasks, accounting, inventory, inventoryOps, support, securityBlocks, attendance, leave, selfService, permissions) {
        this.courierHub = courierHub;
        this.followups = followups;
        this.tasks = tasks;
        this.accounting = accounting;
        this.inventory = inventory;
        this.inventoryOps = inventoryOps;
        this.support = support;
        this.securityBlocks = securityBlocks;
        this.attendance = attendance;
        this.leave = leave;
        this.selfService = selfService;
        this.permissions = permissions;
    }
    async profileRequestsCount(orgId, userId) {
        const perms = await this.permissions.resolveForUserId(userId);
        if (!perms.includes('attendance.manage') && !perms.includes('settings.manage')) {
            return 0;
        }
        return this.selfService.pendingCount(orgId);
    }
    async badges(user) {
        const orgId = user.organizationId;
        if (!orgId) {
            return {
                followups: 0,
                tasks: 0,
                receivables: 0,
                blocked: 0,
                courier: 0,
                support: 0,
                lowStock: 0,
                attendance: 0,
                corrections: 0,
                leave: 0,
                profileRequests: 0,
                purchaseApprovals: 0,
            };
        }
        const [followups, tasks, receivables, blocked, courier, support, lowStock, attendance, corrections, leave, profileRequests, purchaseApprovals,] = await Promise.all([
            this.followups.todayDueCount(orgId).catch(() => 0),
            this.tasks.todayOpenCount(orgId).catch(() => 0),
            this.accounting.openReceivablesCount(orgId).catch(() => 0),
            this.securityBlocks.activeCount(orgId).catch(() => 0),
            this.courierHub.readyCount(orgId).catch(() => 0),
            this.support.openCount(orgId).catch(() => 0),
            this.inventory.lowStockCount(orgId).catch(() => 0),
            this.attendance.todayAlertBadgeCount(orgId).catch(() => 0),
            this.attendance.pendingCorrectionCount(orgId).catch(() => 0),
            this.leave.pendingCount(orgId, user.userId).catch(() => 0),
            this.profileRequestsCount(orgId, user.userId).catch(() => 0),
            this.inventoryOps.pendingPurchaseApprovalsCount(orgId).catch(() => 0),
        ]);
        return {
            followups,
            tasks,
            receivables,
            blocked,
            courier,
            support,
            lowStock,
            attendance,
            corrections,
            leave,
            profileRequests,
            purchaseApprovals,
        };
    }
};
exports.NavBadgesController = NavBadgesController;
tslib_1.__decorate([
    (0, common_1.Get)('badges'),
    (0, decorators_1.RequirePermissions)('orders.view', 'courier.view', 'courier.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Sidebar badge counts' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], NavBadgesController.prototype, "badges", null);
exports.NavBadgesController = NavBadgesController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Navigation'),
    (0, common_1.Controller)('crm/nav'),
    tslib_1.__metadata("design:paramtypes", [courier_hub_service_1.CourierHubService,
        followups_service_1.FollowupsService,
        tasks_service_1.TasksService,
        accounting_service_1.AccountingService,
        inventory_catalog_service_1.InventoryCatalogService,
        inventory_operations_service_1.InventoryOperationsService,
        support_service_1.SupportService,
        security_blocks_service_1.SecurityBlocksService,
        attendance_service_1.AttendanceService,
        leave_service_1.LeaveService,
        employee_self_service_service_1.EmployeeSelfServiceService,
        permission_resolver_service_1.PermissionResolverService])
], NavBadgesController);
