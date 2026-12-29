"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TenantMiddleware = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const tenant_util_1 = require("./tenant.util");
let TenantMiddleware = class TenantMiddleware {
    use(req, _res, next) {
        req.tenantSlug = (0, tenant_util_1.resolveTenantSlugFromRequest)(req);
        next();
    }
};
exports.TenantMiddleware = TenantMiddleware;
exports.TenantMiddleware = TenantMiddleware = tslib_1.__decorate([
    (0, common_1.Injectable)()
], TenantMiddleware);
