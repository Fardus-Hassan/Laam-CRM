"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MetaAdsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const meta_ads_service_1 = require("./meta-ads.service");
const LEVELS = new Set(['campaign', 'adset', 'ad']);
function splitQuery(value) {
    return value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
}
let MetaAdsController = class MetaAdsController {
    constructor(meta) {
        this.meta = meta;
    }
    settings(user) {
        return this.meta.getSettings(user.organizationId);
    }
    saveSettings(user, body) {
        return this.meta.saveSettings(user.organizationId, types_1.updateMetaAdsSettingsSchema.parse(body));
    }
    test(user) {
        return this.meta.testConnection(user.organizationId);
    }
    fx(user) {
        return this.meta.getFx(user.organizationId);
    }
    saveFx(user, body) {
        return this.meta.setFx(user.organizationId, types_1.metaAdsFxSchema.parse(body).usdToBdt);
    }
    sync(user, body) {
        return this.meta.sync(user.organizationId, types_1.metaAdsSyncRequestSchema.parse(body ?? {}));
    }
    dashboard(user, from, to, compareFrom, compareTo, adAccountIds, status, locations, genders, ages, objectives, cprOp, cpr) {
        const op = cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined;
        return this.meta.dashboard(user.organizationId, {
            from,
            to,
            compareFrom,
            compareTo,
            adAccountIds: adAccountIds?.split(',').map((id) => id.trim()).filter(Boolean),
            status,
            locations: splitQuery(locations),
            genders: splitQuery(genders),
            ages: splitQuery(ages),
            objectives: splitQuery(objectives),
            cprOp: op,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
        });
    }
    realSales(user, from, to, compareFrom, compareTo, adAccountIds, status, districts, objectives, cprOp, cpr) {
        const op = cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined;
        return this.meta.realSales(user.organizationId, {
            from,
            to,
            compareFrom,
            compareTo,
            adAccountIds: adAccountIds?.split(',').map((id) => id.trim()).filter(Boolean),
            status,
            districts: splitQuery(districts),
            objectives: splitQuery(objectives),
            cprOp: op,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
        });
    }
    summary(user, from, to, objectives) {
        return this.meta.summary(user.organizationId, from, to, splitQuery(objectives));
    }
    rows(user, level, from, to, compareFrom, compareTo, q, status, adAccountId, adAccountIds, locations, genders, ages, objectives, cprOp, cpr, page, pageSize, sort, order) {
        return this.meta.list(user.organizationId, {
            level: LEVELS.has(level) ? level : 'campaign',
            from,
            to,
            compareFrom,
            compareTo,
            q,
            status,
            adAccountId,
            adAccountIds: splitQuery(adAccountIds),
            locations: splitQuery(locations),
            genders: splitQuery(genders),
            ages: splitQuery(ages),
            objectives: splitQuery(objectives),
            cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
            sort,
            order: order === 'asc' ? 'asc' : 'desc',
        });
    }
};
exports.MetaAdsController = MetaAdsController;
tslib_1.__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "settings", null);
tslib_1.__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "saveSettings", null);
tslib_1.__decorate([
    (0, common_1.Post)('test'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "test", null);
tslib_1.__decorate([
    (0, common_1.Get)('fx'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage', 'settings.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "fx", null);
tslib_1.__decorate([
    (0, common_1.Put)('fx'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'campaigns.manage_budget'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "saveFx", null);
tslib_1.__decorate([
    (0, common_1.Post)('sync'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'campaigns.manage_budget'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "sync", null);
tslib_1.__decorate([
    (0, common_1.Get)('dashboard'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('compareFrom')),
    tslib_1.__param(4, (0, common_1.Query)('compareTo')),
    tslib_1.__param(5, (0, common_1.Query)('adAccountIds')),
    tslib_1.__param(6, (0, common_1.Query)('status')),
    tslib_1.__param(7, (0, common_1.Query)('locations')),
    tslib_1.__param(8, (0, common_1.Query)('genders')),
    tslib_1.__param(9, (0, common_1.Query)('ages')),
    tslib_1.__param(10, (0, common_1.Query)('objectives')),
    tslib_1.__param(11, (0, common_1.Query)('cprOp')),
    tslib_1.__param(12, (0, common_1.Query)('cpr')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "dashboard", null);
tslib_1.__decorate([
    (0, common_1.Get)('real-sales'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('compareFrom')),
    tslib_1.__param(4, (0, common_1.Query)('compareTo')),
    tslib_1.__param(5, (0, common_1.Query)('adAccountIds')),
    tslib_1.__param(6, (0, common_1.Query)('status')),
    tslib_1.__param(7, (0, common_1.Query)('districts')),
    tslib_1.__param(8, (0, common_1.Query)('objectives')),
    tslib_1.__param(9, (0, common_1.Query)('cprOp')),
    tslib_1.__param(10, (0, common_1.Query)('cpr')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "realSales", null);
tslib_1.__decorate([
    (0, common_1.Get)('summary'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('objectives')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "summary", null);
tslib_1.__decorate([
    (0, common_1.Get)('rows'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('level')),
    tslib_1.__param(2, (0, common_1.Query)('from')),
    tslib_1.__param(3, (0, common_1.Query)('to')),
    tslib_1.__param(4, (0, common_1.Query)('compareFrom')),
    tslib_1.__param(5, (0, common_1.Query)('compareTo')),
    tslib_1.__param(6, (0, common_1.Query)('q')),
    tslib_1.__param(7, (0, common_1.Query)('status')),
    tslib_1.__param(8, (0, common_1.Query)('adAccountId')),
    tslib_1.__param(9, (0, common_1.Query)('adAccountIds')),
    tslib_1.__param(10, (0, common_1.Query)('locations')),
    tslib_1.__param(11, (0, common_1.Query)('genders')),
    tslib_1.__param(12, (0, common_1.Query)('ages')),
    tslib_1.__param(13, (0, common_1.Query)('objectives')),
    tslib_1.__param(14, (0, common_1.Query)('cprOp')),
    tslib_1.__param(15, (0, common_1.Query)('cpr')),
    tslib_1.__param(16, (0, common_1.Query)('page')),
    tslib_1.__param(17, (0, common_1.Query)('pageSize')),
    tslib_1.__param(18, (0, common_1.Query)('sort')),
    tslib_1.__param(19, (0, common_1.Query)('order')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], MetaAdsController.prototype, "rows", null);
exports.MetaAdsController = MetaAdsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Meta Ads'),
    (0, common_1.Controller)('crm/meta-ads'),
    tslib_1.__metadata("design:paramtypes", [meta_ads_service_1.MetaAdsService])
], MetaAdsController);
