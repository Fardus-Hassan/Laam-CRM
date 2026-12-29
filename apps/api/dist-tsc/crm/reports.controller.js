"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const zoned_date_range_1 = require("../common/zoned-date-range");
const reports_service_1 = require("./reports.service");
class PeriodQuery {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsIn)(['7d', '30d', '90d', 'ytd', 'custom']),
    tslib_1.__metadata("design:type", String)
], PeriodQuery.prototype, "period", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PeriodQuery.prototype, "from", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PeriodQuery.prototype, "to", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], PeriodQuery.prototype, "tz", void 0);
const MAX_CUSTOM_REPORT_DAYS = 3660;
class SaveUnreachableStatusesDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], SaveUnreachableStatusesDto.prototype, "statuses", void 0);
class CancelledOrdersQuery {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CancelledOrdersQuery.prototype, "from", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CancelledOrdersQuery.prototype, "to", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CancelledOrdersQuery.prototype, "tz", void 0);
class MonthQuery {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], MonthQuery.prototype, "monthKey", void 0);
class UpsertSpendDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertSpendDto.prototype, "monthKey", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertSpendDto.prototype, "campaignName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpsertSpendDto.prototype, "spendBdt", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertSpendDto.prototype, "notes", void 0);
class UpsertTargetDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpsertTargetDto.prototype, "monthKey", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['agent', 'team']),
    tslib_1.__metadata("design:type", String)
], UpsertTargetDto.prototype, "scope", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertTargetDto.prototype, "subjectKey", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    tslib_1.__metadata("design:type", String)
], UpsertTargetDto.prototype, "subjectLabel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpsertTargetDto.prototype, "targetOrders", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    tslib_1.__metadata("design:type", Number)
], UpsertTargetDto.prototype, "targetRevenueBdt", void 0);
let ReportsController = class ReportsController {
    constructor(reports) {
        this.reports = reports;
    }
    period(query) {
        if (query.period !== 'custom')
            return query.period ?? '30d';
        const timeZone = (0, zoned_date_range_1.resolveBusinessTimeZone)(query.tz);
        const fromDay = (0, zoned_date_range_1.parseCalendarDay)(query.from, timeZone);
        const toDay = (0, zoned_date_range_1.parseCalendarDay)(query.to, timeZone);
        if (!fromDay || !toDay) {
            throw new common_1.BadRequestException('Custom period needs from and to dates (YYYY-MM-DD).');
        }
        const from = (0, zoned_date_range_1.zonedStartOfDay)(fromDay, timeZone);
        const to = (0, zoned_date_range_1.zonedEndOfDay)(toDay, timeZone);
        if (from > to)
            throw new common_1.BadRequestException('From must be on or before To.');
        if (to.getTime() - from.getTime() > MAX_CUSTOM_REPORT_DAYS * 86_400_000) {
            throw new common_1.BadRequestException(`Pick a range of up to ${MAX_CUSTOM_REPORT_DAYS} days.`);
        }
        return { from, to };
    }
    reasonReportRange(query, reportName) {
        const timeZone = (0, zoned_date_range_1.resolveBusinessTimeZone)(query.tz);
        const today = (0, zoned_date_range_1.zonedYmd)(new Date(), timeZone);
        const todayText = `${today.y}-${String(today.m).padStart(2, '0')}-${String(today.d).padStart(2, '0')}`;
        const fromText = query.from?.trim() || todayText;
        const toText = query.to?.trim() || fromText;
        const fromDay = (0, zoned_date_range_1.parseCalendarDay)(fromText, timeZone);
        const toDay = (0, zoned_date_range_1.parseCalendarDay)(toText, timeZone);
        if (!fromDay || !toDay) {
            throw new common_1.BadRequestException(`${reportName} needs from and to dates (YYYY-MM-DD).`);
        }
        const from = (0, zoned_date_range_1.zonedStartOfDay)(fromDay, timeZone);
        const to = (0, zoned_date_range_1.zonedEndOfDay)(toDay, timeZone);
        if (from > to) {
            throw new common_1.BadRequestException('From must be on or before To.');
        }
        if (to.getTime() - from.getTime() > MAX_CUSTOM_REPORT_DAYS * 86_400_000) {
            throw new common_1.BadRequestException(`Pick a range of up to ${MAX_CUSTOM_REPORT_DAYS} days.`);
        }
        return { from, to, fromText, toText };
    }
    getCancelledOrders(user, query) {
        this.reports.requireOrg(user.organizationId);
        const range = this.reasonReportRange(query, 'Cancelled orders report');
        return this.reports.getCancelledOrders(user.organizationId, range.from, range.to, {
            from: range.fromText,
            to: range.toText,
        });
    }
    getOnHoldOrders(user, query) {
        this.reports.requireOrg(user.organizationId);
        const range = this.reasonReportRange(query, 'On hold orders report');
        return this.reports.getOnHoldOrders(user.organizationId, range.from, range.to, {
            from: range.fromText,
            to: range.toText,
        });
    }
    getUnreachableOrders(user, query) {
        this.reports.requireOrg(user.organizationId);
        const range = this.reasonReportRange(query, 'Unreachable orders report');
        return this.reports.getUnreachableOrders(user.organizationId, range.from, range.to, {
            from: range.fromText,
            to: range.toText,
        });
    }
    saveUnreachableStatuses(user, body) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.saveUnreachableStatuses(user.organizationId, body.statuses ?? []);
    }
    getCourierReport(user, query) {
        this.reports.requireOrg(user.organizationId);
        const range = this.reasonReportRange(query, 'Courier report');
        return this.reports.getCourierReport(user.organizationId, range.from, range.to, {
            from: range.fromText,
            to: range.toText,
        });
    }
    saveCourierReportStatuses(user, body) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.saveCourierReportStatuses(user.organizationId, body.statuses ?? []);
    }
    getSummary(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getSummary(user.organizationId, this.period(query));
    }
    getSales(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getSales(user.organizationId, this.period(query));
    }
    getRevenue(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getRevenue(user.organizationId, this.period(query));
    }
    getRepeatCustomers(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getRepeatCustomers(user.organizationId, this.period(query));
    }
    getRankedProducts(user, type, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getRankedProducts(user.organizationId, type, this.period(query));
    }
    getProductDaily(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getProductDaily(user.organizationId, this.period(query));
    }
    getEmployees(user, type, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getEmployees(user.organizationId, type, this.period(query));
    }
    getTeamTargets(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getTeamTargets(user.organizationId, this.period(query));
    }
    listTargets(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.listTargets(user.organizationId, query.monthKey);
    }
    upsertTarget(user, body) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.upsertTarget(user.organizationId, body);
    }
    async deleteTarget(user, id) {
        this.reports.requireOrg(user.organizationId);
        await this.reports.deleteTarget(user.organizationId, id);
        return { ok: true };
    }
    getMarketing(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getMarketing(user.organizationId, this.period(query));
    }
    listSpend(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.listMarketingSpend(user.organizationId, query.monthKey);
    }
    upsertSpend(user, body) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.upsertMarketingSpend(user.organizationId, body);
    }
    async deleteSpend(user, id) {
        this.reports.requireOrg(user.organizationId);
        await this.reports.deleteMarketingSpend(user.organizationId, id);
        return { ok: true };
    }
    getLeadSources(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getLeadSources(user.organizationId, this.period(query));
    }
    getUpsales(user, query) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getUpsales(user.organizationId, this.period(query));
    }
    getLoginHistory(user) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getLoginHistory(user.organizationId);
    }
    getPlatform(user) {
        this.reports.requireOrg(user.organizationId);
        return this.reports.getPlatform(user.organizationId);
    }
};
exports.ReportsController = ReportsController;
tslib_1.__decorate([
    (0, common_1.Get)('cancelled-orders'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Cancelled orders grouped by reason' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CancelledOrdersQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getCancelledOrders", null);
tslib_1.__decorate([
    (0, common_1.Get)('on-hold-orders'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    (0, swagger_1.ApiOperation)({ summary: 'On hold orders grouped by reason' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CancelledOrdersQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getOnHoldOrders", null);
tslib_1.__decorate([
    (0, common_1.Get)('unreachable-orders'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Unreachable orders grouped by selected status' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CancelledOrdersQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getUnreachableOrders", null);
tslib_1.__decorate([
    (0, common_1.Put)('unreachable-orders/statuses'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Save statuses counted in the unreachable report' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SaveUnreachableStatusesDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "saveUnreachableStatuses", null);
tslib_1.__decorate([
    (0, common_1.Get)('courier'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Courier orders grouped by saved status columns' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CancelledOrdersQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getCourierReport", null);
tslib_1.__decorate([
    (0, common_1.Put)('courier/statuses'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Save statuses shown as courier report columns' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, SaveUnreachableStatusesDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "saveCourierReportStatuses", null);
tslib_1.__decorate([
    (0, common_1.Get)('summary'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Report summary KPIs + trends' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getSummary", null);
tslib_1.__decorate([
    (0, common_1.Get)('sales'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getSales", null);
tslib_1.__decorate([
    (0, common_1.Get)('revenue'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getRevenue", null);
tslib_1.__decorate([
    (0, common_1.Get)('repeat-customers'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getRepeatCustomers", null);
tslib_1.__decorate([
    (0, common_1.Get)('products/:type'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('type')),
    tslib_1.__param(2, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getRankedProducts", null);
tslib_1.__decorate([
    (0, common_1.Get)('product-daily'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getProductDaily", null);
tslib_1.__decorate([
    (0, common_1.Get)('employees/:type'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('type')),
    tslib_1.__param(2, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getEmployees", null);
tslib_1.__decorate([
    (0, common_1.Get)('team-targets'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getTeamTargets", null);
tslib_1.__decorate([
    (0, common_1.Get)('targets'),
    (0, decorators_1.RequirePermissions)('reports.view', 'reports.export'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, MonthQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "listTargets", null);
tslib_1.__decorate([
    (0, common_1.Post)('targets'),
    (0, decorators_1.RequirePermissions)('reports.export', 'reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertTargetDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "upsertTarget", null);
tslib_1.__decorate([
    (0, common_1.Delete)('targets/:id'),
    (0, decorators_1.RequirePermissions)('reports.export', 'reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], ReportsController.prototype, "deleteTarget", null);
tslib_1.__decorate([
    (0, common_1.Get)('marketing'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getMarketing", null);
tslib_1.__decorate([
    (0, common_1.Get)('marketing/spend'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, MonthQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "listSpend", null);
tslib_1.__decorate([
    (0, common_1.Post)('marketing/spend'),
    (0, decorators_1.RequirePermissions)('reports.export', 'reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, UpsertSpendDto]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "upsertSpend", null);
tslib_1.__decorate([
    (0, common_1.Delete)('marketing/spend/:id'),
    (0, decorators_1.RequirePermissions)('reports.export', 'reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], ReportsController.prototype, "deleteSpend", null);
tslib_1.__decorate([
    (0, common_1.Get)('sources'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getLeadSources", null);
tslib_1.__decorate([
    (0, common_1.Get)('upsales'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PeriodQuery]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getUpsales", null);
tslib_1.__decorate([
    (0, common_1.Get)('login-history'),
    (0, decorators_1.RequirePermissions)('reports.view', 'security.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getLoginHistory", null);
tslib_1.__decorate([
    (0, common_1.Get)('platform'),
    (0, decorators_1.RequirePermissions)('reports.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ReportsController.prototype, "getPlatform", null);
exports.ReportsController = ReportsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Reports'),
    (0, common_1.Controller)('crm/reports'),
    tslib_1.__metadata("design:paramtypes", [reports_service_1.ReportsService])
], ReportsController);
