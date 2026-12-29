"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RosterController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const attendance_daily_util_1 = require("./attendance-daily.util");
const attendance_service_1 = require("./attendance.service");
const employee_self_service_service_1 = require("./employee-self-service.service");
const roster_service_1 = require("./roster.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
let RosterController = class RosterController {
    constructor(roster, attendance, selfService) {
        this.roster = roster;
        this.attendance = attendance;
        this.selfService = selfService;
    }
    listTemplates(user) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.listTemplates(user.organizationId);
    }
    createTemplate(user, body) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.createTemplate(user.organizationId, parseBody(types_1.createShiftTemplatePayloadSchema, body));
    }
    updateTemplate(user, id, body) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.updateTemplate(user.organizationId, id, parseBody(types_1.updateShiftTemplatePayloadSchema, body));
    }
    deactivateTemplate(user, id) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.softDeactivateTemplate(user.organizationId, id);
    }
    deleteTemplate(user, id) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.deleteTemplate(user.organizationId, id);
    }
    getBoard(user, from, to, employeeId, q, page, pageSize) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.getBoard(user.organizationId, {
            from,
            to,
            employeeId: employeeId || undefined,
            q: q?.trim() || undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
        });
    }
    listAssignments(user, from, to, employeeId) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.listAssignments(user.organizationId, {
            from,
            to,
            employeeId: employeeId || undefined,
        });
    }
    upsertAssignment(user, body) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.upsertAssignment(user.organizationId, parseBody(types_1.upsertRosterAssignmentPayloadSchema, body));
    }
    bulkUpsert(user, body) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.bulkUpsert(user.organizationId, parseBody(types_1.bulkUpsertRosterAssignmentsPayloadSchema, body));
    }
    deleteAssignment(user, employeeId, date) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.deleteAssignment(user.organizationId, employeeId, date);
    }
    copyRange(user, body) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.copyRange(user.organizationId, parseBody(types_1.copyRosterWeekPayloadSchema, body));
    }
    async todayCoverage(user, date) {
        this.roster.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const target = date?.trim() || (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const [onDuty, dailyRaw, activeEmployeeIds] = await Promise.all([
            this.roster.listOnDuty(orgId, target),
            this.attendance.listDaily(orgId, { from: target, to: target }),
            this.attendance.listActiveEmployeeIds(orgId),
        ]);
        const dailyRows = Array.isArray(dailyRaw) ? dailyRaw : dailyRaw.items;
        const mismatches = await this.roster.listMismatches(orgId, {
            date: target,
            dailyRows,
            activeEmployeeIds,
        });
        return {
            date: target,
            onDutyCount: onDuty.length,
            mismatchCount: mismatches.length,
            mismatches: mismatches.slice(0, 6),
        };
    }
    onDuty(user, date) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.listOnDuty(user.organizationId, date);
    }
    async mismatches(user, date) {
        this.roster.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const target = date?.trim() || (0, attendance_daily_util_1.formatDateInTimeZone)(new Date(), attendance_daily_util_1.ATTENDANCE_TIMEZONE);
        const [dailyRaw, activeEmployeeIds] = await Promise.all([
            this.attendance.listDaily(orgId, { from: target, to: target }),
            this.attendance.listActiveEmployeeIds(orgId),
        ]);
        const dailyRows = Array.isArray(dailyRaw) ? dailyRaw : dailyRaw.items;
        return this.roster.listMismatches(orgId, {
            date: target,
            dailyRows,
            activeEmployeeIds,
        });
    }
    myAssignments(user, from, to) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.myAssignments(user.organizationId, user.userId, from, to);
    }
    myActiveTemplates(user) {
        this.roster.requireOrg(user.organizationId);
        return this.roster.listActiveTemplates(user.organizationId);
    }
    async upsertMyAssignment(user, body) {
        this.roster.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const { employee } = await this.selfService.ensureMyRosterBoardEdit(orgId, user.userId);
        return this.roster.upsertMyDayAssignment(orgId, employee.id, parseBody(types_1.upsertMyRosterDayPayloadSchema, body));
    }
    async bulkUpsertMyAssignments(user, body) {
        this.roster.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const { employee } = await this.selfService.ensureMyRosterBoardEdit(orgId, user.userId);
        return this.roster.bulkUpsertMyDayAssignments(orgId, employee.id, parseBody(types_1.bulkUpsertMyRosterDayPayloadSchema, body));
    }
    async deleteMyAssignment(user, date) {
        this.roster.requireOrg(user.organizationId);
        const orgId = user.organizationId;
        const { employee } = await this.selfService.ensureMyRosterBoardEdit(orgId, user.userId);
        return this.roster.deleteMyDayAssignment(orgId, employee.id, date);
    }
};
exports.RosterController = RosterController;
tslib_1.__decorate([
    (0, common_1.Get)('templates'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "listTemplates", null);
tslib_1.__decorate([
    (0, common_1.Post)('templates'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "createTemplate", null);
tslib_1.__decorate([
    (0, common_1.Put)('templates/:id'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "updateTemplate", null);
tslib_1.__decorate([
    (0, common_1.Delete)('templates/:id'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "deactivateTemplate", null);
tslib_1.__decorate([
    (0, common_1.Delete)('templates/:id/permanent'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "deleteTemplate", null);
tslib_1.__decorate([
    (0, common_1.Get)('board'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__param(4, (0, common_1.Query)('q')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "getBoard", null);
tslib_1.__decorate([
    (0, common_1.Get)('assignments'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "listAssignments", null);
tslib_1.__decorate([
    (0, common_1.Put)('assignments'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "upsertAssignment", null);
tslib_1.__decorate([
    (0, common_1.Post)('assignments/bulk'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "bulkUpsert", null);
tslib_1.__decorate([
    (0, common_1.Delete)('assignments/:employeeId/:date'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('employeeId')),
    tslib_1.__param(2, (0, common_1.Param)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "deleteAssignment", null);
tslib_1.__decorate([
    (0, common_1.Post)('copy-range'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "copyRange", null);
tslib_1.__decorate([
    (0, common_1.Get)('today'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RosterController.prototype, "todayCoverage", null);
tslib_1.__decorate([
    (0, common_1.Get)('on-duty'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "onDuty", null);
tslib_1.__decorate([
    (0, common_1.Get)('mismatches'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RosterController.prototype, "mismatches", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/assignments'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "myAssignments", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/templates'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], RosterController.prototype, "myActiveTemplates", null);
tslib_1.__decorate([
    (0, common_1.Put)('me/assignments'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], RosterController.prototype, "upsertMyAssignment", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/assignments/bulk'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], RosterController.prototype, "bulkUpsertMyAssignments", null);
tslib_1.__decorate([
    (0, common_1.Delete)('me/assignments/:date'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], RosterController.prototype, "deleteMyAssignment", null);
exports.RosterController = RosterController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Roster'),
    (0, common_1.Controller)('crm/roster'),
    tslib_1.__metadata("design:paramtypes", [roster_service_1.RosterService,
        attendance_service_1.AttendanceService,
        employee_self_service_service_1.EmployeeSelfServiceService])
], RosterController);
