"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TikTokAdsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const tiktok_ads_service_1 = require("./tiktok-ads.service");
const LEVELS = new Set(['campaign', 'adgroup', 'ad']);
function splitQuery(value) {
    return value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
}
let TikTokAdsController = class TikTokAdsController {
    constructor(tiktok) {
        this.tiktok = tiktok;
    }
    settings(user) {
        return this.tiktok.getSettings(user.organizationId);
    }
    saveSettings(user, body) {
        return this.tiktok.saveSettings(user.organizationId, types_1.updateTikTokAdsSettingsSchema.parse(body));
    }
    test(user) {
        return this.tiktok.testConnection(user.organizationId);
    }
    sync(user, body) {
        return this.tiktok.sync(user.organizationId, types_1.tiktokAdsSyncRequestSchema.parse(body ?? {}));
    }
    dashboard(user, from, to, compareFrom, compareTo, advertiserIds, status, objectives, cprOp, cpr) {
        return this.tiktok.dashboard(user.organizationId, {
            from,
            to,
            compareFrom,
            compareTo,
            advertiserIds: splitQuery(advertiserIds),
            status,
            objectives: splitQuery(objectives),
            cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
        });
    }
    rows(user, level, from, to, compareFrom, compareTo, q, status, advertiserIds, objectives, cprOp, cpr, page, pageSize, sort, order) {
        return this.tiktok.list(user.organizationId, {
            level: LEVELS.has(level) ? level : 'campaign',
            from,
            to,
            compareFrom,
            compareTo,
            q,
            status,
            advertiserIds: splitQuery(advertiserIds),
            objectives: splitQuery(objectives),
            cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
            page: page ? Number(page) : undefined,
            pageSize: pageSize ? Number(pageSize) : undefined,
            sort,
            order: order === 'asc' ? 'asc' : 'desc',
        });
    }
    realSales(user, from, to, compareFrom, compareTo, advertiserIds, status, districts, objectives, cprOp, cpr) {
        return this.tiktok.realSales(user.organizationId, {
            from,
            to,
            compareFrom,
            compareTo,
            advertiserIds: splitQuery(advertiserIds),
            status,
            districts: splitQuery(districts),
            objectives: splitQuery(objectives),
            cprOp: cprOp === 'gte' || cprOp === 'lte' || cprOp === 'eq' ? cprOp : undefined,
            cpr: cpr != null && cpr !== '' ? Number(cpr) : undefined,
        });
    }
};
exports.TikTokAdsController = TikTokAdsController;
tslib_1.__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'settings.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "settings", null);
tslib_1.__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "saveSettings", null);
tslib_1.__decorate([
    (0, common_1.Post)('test'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "test", null);
tslib_1.__decorate([
    (0, common_1.Post)('sync'),
    (0, decorators_1.RequirePermissions)('settings.manage', 'campaigns.manage_budget'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "sync", null);
tslib_1.__decorate([
    (0, common_1.Get)('dashboard'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('compareFrom')),
    tslib_1.__param(4, (0, common_1.Query)('compareTo')),
    tslib_1.__param(5, (0, common_1.Query)('advertiserIds')),
    tslib_1.__param(6, (0, common_1.Query)('status')),
    tslib_1.__param(7, (0, common_1.Query)('objectives')),
    tslib_1.__param(8, (0, common_1.Query)('cprOp')),
    tslib_1.__param(9, (0, common_1.Query)('cpr')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "dashboard", null);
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
    tslib_1.__param(8, (0, common_1.Query)('advertiserIds')),
    tslib_1.__param(9, (0, common_1.Query)('objectives')),
    tslib_1.__param(10, (0, common_1.Query)('cprOp')),
    tslib_1.__param(11, (0, common_1.Query)('cpr')),
    tslib_1.__param(12, (0, common_1.Query)('page')),
    tslib_1.__param(13, (0, common_1.Query)('pageSize')),
    tslib_1.__param(14, (0, common_1.Query)('sort')),
    tslib_1.__param(15, (0, common_1.Query)('order')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "rows", null);
tslib_1.__decorate([
    (0, common_1.Get)('real-sales'),
    (0, decorators_1.RequirePermissions)('campaigns.view', 'settings.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('compareFrom')),
    tslib_1.__param(4, (0, common_1.Query)('compareTo')),
    tslib_1.__param(5, (0, common_1.Query)('advertiserIds')),
    tslib_1.__param(6, (0, common_1.Query)('status')),
    tslib_1.__param(7, (0, common_1.Query)('districts')),
    tslib_1.__param(8, (0, common_1.Query)('objectives')),
    tslib_1.__param(9, (0, common_1.Query)('cprOp')),
    tslib_1.__param(10, (0, common_1.Query)('cpr')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], TikTokAdsController.prototype, "realSales", null);
exports.TikTokAdsController = TikTokAdsController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — TikTok Ads'),
    (0, common_1.Controller)('crm/tiktok-ads'),
    tslib_1.__metadata("design:paramtypes", [tiktok_ads_service_1.TikTokAdsService])
], TikTokAdsController);
