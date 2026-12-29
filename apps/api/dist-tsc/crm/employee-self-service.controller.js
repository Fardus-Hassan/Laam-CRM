"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeSelfServiceController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const attendance_service_1 = require("./attendance.service");
const employee_self_service_service_1 = require("./employee-self-service.service");
const payroll_service_1 = require("./payroll.service");
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
let EmployeeSelfServiceController = class EmployeeSelfServiceController {
    constructor(selfService, attendance, payroll) {
        this.selfService = selfService;
        this.attendance = attendance;
        this.payroll = payroll;
    }
    getSettings(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.getHrSettings(user.organizationId);
    }
    updateSettings(user, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.updateSettings(user.organizationId, user.userId, types_1.updateEmployeeSelfServiceSettingsPayloadSchema.parse(body));
    }
    async me(user) {
        this.attendance.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const [settings, pending] = await Promise.all([
            this.selfService.getSettings(orgId),
            this.selfService.getMyPending(orgId, user.userId),
        ]);
        const options = await this.selfService.getMeOptions(orgId, user.userId, settings.fieldModes, (employeeId) => this.payroll.getSelfServiceSalary(orgId, employeeId));
        return { settings, pending, options };
    }
    myRequests(user, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.listMyRequests(user.organizationId, user.userId, {
            page: page ? Number(page) : 1,
            pageSize: pageSize ? Number(pageSize) : 10,
        });
    }
    updateMyProfile(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        return this.selfService.updateMyProfile(orgId, user.userId, types_1.updateMyProfilePayloadSchema.parse(body), {
            // null actor: the self-service history row is written by the caller.
            updateEmployee: (employeeId, payload) => this.attendance.updateEmployee(orgId, employeeId, payload, null),
            salaryBlockedReason: (employeeId, gross) => this.payroll.selfServiceSalaryBlockedReason(orgId, employeeId, gross),
            setGross: (employeeId, gross) => this.payroll.setGrossFromSelfService(orgId, employeeId, gross),
        });
    }
    getMyRoster(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.getMyRoster(user.organizationId, user.userId);
    }
    updateMyRoster(user, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.updateMyRoster(user.organizationId, user.userId, types_1.updateMyRosterPayloadSchema.parse(body));
    }
    getEmployeeRoster(user, employeeId) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.getEmployeeRoster(user.organizationId, employeeId);
    }
    updateEmployeeRoster(user, employeeId, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.updateEmployeeRoster(user.organizationId, employeeId, user.userId, types_1.updateMyRosterPayloadSchema.parse(body));
    }
    uploadMyPhoto(user, file) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.uploadMyPhoto(user.organizationId, user.userId, file);
    }
    cancelMyRequest(user, id) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.cancelMyRequest(user.organizationId, user.userId, id);
    }
    listRequests(user, status, employeeId, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.listRequests(user.organizationId, {
            status: status || undefined,
            employeeId: employeeId || undefined,
            page: page ? Number(page) : 1,
            pageSize: pageSize ? Number(pageSize) : 10,
        });
    }
    async pendingCount(user) {
        this.attendance.requireOrg(user.organizationId);
        return { count: await this.selfService.pendingCount(user.organizationId) };
    }
    profileQueue(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.getProfileChangeQueue(user.organizationId);
    }
    bulkApprove(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const { ids } = types_1.bulkApproveProfileRequestsPayloadSchema.parse(body);
        return this.selfService.bulkApprove(user.organizationId, user.userId, ids);
    }
    approve(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.review(user.organizationId, id, user.userId, 'approved', types_1.reviewProfileChangeRequestPayloadSchema.parse(body ?? {}));
    }
    reject(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.selfService.review(user.organizationId, id, user.userId, 'rejected', types_1.reviewProfileChangeRequestPayloadSchema.parse(body ?? {}));
    }
};
exports.EmployeeSelfServiceController = EmployeeSelfServiceController;
tslib_1.__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "getSettings", null);
tslib_1.__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Open/close self-service and choose editable fields',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "updateSettings", null);
tslib_1.__decorate([
    (0, common_1.Get)('me'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({
        summary: 'Editable fields, open status and my change history',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], EmployeeSelfServiceController.prototype, "me", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/requests'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({ summary: 'My profile change history, one page at a time' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('page')),
    tslib_1.__param(2, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "myRequests", null);
tslib_1.__decorate([
    (0, common_1.Put)('me/profile'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "updateMyProfile", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/roster'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({
        summary: 'My picked shift / off days and what I can choose from',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "getMyRoster", null);
tslib_1.__decorate([
    (0, common_1.Put)('me/roster'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({
        summary: 'Pick my shift / weekly off days (starts tomorrow)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "updateMyRoster", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:employeeId/roster'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: "HR: an employee's picked shift / off days" }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('employeeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "getEmployeeRoster", null);
tslib_1.__decorate([
    (0, common_1.Put)('employees/:employeeId/roster'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: "HR: set an employee's shift / weekly off days (starts tomorrow)",
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('employeeId')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "updateEmployeeRoster", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/photo'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: PHOTO_MAX_BYTES },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: PHOTO_MAX_BYTES })],
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "uploadMyPhoto", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/requests/:id/cancel'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "cancelMyRequest", null);
tslib_1.__decorate([
    (0, common_1.Get)('requests'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('employeeId')),
    tslib_1.__param(3, (0, common_1.Query)('page')),
    tslib_1.__param(4, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "listRequests", null);
tslib_1.__decorate([
    (0, common_1.Get)('requests/pending-count'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], EmployeeSelfServiceController.prototype, "pendingCount", null);
tslib_1.__decorate([
    (0, common_1.Get)('requests/queue'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "profileQueue", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/bulk-approve'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Approve many requests; ones with warnings are skipped',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "bulkApprove", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/approve'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "approve", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/reject'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], EmployeeSelfServiceController.prototype, "reject", null);
exports.EmployeeSelfServiceController = EmployeeSelfServiceController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Employee self-service'),
    (0, common_1.Controller)('crm/hr/self-service'),
    tslib_1.__metadata("design:paramtypes", [employee_self_service_service_1.EmployeeSelfServiceService,
        attendance_service_1.AttendanceService,
        payroll_service_1.PayrollService])
], EmployeeSelfServiceController);
