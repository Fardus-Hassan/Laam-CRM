"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaveController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const leave_service_1 = require("./leave.service");
const object_storage_service_1 = require("./object-storage.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
let LeaveController = class LeaveController {
    constructor(leave, storage) {
        this.leave = leave;
        this.storage = storage;
    }
    listTypes(user, audience) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.listTypes(user.organizationId, {
            audience: audience === 'employee' ? 'employee' : 'hr',
        });
    }
    getLwpSettings(user) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.getLwpSettings(user.organizationId);
    }
    updateLwpSettings(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.updateLwpSettings(user.organizationId, parseBody(types_1.updateLeaveLwpSettingsPayloadSchema, body));
    }
    estimateLwpCut(user, employeeId, days) {
        this.leave.requireOrg(user.organizationId);
        const unpaidDays = Number(days ?? 0);
        if (!Number.isFinite(unpaidDays) || unpaidDays < 0) {
            throw new common_1.BadRequestException('days must be a non-negative number');
        }
        return this.leave.estimateLwpCutForEmployee(user.organizationId, employeeId, unpaidDays);
    }
    createType(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.createType(user.organizationId, parseBody(types_1.createLeaveTypePayloadSchema, body), user.userId);
    }
    updateType(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.updateType(user.organizationId, id, parseBody(types_1.updateLeaveTypePayloadSchema, body), user.userId);
    }
    async deleteType(user, id) {
        this.leave.requireOrg(user.organizationId);
        await this.leave.deleteType(user.organizationId, id, user.userId);
        return { ok: true };
    }
    listBalances(user, employeeId, year, q, page, pageSize) {
        this.leave.requireOrg(user.organizationId);
        const query = types_1.listLeaveBalancesQuerySchema.parse({
            employeeId: employeeId || undefined,
            year: year || undefined,
            q: q?.trim() || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
        });
        return this.leave.listBalances(user.organizationId, {
            ...query,
            page: query.page ?? 1,
            pageSize: query.pageSize ?? 50,
            actorUserId: user.userId,
        });
    }
    balancesSummary(user, year) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.balancesSummary(user.organizationId, {
            year: year ? Number(year) : undefined,
            actorUserId: user.userId,
        });
    }
    updateBalanceEntitlement(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateLeaveBalanceEntitlementPayloadSchema, body);
        return this.leave.updateBalanceEntitlement(user.organizationId, id, payload.entitledDays, user.userId);
    }
    myBalances(user) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.listMyBalances(user.organizationId, user.userId);
    }
    applicationContext(user) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.getApplicationContext(user.organizationId, user.userId);
    }
    previewLeaveDays(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.previewLeaveDays(user.organizationId, user.userId, parseBody(types_1.previewLeaveDaysPayloadSchema, body));
    }
    async exportRequests(user, res, status, employeeId) {
        this.leave.requireOrg(user.organizationId);
        const csv = await this.leave.exportRequestsCsv(user.organizationId, {
            status: status || undefined,
            employeeId: employeeId || undefined,
            actorUserId: user.userId,
        });
        res.setHeader('Content-Disposition', `attachment; filename="leave-requests-${Date.now()}.csv"`);
        res.send(csv);
    }
    inboxQueue(user) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.getInboxQueue(user.organizationId, user.userId);
    }
    listRequests(user, status, employeeId, q, page, pageSize, from, to) {
        this.leave.requireOrg(user.organizationId);
        const query = types_1.listLeaveRequestsQuerySchema.parse({
            status: status || undefined,
            employeeId: employeeId || undefined,
            q: q?.trim() || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
            from: from || undefined,
            to: to || undefined,
        });
        return this.leave.listRequests(user.organizationId, {
            ...query,
            actorUserId: user.userId,
        });
    }
    createForEmployee(user, body) {
        this.leave.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createLeaveRequestForEmployeePayloadSchema, body);
        const { employeeId, ...rest } = payload;
        return this.leave.createRequest(user.organizationId, user.userId, employeeId, rest);
    }
    updateForEmployee(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.updatePendingRequest(user.organizationId, user.userId, id, parseBody(types_1.updateLeaveRequestPayloadSchema, body));
    }
    bulkReview(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.bulkReviewRequests(user.organizationId, user.userId, parseBody(types_1.bulkReviewLeaveRequestsPayloadSchema, body));
    }
    uploadAttachment(user, file) {
        this.leave.requireOrg(user.organizationId);
        if (!file)
            throw new common_1.BadRequestException('file is required');
        return this.storage.uploadLeaveAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            originalname: file.originalname,
            size: file.size,
        });
    }
    myRequests(user, status, page, pageSize) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.listMyRequests(user.organizationId, user.userId, {
            status: status || undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
        });
    }
    createMyRequest(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.createMyRequest(user.organizationId, user.userId, parseBody(types_1.createLeaveRequestPayloadSchema, body));
    }
    updateMyRequest(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.updateMyRequest(user.organizationId, user.userId, id, parseBody(types_1.updateLeaveRequestPayloadSchema, body));
    }
    cancelMyRequest(user, id) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.cancelMyRequest(user.organizationId, user.userId, id);
    }
    approve(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.reviewRequest(user.organizationId, id, user.userId, 'approved', parseBody(types_1.reviewLeaveRequestPayloadSchema, body ?? {}));
    }
    reject(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.reviewRequest(user.organizationId, id, user.userId, 'rejected', parseBody(types_1.reviewLeaveRequestPayloadSchema, body ?? {}));
    }
    revoke(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.revokeApprovedRequest(user.organizationId, id, user.userId, parseBody(types_1.reviewLeaveRequestPayloadSchema, body ?? {}));
    }
    adjustLwp(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.adjustApprovedWithoutPay(user.organizationId, id, user.userId, parseBody(types_1.adjustLeaveWithoutPayPayloadSchema, body));
    }
    listHolidays(user, from, to) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.listHolidays(user.organizationId, {
            from: from || undefined,
            to: to || undefined,
        });
    }
    createHoliday(user, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.createHoliday(user.organizationId, parseBody(types_1.createOrgHolidayPayloadSchema, body), user.userId);
    }
    updateHoliday(user, id, body) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.updateHoliday(user.organizationId, id, parseBody(types_1.updateOrgHolidayPayloadSchema, body), user.userId);
    }
    deleteHoliday(user, id) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.deleteHoliday(user.organizationId, id, user.userId);
    }
    listActivities(user, leaveRequestId, page, pageSize, take) {
        this.leave.requireOrg(user.organizationId);
        const parsedPage = page ? Number(page) : undefined;
        const parsedPageSize = pageSize
            ? Number(pageSize)
            : take
                ? Number(take)
                : undefined;
        return this.leave.listActivities(user.organizationId, {
            leaveRequestId: leaveRequestId?.trim() || undefined,
            page: parsedPage != null && Number.isFinite(parsedPage) && parsedPage >= 1
                ? Math.floor(parsedPage)
                : undefined,
            pageSize: parsedPageSize != null &&
                Number.isFinite(parsedPageSize) &&
                parsedPageSize >= 1
                ? Math.floor(parsedPageSize)
                : undefined,
            actorUserId: user.userId,
        });
    }
    myCalendar(user, from, to, leaveTypeId) {
        this.leave.requireOrg(user.organizationId);
        if (!from?.trim() || !to?.trim()) {
            throw new common_1.BadRequestException('from and to are required (YYYY-MM-DD)');
        }
        return this.leave.myCalendar(user.organizationId, user.userId, from.trim(), to.trim(), { leaveTypeId: leaveTypeId || undefined });
    }
    offToday(user) {
        this.leave.requireOrg(user.organizationId);
        return this.leave.getOffToday(user.organizationId, user.userId);
    }
    calendar(user, from, to, employeeId, leaveTypeId) {
        this.leave.requireOrg(user.organizationId);
        if (!from?.trim() || !to?.trim()) {
            throw new common_1.BadRequestException('from and to are required (YYYY-MM-DD)');
        }
        return this.leave.calendar(user.organizationId, from.trim(), to.trim(), {
            employeeId: employeeId || undefined,
            leaveTypeId: leaveTypeId || undefined,
            actorUserId: user.userId,
        });
    }
};
exports.LeaveController = LeaveController;
tslib_1.__decorate([
    (0, common_1.Get)('types'),
    (0, decorators_1.RequirePermissions)('leave.self', 'leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('audience')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "listTypes", null);
tslib_1.__decorate([
    (0, common_1.Get)('lwp-settings'),
    (0, decorators_1.RequirePermissions)('leave.manage', 'leave.view', 'leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "getLwpSettings", null);
tslib_1.__decorate([
    (0, common_1.Put)('lwp-settings'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateLwpSettings", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:employeeId/lwp-cut-estimate'),
    (0, decorators_1.RequirePermissions)('leave.manage', 'leave.view', 'leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('employeeId')),
    tslib_1.__param(2, (0, common_1.Query)('days')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "estimateLwpCut", null);
tslib_1.__decorate([
    (0, common_1.Post)('types'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "createType", null);
tslib_1.__decorate([
    (0, common_1.Put)('types/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateType", null);
tslib_1.__decorate([
    (0, common_1.Delete)('types/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], LeaveController.prototype, "deleteType", null);
tslib_1.__decorate([
    (0, common_1.Get)('balances'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('employeeId')),
    tslib_1.__param(2, (0, common_1.Query)('year')),
    tslib_1.__param(3, (0, common_1.Query)('q')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "listBalances", null);
tslib_1.__decorate([
    (0, common_1.Get)('balances/summary'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('year')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "balancesSummary", null);
tslib_1.__decorate([
    (0, common_1.Put)('balances/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateBalanceEntitlement", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/balances'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "myBalances", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/application-context'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    (0, swagger_1.ApiOperation)({
        summary: 'Autofill context for the digital leave application form',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "applicationContext", null);
tslib_1.__decorate([
    (0, common_1.Post)('preview-days'),
    (0, decorators_1.RequirePermissions)('leave.self', 'leave.view', 'leave.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Preview working leave days for picked dates (roster offs + holidays)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "previewLeaveDays", null);
tslib_1.__decorate([
    (0, common_1.Get)('requests/export'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    (0, common_1.Header)('Content-Type', 'text/csv; charset=utf-8'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Res)()),
    tslib_1.__param(2, (0, common_1.Query)('status')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], LeaveController.prototype, "exportRequests", null);
tslib_1.__decorate([
    (0, common_1.Get)('inbox/queue'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "inboxQueue", null);
tslib_1.__decorate([
    (0, common_1.Get)('requests'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('employeeId')),
    tslib_1.__param(3, (0, common_1.Query)('q')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__param(6, (0, common_1.Query)('from')),
    tslib_1.__param(7, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "listRequests", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "createForEmployee", null);
tslib_1.__decorate([
    (0, common_1.Put)('requests/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateForEmployee", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/bulk-review'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "bulkReview", null);
tslib_1.__decorate([
    (0, common_1.Post)('attachments'),
    (0, decorators_1.RequirePermissions)('leave.self', 'leave.view', 'leave.manage'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "uploadAttachment", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/requests'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "myRequests", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/requests'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "createMyRequest", null);
tslib_1.__decorate([
    (0, common_1.Put)('me/requests/:id'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateMyRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/requests/:id/cancel'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "cancelMyRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/approve'),
    (0, decorators_1.RequirePermissions)('leave.manage', 'leave.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "approve", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/reject'),
    (0, decorators_1.RequirePermissions)('leave.manage', 'leave.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "reject", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/revoke'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "revoke", null);
tslib_1.__decorate([
    (0, common_1.Post)('requests/:id/adjust-lwp'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Adjust LWP on an approved leave (rebalances used)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "adjustLwp", null);
tslib_1.__decorate([
    (0, common_1.Get)('holidays'),
    (0, decorators_1.RequirePermissions)('leave.self', 'leave.view', 'leave.manage', 'attendance.self', 'attendance.view', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "listHolidays", null);
tslib_1.__decorate([
    (0, common_1.Post)('holidays'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "createHoliday", null);
tslib_1.__decorate([
    (0, common_1.Put)('holidays/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "updateHoliday", null);
tslib_1.__decorate([
    (0, common_1.Delete)('holidays/:id'),
    (0, decorators_1.RequirePermissions)('leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "deleteHoliday", null);
tslib_1.__decorate([
    (0, common_1.Get)('activities'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('leaveRequestId')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__param(4, (0, common_1.Query)('take')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "listActivities", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/calendar'),
    (0, decorators_1.RequirePermissions)('leave.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('leaveTypeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "myCalendar", null);
tslib_1.__decorate([
    (0, common_1.Get)('off-today'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "offToday", null);
tslib_1.__decorate([
    (0, common_1.Get)('calendar'),
    (0, decorators_1.RequirePermissions)('leave.view', 'leave.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__param(4, (0, common_1.Query)('leaveTypeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveController.prototype, "calendar", null);
exports.LeaveController = LeaveController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Leave'),
    (0, common_1.Controller)('crm/leave'),
    tslib_1.__metadata("design:paramtypes", [leave_service_1.LeaveService,
        object_storage_service_1.ObjectStorageService])
], LeaveController);
