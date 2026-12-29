"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZktecoAdmsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const attendance_service_1 = require("./attendance.service");
const zkteco_adms_rate_limit_1 = require("./zkteco-adms-rate-limit");
const zkteco_adms_util_1 = require("./zkteco-adms.util");
function clientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
}
function allowAdms(req, sn) {
    const serial = (sn ?? '').trim().toUpperCase();
    const ip = clientIp(req);
    if (serial) {
        const bySn = zkteco_adms_rate_limit_1.admsBySerialLimiter.check(`sn:${serial}`);
        if (!bySn.allowed)
            return false;
    }
    const byIp = zkteco_adms_rate_limit_1.admsByIpLimiter.check(`ip:${ip}`);
    return byIp.allowed;
}
/**
 * ZKTeco ADMS / Push endpoints (no JWT).
 * Mounted at /iclock/* (excluded from global /api prefix).
 */
let ZktecoAdmsController = class ZktecoAdmsController {
    constructor(attendance) {
        this.attendance = attendance;
    }
    async cdataGet(sn, options, req, res) {
        if (!allowAdms(req, sn)) {
            return res.status(200).send('OK');
        }
        if (sn)
            await this.attendance.touchDevice(sn);
        // Minimal options payload many firmwares accept
        if (options === 'all') {
            return res.status(200).send('GET OPTION FROM: all\nATTLOGStamp=0\nOPERLOGStamp=0\n');
        }
        return res.status(200).send('OK');
    }
    async cdataPost(sn, table, req, res) {
        if (!allowAdms(req, sn)) {
            return res.status(200).send('OK');
        }
        const serial = (sn ?? '').trim();
        if (!serial) {
            return res.status(200).send('OK');
        }
        const raw = (0, zkteco_adms_util_1.extractRawBody)(req.body);
        const tableName = (table ?? '').toUpperCase();
        if (tableName === 'ATTLOG' || (!tableName && raw.includes('\t'))) {
            await this.attendance.ingestAttLog(serial, raw);
        }
        else {
            await this.attendance.touchDevice(serial);
        }
        return res.status(200).send('OK');
    }
    async getRequest(sn, req, res) {
        if (!allowAdms(req, sn)) {
            return res.status(200).send('OK');
        }
        if (sn)
            await this.attendance.touchDevice(sn);
        return res.status(200).send('OK');
    }
    deviceCmd(req, res) {
        if (!allowAdms(req)) {
            return res.status(200).send('OK');
        }
        return res.status(200).send('OK');
    }
};
exports.ZktecoAdmsController = ZktecoAdmsController;
tslib_1.__decorate([
    (0, common_1.Get)('cdata'),
    (0, common_1.Header)('Content-Type', 'text/plain'),
    tslib_1.__param(0, (0, common_1.Query)('SN')),
    tslib_1.__param(1, (0, common_1.Query)('options')),
    tslib_1.__param(2, (0, common_1.Req)()),
    tslib_1.__param(3, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], ZktecoAdmsController.prototype, "cdataGet", null);
tslib_1.__decorate([
    (0, common_1.Post)('cdata'),
    (0, common_1.Header)('Content-Type', 'text/plain'),
    tslib_1.__param(0, (0, common_1.Query)('SN')),
    tslib_1.__param(1, (0, common_1.Query)('table')),
    tslib_1.__param(2, (0, common_1.Req)()),
    tslib_1.__param(3, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], ZktecoAdmsController.prototype, "cdataPost", null);
tslib_1.__decorate([
    (0, common_1.Get)('getrequest'),
    (0, common_1.Header)('Content-Type', 'text/plain'),
    tslib_1.__param(0, (0, common_1.Query)('SN')),
    tslib_1.__param(1, (0, common_1.Req)()),
    tslib_1.__param(2, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], ZktecoAdmsController.prototype, "getRequest", null);
tslib_1.__decorate([
    (0, common_1.Post)('devicecmd'),
    (0, common_1.Header)('Content-Type', 'text/plain'),
    tslib_1.__param(0, (0, common_1.Req)()),
    tslib_1.__param(1, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], ZktecoAdmsController.prototype, "deviceCmd", null);
exports.ZktecoAdmsController = ZktecoAdmsController = tslib_1.__decorate([
    (0, swagger_1.ApiExcludeController)(),
    (0, decorators_1.Public)(),
    (0, common_1.Controller)('iclock'),
    tslib_1.__metadata("design:paramtypes", [attendance_service_1.AttendanceService])
], ZktecoAdmsController);
