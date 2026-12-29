"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeaveKioskController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const leave_service_1 = require("./leave.service");
const website_ingest_rate_limit_1 = require("./website-ingest-rate-limit");
const leaveKioskByIpLimiter = new website_ingest_rate_limit_1.SlidingWindowRateLimiter(30, 60_000);
const leaveKioskByPinLimiter = new website_ingest_rate_limit_1.SlidingWindowRateLimiter(10, 60_000);
function clientIp(req) {
    const xf = req.headers['x-forwarded-for'];
    if (typeof xf === 'string' && xf.trim())
        return xf.split(',')[0].trim();
    return req.ip || req.socket.remoteAddress || 'unknown';
}
let LeaveKioskController = class LeaveKioskController {
    constructor(leave) {
        this.leave = leave;
    }
    listTypes(slug) {
        return this.leave.listPublicTypes(slug);
    }
    createRequest(slug, body, req) {
        const payload = types_1.createPublicLeaveRequestPayloadSchema.parse(body);
        const ip = clientIp(req);
        const byIp = leaveKioskByIpLimiter.check(`ip:${ip}`);
        if (!byIp.allowed) {
            throw new common_1.BadRequestException('Too many leave requests from this network. Try again later.');
        }
        const byPin = leaveKioskByPinLimiter.check(`pin:${slug}:${payload.devicePin}`);
        if (!byPin.allowed) {
            throw new common_1.BadRequestException('Too many leave requests for this PIN. Try again later.');
        }
        return this.leave.createPublicRequest(slug, payload);
    }
};
exports.LeaveKioskController = LeaveKioskController;
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('types'),
    tslib_1.__param(0, (0, common_1.Param)('slug')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveKioskController.prototype, "listTypes", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('requests'),
    tslib_1.__param(0, (0, common_1.Param)('slug')),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__param(2, (0, common_1.Req)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], LeaveKioskController.prototype, "createRequest", null);
exports.LeaveKioskController = LeaveKioskController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Leave — Public kiosk'),
    (0, common_1.Controller)('public/tenants/:slug/leave'),
    tslib_1.__metadata("design:paramtypes", [leave_service_1.LeaveService])
], LeaveKioskController);
