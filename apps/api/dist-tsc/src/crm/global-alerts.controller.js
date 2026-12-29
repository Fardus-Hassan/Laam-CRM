"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalAlertsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const decorators_1 = require("../common/decorators");
const global_alerts_service_1 = require("./global-alerts.service");
const object_storage_service_1 = require("./object-storage.service");
let GlobalAlertsController = class GlobalAlertsController {
    constructor(alerts, storage) {
        this.alerts = alerts;
        this.storage = storage;
    }
    active(user) {
        return this.alerts.activeForUser(user.organizationId, user.userId);
    }
    stream(user) {
        return this.alerts.watchActive(user.organizationId, user.userId);
    }
    audience(user) {
        return this.alerts.audienceOptions(user.organizationId);
    }
    open(user) {
        return this.alerts.listOpen(user.organizationId);
    }
    templates(user) {
        return this.alerts.listTemplates(user.organizationId);
    }
    saveTemplate(user, body) {
        return this.alerts.saveTemplate(user.organizationId, user.userId, body);
    }
    async deleteTemplate(user, id) {
        await this.alerts.deleteTemplate(user.organizationId, id);
        return { ok: true };
    }
    runTemplate(user, id, body) {
        const minutes = Number(body?.durationMinutes ?? 0);
        return this.alerts.runTemplate(user.organizationId, user.userId, id, Number.isFinite(minutes) ? minutes : 0);
    }
    create(user, body) {
        return this.alerts.create(user.organizationId, user.userId, body);
    }
    upload(user, file) {
        return this.storage.uploadAlertAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            size: file.size,
            originalname: file.originalname,
        });
    }
    async dismiss(user, id) {
        await this.alerts.dismiss(user.organizationId, user.userId, id);
        return { ok: true };
    }
    async end(user, id) {
        await this.alerts.endForEveryone(user.organizationId, id);
        return { ok: true };
    }
};
exports.GlobalAlertsController = GlobalAlertsController;
tslib_1.__decorate([
    (0, common_1.Get)('active'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "active", null);
tslib_1.__decorate([
    (0, common_1.Sse)('stream'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Function)
], GlobalAlertsController.prototype, "stream", null);
tslib_1.__decorate([
    (0, common_1.Get)('audience'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "audience", null);
tslib_1.__decorate([
    (0, common_1.Get)('open'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "open", null);
tslib_1.__decorate([
    (0, common_1.Get)('templates'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "templates", null);
tslib_1.__decorate([
    (0, common_1.Post)('templates'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "saveTemplate", null);
tslib_1.__decorate([
    (0, common_1.Delete)('templates/:id'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], GlobalAlertsController.prototype, "deleteTemplate", null);
tslib_1.__decorate([
    (0, common_1.Post)('templates/:id/run'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "runTemplate", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Post)('attachments'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], GlobalAlertsController.prototype, "upload", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/dismiss'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], GlobalAlertsController.prototype, "dismiss", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/end'),
    (0, decorators_1.RequirePermissions)('alerts.manage'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], GlobalAlertsController.prototype, "end", null);
exports.GlobalAlertsController = GlobalAlertsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/alerts'),
    tslib_1.__metadata("design:paramtypes", [global_alerts_service_1.GlobalAlertsService,
        object_storage_service_1.ObjectStorageService])
], GlobalAlertsController);
