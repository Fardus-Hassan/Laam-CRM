"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const attendance_service_1 = require("./attendance.service");
const employee_asset_service_1 = require("./employee-asset.service");
const employee_career_service_1 = require("./employee-career.service");
function parseBody(schema, body) {
    return schema.parse(body);
}
function requireDateRange(from, to) {
    if (!from?.trim() || !to?.trim()) {
        throw new common_1.BadRequestException('from and to query params are required (YYYY-MM-DD)');
    }
    return { from: from.trim(), to: to.trim() };
}
let AttendanceController = class AttendanceController {
    constructor(attendance, career, assets, permissions) {
        this.attendance = attendance;
        this.career = career;
        this.assets = assets;
        this.permissions = permissions;
    }
    /** Payroll staff see and edit full salary account numbers; others see the last 4. */
    async employeeView(user) {
        return {
            payrollAccess: await this.permissions.userHasPermission(user.userId, [
                'payroll.view',
                'payroll.manage',
                'attendance.manage',
            ]),
        };
    }
    getPolicy(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.getPolicy(user.organizationId);
    }
    upsertPolicy(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateAttendancePolicyPayloadSchema, body);
        return this.attendance.upsertPolicy(user.organizationId, payload);
    }
    listDaily(user, from, to, employeeId, teamId, customRoleId, department, q, status, page, pageSize, sortBy, sortDir) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        const query = types_1.listAttendanceDailyQuerySchema.parse({
            ...range,
            employeeId: employeeId || undefined,
            teamId: teamId || undefined,
            customRoleId: customRoleId || undefined,
            department: department?.trim() || undefined,
            q: q?.trim() || undefined,
            status: status || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
            sortBy: sortBy || undefined,
            sortDir: sortDir || undefined,
        });
        return this.attendance.listDaily(user.organizationId, query);
    }
    attendanceReportFilters(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.listAttendanceReportFilters(user.organizationId);
    }
    attendanceReport(user, from, to, teamId, department, q, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        const query = types_1.attendanceReportQuerySchema.parse({
            ...range,
            teamIds: teamId || undefined,
            departments: department || undefined,
            q: q?.trim() || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
        });
        return this.attendance.getAttendanceReport(user.organizationId, query);
    }
    periodSummary(user, from, to, employeeId, teamId, customRoleId, department) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        return this.attendance.getPeriodSummary(user.organizationId, {
            ...range,
            employeeId: employeeId || undefined,
            teamId: teamId || undefined,
            customRoleId: customRoleId || undefined,
            department: department?.trim() || undefined,
        });
    }
    todayAlerts(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.getTodayAlerts(user.organizationId);
    }
    hrDashboard(user, from, to, date) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        return this.attendance.getHrAttendanceDashboard(user.organizationId, {
            ...range,
            date: date?.trim() || undefined,
        });
    }
    hrDashboardStatus(user, date) {
        this.attendance.requireOrg(user.organizationId);
        const day = date?.trim();
        if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
            throw new common_1.BadRequestException('date must be YYYY-MM-DD');
        }
        return this.attendance.getHrAttendanceStatus(user.organizationId, day);
    }
    hrDashboardTrend(user, from, to) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        return this.attendance.getHrAttendanceTrend(user.organizationId, range.from, range.to);
    }
    hrDashboardRequests(user, from, to) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        return this.attendance.getHrRequestsOverview(user.organizationId, range.from, range.to);
    }
    async myDaily(user, from, to, status, page, pageSize, sortDir) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        const emp = await this.attendance.getEmployeeByUserId(user.organizationId, user.userId);
        if (!emp)
            return [];
        const query = types_1.listAttendanceDailyQuerySchema.parse({
            ...range,
            status: status || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
            sortDir: sortDir || undefined,
        });
        return this.attendance.listDaily(user.organizationId, {
            ...query,
            employeeId: emp.id,
        });
    }
    async mySummary(user, from, to) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        const emp = await this.attendance.getEmployeeByUserId(user.organizationId, user.userId);
        if (!emp) {
            return {
                ...range,
                employeeId: null,
                presentDays: 0,
                absentDays: 0,
                weekendDays: 0,
                lateCheckIns: 0,
                earlyCheckOuts: 0,
                totalWorkedMinutes: 0,
                workingDays: 0,
                totalWorkingDays: 0,
                totalPresent: 0,
                totalAbsent: 0,
                totalApprovedLeave: 0,
                totalUnpaidLeave: 0,
                totalHalfDayLeave: 0,
                totalLate: 0,
                totalEarlyLeave: 0,
                earlyLeaveDays: 0,
                overtimeDays: 0,
                totalOvertimeMinutes: 0,
                extraDutyDays: 0,
            };
        }
        return this.attendance.getPeriodSummary(user.organizationId, {
            ...range,
            employeeId: emp.id,
        });
    }
    async myProfile(user) {
        this.attendance.requireOrg(user.organizationId);
        const emp = await this.attendance.getEmployeeByUserId(user.organizationId, user.userId);
        if (!emp)
            return { linked: false, employee: null };
        const employee = await this.attendance.getEmployee(user.organizationId, emp.id, { payrollAccess: true });
        return { linked: Boolean(employee), employee };
    }
    connection(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.getConnectionInfoWithCounts(user.organizationId);
    }
    listDevices(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.listDevices(user.organizationId);
    }
    createDevice(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createAttendanceDevicePayloadSchema, body);
        return this.attendance.createDevice(user.organizationId, payload);
    }
    updateDevice(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateAttendanceDevicePayloadSchema, body);
        return this.attendance.updateDevice(user.organizationId, id, payload);
    }
    async deleteDevice(user, id) {
        this.attendance.requireOrg(user.organizationId);
        await this.attendance.deleteDevice(user.organizationId, id);
        return { ok: true };
    }
    simulatePunch(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.simulateAttendancePunchPayloadSchema, body);
        return this.attendance.simulatePunch(user.organizationId, id, payload);
    }
    createManualPunch(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createManualAttendancePunchPayloadSchema, body);
        return this.attendance.createManualPunch(user.organizationId, user.userId, payload);
    }
    updateManualPunch(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateManualAttendancePunchPayloadSchema, body);
        return this.attendance.updateManualPunch(user.organizationId, id, user.userId, payload);
    }
    async deletePunch(user, id) {
        this.attendance.requireOrg(user.organizationId);
        await this.attendance.deletePunch(user.organizationId, id, user.userId);
        return { ok: true };
    }
    listMyCorrectionRequests(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.listMyCorrectionRequests(user.organizationId, user.userId);
    }
    createMyCorrectionRequest(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createAttendanceCorrectionRequestPayloadSchema, body);
        return this.attendance.createCorrectionRequest(user.organizationId, user.userId, payload);
    }
    updateMyCorrectionRequest(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateAttendanceCorrectionRequestPayloadSchema, body);
        return this.attendance.updateMyCorrectionRequest(user.organizationId, user.userId, id, payload);
    }
    cancelMyCorrectionRequest(user, id) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.cancelMyCorrectionRequest(user.organizationId, user.userId, id);
    }
    correctionQueue(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.getCorrectionQueue(user.organizationId, user.userId);
    }
    listCorrectionRequests(user, status, from, to, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        const range = requireDateRange(from, to);
        const query = types_1.listAttendanceCorrectionRequestsQuerySchema.parse({
            ...range,
            status: status || undefined,
            page: page || undefined,
            pageSize: pageSize || undefined,
        });
        return this.attendance.listCorrectionRequests(user.organizationId, {
            ...query,
            actorUserId: user.userId,
        });
    }
    approveCorrectionRequest(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.reviewAttendanceCorrectionRequestPayloadSchema, body ?? {});
        return this.attendance.reviewCorrectionRequest(user.organizationId, id, user.userId, 'approved', payload);
    }
    rejectCorrectionRequest(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.reviewAttendanceCorrectionRequestPayloadSchema, body ?? {});
        return this.attendance.reviewCorrectionRequest(user.organizationId, id, user.userId, 'rejected', payload);
    }
    listMyLateConsiderations(user, from, to) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.listMyLateConsiderations(user.organizationId, user.userId, { from, to });
    }
    uploadLateConsiderationAttachment(user, file) {
        this.attendance.requireOrg(user.organizationId);
        if (!file)
            throw new common_1.BadRequestException('file is required');
        return this.attendance.uploadLateConsiderationAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            originalname: file.originalname,
            size: file.size,
        });
    }
    createMyLateConsideration(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createMyLateConsiderationPayloadSchema, body);
        return this.attendance.createMyLateConsideration(user.organizationId, user.userId, payload);
    }
    cancelMyLateConsideration(user, id) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.cancelMyLateConsideration(user.organizationId, user.userId, id);
    }
    listLateConsiderations(user, from, to, employeeId, status, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        const query = types_1.listAttendanceLateConsiderationsQuerySchema.parse({
            from,
            to,
            employeeId: employeeId || undefined,
            status: status || undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
        });
        return this.attendance.listLateConsiderations(user.organizationId, {
            ...query,
            actorUserId: user.userId,
        });
    }
    createLateConsideration(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createAttendanceLateConsiderationPayloadSchema, body);
        return this.attendance.createLateConsideration(user.organizationId, user.userId, { ...payload, status: payload.status ?? 'approved' });
    }
    bulkLateConsider(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.bulkLateConsiderPayloadSchema, body);
        return this.attendance.bulkLateConsider(user.organizationId, user.userId, payload);
    }
    bulkMarkPresent(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.bulkMarkPresentPayloadSchema, body);
        return this.attendance.bulkMarkPresent(user.organizationId, user.userId, payload);
    }
    approveLateConsideration(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.reviewAttendanceLateConsiderationPayloadSchema, body ?? {});
        return this.attendance.approveLateConsideration(user.organizationId, user.userId, id, payload);
    }
    rejectLateConsideration(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.reviewAttendanceLateConsiderationPayloadSchema, body ?? {});
        return this.attendance.rejectLateConsideration(user.organizationId, user.userId, id, payload);
    }
    revokeLateConsideration(user, id) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.revokeLateConsideration(user.organizationId, id);
    }
    async listEmployees(user, q, status, department, designation, crmAccess, joinedFrom, joinedTo, page, pageSize, sortBy, sortDir) {
        this.attendance.requireOrg(user.organizationId);
        const filters = {
            q: q?.trim() || undefined,
            status: status === 'all' || status === 'active' || status === 'inactive'
                ? status
                : undefined,
            department: department?.trim() || undefined,
            designation: designation?.trim() || undefined,
            crmAccess: crmAccess === 'all' ||
                crmAccess === 'hr_only' ||
                crmAccess === 'invited' ||
                crmAccess === 'active' ||
                crmAccess === 'suspended' ||
                crmAccess === 'linked'
                ? crmAccess
                : undefined,
            joinedFrom: joinedFrom?.trim() || undefined,
            joinedTo: joinedTo?.trim() || undefined,
            page: page ? Number(page) : 1,
            pageSize: pageSize ? Number(pageSize) : 25,
            sortBy: sortBy === 'employeeId' ||
                sortBy === 'name' ||
                sortBy === 'joiningDate' ||
                sortBy === 'tenure' ||
                sortBy === 'status' ||
                sortBy === 'department' ||
                sortBy === 'designation'
                ? sortBy
                : undefined,
            sortDir: sortDir === 'asc' || sortDir === 'desc' ? sortDir : undefined,
        };
        return this.attendance.listEmployeesPage(user.organizationId, {
            ...filters,
            page: filters.page ?? 1,
            pageSize: filters.pageSize ?? 25,
        }, await this.employeeView(user));
    }
    employeeCounts(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.employeeCounts(user.organizationId);
    }
    careerDueQueue(user, withinDays) {
        this.attendance.requireOrg(user.organizationId);
        const days = withinDays ? Number(withinDays) : 45;
        return this.career.getDueSoonQueue(user.organizationId, Number.isFinite(days) ? days : 45);
    }
    careerDue(user, withinDays) {
        this.attendance.requireOrg(user.organizationId);
        const days = withinDays ? Number(withinDays) : 45;
        return this.career.listDueSoon(user.organizationId, Number.isFinite(days) ? days : 45);
    }
    careerDueNotify(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.notifyDueSoon(user.organizationId);
    }
    listCareerEvents(user, id, page, pageSize) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.listEvents(user.organizationId, id, {
            page: page ? Number(page) : 1,
            pageSize: pageSize ? Number(pageSize) : 10,
        });
    }
    setCareerTrack(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.setTrack(user.organizationId, id, parseBody(types_1.setEmployeeCareerTrackPayloadSchema, body), user.userId);
    }
    extendCareerTrack(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.extendTrack(user.organizationId, id, parseBody(types_1.extendEmployeeCareerTrackPayloadSchema, body), user.userId);
    }
    makePermanent(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.makePermanent(user.organizationId, id, parseBody(types_1.makeEmployeePermanentPayloadSchema, body), user.userId);
    }
    setPromotionReview(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.setPromotionReview(user.organizationId, id, parseBody(types_1.setEmployeePromotionReviewPayloadSchema, body), user.userId);
    }
    completePromotion(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.career.completePromotion(user.organizationId, id, parseBody(types_1.completeEmployeePromotionPayloadSchema, body), user.userId);
    }
    listAssets(user, id) {
        this.attendance.requireOrg(user.organizationId);
        return this.assets.list(user.organizationId, id);
    }
    createAsset(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.assets.create(user.organizationId, id, parseBody(types_1.createEmployeeAssetPayloadSchema, body));
    }
    updateAsset(user, id, assetId, body) {
        this.attendance.requireOrg(user.organizationId);
        return this.assets.update(user.organizationId, id, assetId, parseBody(types_1.updateEmployeeAssetPayloadSchema, body));
    }
    deleteAsset(user, id, assetId) {
        this.attendance.requireOrg(user.organizationId);
        return this.assets.remove(user.organizationId, id, assetId);
    }
    async getEmployee(user, id) {
        this.attendance.requireOrg(user.organizationId);
        const row = await this.attendance.getEmployee(user.organizationId, id, await this.employeeView(user));
        if (!row)
            throw new common_1.NotFoundException('Employee not found');
        return row;
    }
    listHrOptions(user, kind, includeInactive) {
        this.attendance.requireOrg(user.organizationId);
        const parsedKind = kind === 'department' || kind === 'designation' ? kind : undefined;
        return this.attendance.listHrOptions(user.organizationId, parsedKind, includeInactive === '1' || includeInactive === 'true');
    }
    createHrOption(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createHrOrgOptionPayloadSchema, body);
        return this.attendance.createHrOption(user.organizationId, payload);
    }
    updateHrOption(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateHrOrgOptionPayloadSchema, body);
        return this.attendance.updateHrOption(user.organizationId, id, payload);
    }
    async deleteHrOption(user, id) {
        this.attendance.requireOrg(user.organizationId);
        await this.attendance.deleteHrOption(user.organizationId, id);
        return { ok: true };
    }
    async createEmployee(user, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.createAttendanceEmployeePayloadSchema, body);
        return this.attendance.createEmployee(user.organizationId, payload, user.userId, await this.employeeView(user));
    }
    syncEmployeesFromUsers(user) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.syncEmployeesFromUsers(user.organizationId);
    }
    async updateEmployee(user, id, body) {
        this.attendance.requireOrg(user.organizationId);
        const payload = parseBody(types_1.updateAttendanceEmployeePayloadSchema, body);
        return this.attendance.updateEmployee(user.organizationId, id, payload, user.userId, await this.employeeView(user));
    }
    async purgeEmployee(user, id) {
        this.attendance.requireOrg(user.organizationId);
        await this.attendance.purgeEmployee(user.organizationId, id);
        return { ok: true };
    }
    async deleteEmployee(user, id) {
        this.attendance.requireOrg(user.organizationId);
        await this.attendance.deleteEmployee(user.organizationId, id);
        return { ok: true };
    }
    async uploadEmployeePhoto(user, id, file) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.uploadEmployeePhoto(user.organizationId, id, file, user.userId, await this.employeeView(user));
    }
    listPunches(user, limit, deviceId, devicePin, manualOnly, from, to) {
        this.attendance.requireOrg(user.organizationId);
        return this.attendance.listPunches(user.organizationId, {
            limit: limit ? Number(limit) : undefined,
            deviceId,
            devicePin,
            manualOnly: manualOnly === '1' || manualOnly === 'true',
            from: from || undefined,
            to: to || undefined,
        });
    }
};
exports.AttendanceController = AttendanceController;
tslib_1.__decorate([
    (0, common_1.Get)('policy'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "getPolicy", null);
tslib_1.__decorate([
    (0, common_1.Put)('policy'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "upsertPolicy", null);
tslib_1.__decorate([
    (0, common_1.Get)('daily'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Daily attendance rows for HR (computed from punches)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__param(4, (0, common_1.Query)('teamId')),
    tslib_1.__param(5, (0, common_1.Query)('customRoleId')),
    tslib_1.__param(6, (0, common_1.Query)('department')),
    tslib_1.__param(7, (0, common_1.Query)('q')),
    tslib_1.__param(8, (0, common_1.Query)('status')),
    tslib_1.__param(9, (0, common_1.Query)('page')),
    tslib_1.__param(10, (0, common_1.Query)('pageSize')),
    tslib_1.__param(11, (0, common_1.Query)('sortBy')),
    tslib_1.__param(12, (0, common_1.Query)('sortDir')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listDaily", null);
tslib_1.__decorate([
    (0, common_1.Get)('report-filters'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Team and department lists for the attendance report' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "attendanceReportFilters", null);
tslib_1.__decorate([
    (0, common_1.Get)('report'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Attendance report sheet for a date range' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('teamId')),
    tslib_1.__param(4, (0, common_1.Query)('department')),
    tslib_1.__param(5, (0, common_1.Query)('q')),
    tslib_1.__param(6, (0, common_1.Query)('page')),
    tslib_1.__param(7, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object, Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "attendanceReport", null);
tslib_1.__decorate([
    (0, common_1.Get)('summary'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__param(4, (0, common_1.Query)('teamId')),
    tslib_1.__param(5, (0, common_1.Query)('customRoleId')),
    tslib_1.__param(6, (0, common_1.Query)('department')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "periodSummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('alerts/today'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Today late/absent attendance alerts for HR' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "todayAlerts", null);
tslib_1.__decorate([
    (0, common_1.Get)('hr-dashboard'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'HR dashboard: status, attendance trend ratios, request activity',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "hrDashboard", null);
tslib_1.__decorate([
    (0, common_1.Get)('hr-dashboard/status'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'HR attendance status for a single date' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('date')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "hrDashboardStatus", null);
tslib_1.__decorate([
    (0, common_1.Get)('hr-dashboard/trend'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'HR attendance trend ratios by day' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "hrDashboardTrend", null);
tslib_1.__decorate([
    (0, common_1.Get)('hr-dashboard/requests'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Who applied for leave / late consider / correction' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "hrDashboardRequests", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/daily'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('status')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__param(6, (0, common_1.Query)('sortDir')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "myDaily", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/summary'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "mySummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/profile'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "myProfile", null);
tslib_1.__decorate([
    (0, common_1.Get)('connection'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'ADMS connection instructions for ZKTeco devices' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "connection", null);
tslib_1.__decorate([
    (0, common_1.Get)('devices'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listDevices", null);
tslib_1.__decorate([
    (0, common_1.Post)('devices'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createDevice", null);
tslib_1.__decorate([
    (0, common_1.Put)('devices/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "updateDevice", null);
tslib_1.__decorate([
    (0, common_1.Delete)('devices/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "deleteDevice", null);
tslib_1.__decorate([
    (0, common_1.Post)('devices/:id/simulate-punch'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Simulate a device punch (dev / smoke test)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "simulatePunch", null);
tslib_1.__decorate([
    (0, common_1.Post)('punches/manual'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Add a manual correction punch (Bangladesh local time)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createManualPunch", null);
tslib_1.__decorate([
    (0, common_1.Put)('punches/:id'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Edit a manual correction punch (Bangladesh local time)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "updateManualPunch", null);
tslib_1.__decorate([
    (0, common_1.Delete)('punches/:id'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Delete a punch (correction undo)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "deletePunch", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/correction-requests'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listMyCorrectionRequests", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/correction-requests'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createMyCorrectionRequest", null);
tslib_1.__decorate([
    (0, common_1.Put)('me/correction-requests/:id'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({ summary: 'Edit a pending punch correction request' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "updateMyCorrectionRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/correction-requests/:id/cancel'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({ summary: 'Withdraw a pending punch correction request' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "cancelMyCorrectionRequest", null);
tslib_1.__decorate([
    (0, common_1.Get)('correction-requests/queue'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage', 'leave.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "correctionQueue", null);
tslib_1.__decorate([
    (0, common_1.Get)('correction-requests'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage', 'leave.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'List punch correction requests (paginated; pending first)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('status')),
    tslib_1.__param(2, (0, common_1.Query)('from')),
    tslib_1.__param(3, (0, common_1.Query)('to')),
    tslib_1.__param(4, (0, common_1.Query)('page')),
    tslib_1.__param(5, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listCorrectionRequests", null);
tslib_1.__decorate([
    (0, common_1.Post)('correction-requests/:id/approve'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'attendance.view', 'settings.manage', 'leave.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "approveCorrectionRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('correction-requests/:id/reject'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'attendance.view', 'settings.manage', 'leave.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "rejectCorrectionRequest", null);
tslib_1.__decorate([
    (0, common_1.Get)('me/late-considerations'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({ summary: 'List my late-consider requests' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listMyLateConsiderations", null);
tslib_1.__decorate([
    (0, common_1.Post)('late-considerations/attachments'),
    (0, decorators_1.RequirePermissions)('attendance.self', 'attendance.view', 'attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Upload a late-consider proof attachment' }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "uploadLateConsiderationAttachment", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/late-considerations'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({
        summary: 'Apply to have a late day considered (no salary cut if approved)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createMyLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Post)('me/late-considerations/:id/cancel'),
    (0, decorators_1.RequirePermissions)('attendance.self'),
    (0, swagger_1.ApiOperation)({ summary: 'Withdraw a pending late-consider request' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "cancelMyLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Get)('late-considerations'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage', 'leave.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'List late-consider requests (paginated). pending_manager = LM; pending = HR.',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('employeeId')),
    tslib_1.__param(4, (0, common_1.Query)('status')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listLateConsiderations", null);
tslib_1.__decorate([
    (0, common_1.Post)('late-considerations'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'HR create approved late consider (or pending). Prefer employee apply + approve.',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Post)('late-considerations/bulk'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Bulk approve late consider for a date (all / department / team / employees) with one reason',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "bulkLateConsider", null);
tslib_1.__decorate([
    (0, common_1.Post)('punches/bulk-present'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Bulk mark present with MANUAL punches (e.g. device offline) for all / dept / team / employees',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "bulkMarkPresent", null);
tslib_1.__decorate([
    (0, common_1.Post)('late-considerations/:id/approve'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'attendance.view', 'settings.manage', 'leave.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Approve late-consider (line manager forwards to HR; HR final-approves)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "approveLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Post)('late-considerations/:id/reject'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'attendance.view', 'settings.manage', 'leave.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Reject employee late-consider request' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "rejectLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Delete)('late-considerations/:id'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Revoke / delete a late consideration' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "revokeLateConsideration", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.view', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('q')),
    tslib_1.__param(2, (0, common_1.Query)('status')),
    tslib_1.__param(3, (0, common_1.Query)('department')),
    tslib_1.__param(4, (0, common_1.Query)('designation')),
    tslib_1.__param(5, (0, common_1.Query)('crmAccess')),
    tslib_1.__param(6, (0, common_1.Query)('joinedFrom')),
    tslib_1.__param(7, (0, common_1.Query)('joinedTo')),
    tslib_1.__param(8, (0, common_1.Query)('page')),
    tslib_1.__param(9, (0, common_1.Query)('pageSize')),
    tslib_1.__param(10, (0, common_1.Query)('sortBy')),
    tslib_1.__param(11, (0, common_1.Query)('sortDir')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "listEmployees", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/counts'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.view', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "employeeCounts", null);
tslib_1.__decorate([
    (0, common_1.Get)('career-due/queue'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('withinDays')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "careerDueQueue", null);
tslib_1.__decorate([
    (0, common_1.Get)('career-due'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('withinDays')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "careerDue", null);
tslib_1.__decorate([
    (0, common_1.Post)('career-due/notify'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "careerDueNotify", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:id/career-events'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('page')),
    tslib_1.__param(3, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listCareerEvents", null);
tslib_1.__decorate([
    (0, common_1.Put)('employees/:id/career-track'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "setCareerTrack", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/:id/career-track/extend'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "extendCareerTrack", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/:id/make-permanent'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "makePermanent", null);
tslib_1.__decorate([
    (0, common_1.Put)('employees/:id/promotion-review'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "setPromotionReview", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/:id/promotion/complete'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "completePromotion", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:id/assets'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listAssets", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/:id/assets'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createAsset", null);
tslib_1.__decorate([
    (0, common_1.Put)('employees/:id/assets/:assetId'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Param)('assetId')),
    tslib_1.__param(3, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "updateAsset", null);
tslib_1.__decorate([
    (0, common_1.Delete)('employees/:id/assets/:assetId'),
    (0, decorators_1.RequirePermissions)('attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Param)('assetId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "deleteAsset", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.view', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "getEmployee", null);
tslib_1.__decorate([
    (0, common_1.Get)('hr-options'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.view', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('kind')),
    tslib_1.__param(2, (0, common_1.Query)('includeInactive')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listHrOptions", null);
tslib_1.__decorate([
    (0, common_1.Post)('hr-options'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "createHrOption", null);
tslib_1.__decorate([
    (0, common_1.Put)('hr-options/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "updateHrOption", null);
tslib_1.__decorate([
    (0, common_1.Delete)('hr-options/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "deleteHrOption", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "createEmployee", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/sync-from-users'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "syncEmployeesFromUsers", null);
tslib_1.__decorate([
    (0, common_1.Put)('employees/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "updateEmployee", null);
tslib_1.__decorate([
    (0, common_1.Delete)('employees/:id/purge'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Permanently delete an employee with no HR history (duplicate add). Blocked if punches, leave, payroll, etc. exist.',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "purgeEmployee", null);
tslib_1.__decorate([
    (0, common_1.Delete)('employees/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "deleteEmployee", null);
tslib_1.__decorate([
    (0, common_1.Post)('employees/:id/photo'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'attendance.manage'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 2 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 2 * 1024 * 1024 })],
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], AttendanceController.prototype, "uploadEmployeePhoto", null);
tslib_1.__decorate([
    (0, common_1.Get)('punches'),
    (0, decorators_1.RequirePermissions)('attendance.view', 'attendance.manage', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('limit')),
    tslib_1.__param(2, (0, common_1.Query)('deviceId')),
    tslib_1.__param(3, (0, common_1.Query)('devicePin')),
    tslib_1.__param(4, (0, common_1.Query)('manualOnly')),
    tslib_1.__param(5, (0, common_1.Query)('from')),
    tslib_1.__param(6, (0, common_1.Query)('to')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], AttendanceController.prototype, "listPunches", null);
exports.AttendanceController = AttendanceController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Attendance'),
    (0, common_1.Controller)('crm/attendance'),
    tslib_1.__metadata("design:paramtypes", [attendance_service_1.AttendanceService,
        employee_career_service_1.EmployeeCareerService,
        employee_asset_service_1.EmployeeAssetService,
        permission_resolver_service_1.PermissionResolverService])
], AttendanceController);
