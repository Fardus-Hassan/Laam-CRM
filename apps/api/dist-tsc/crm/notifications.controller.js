"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const decorators_1 = require("../common/decorators");
const notifications_service_1 = require("./notifications.service");
function parseOptionalLimit(raw) {
    if (raw === undefined || raw === null || raw === '') {
        return undefined;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || !Number.isInteger(n)) {
        throw new common_1.BadRequestException('limit must be an integer number');
    }
    if (n < 1 || n > 50) {
        throw new common_1.BadRequestException('limit must be between 1 and 50');
    }
    return n;
}
class BulkDeleteNotificationsDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayNotEmpty)(),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkDeleteNotificationsDto.prototype, "ids", void 0);
let NotificationsController = class NotificationsController {
    constructor(notifications) {
        this.notifications = notifications;
    }
    list(user, cursor, limitRaw, search, date, dateFrom, dateTo) {
        return this.notifications.listForUser(user.userId, {
            cursor: cursor?.trim() || undefined,
            limit: parseOptionalLimit(limitRaw),
            search: search?.trim() || undefined,
            date: date?.trim() || undefined,
            dateFrom: dateFrom?.trim() || undefined,
            dateTo: dateTo?.trim() || undefined,
        });
    }
    unreadCount(user) {
        return this.notifications.unreadCount(user.userId);
    }
    stream(user) {
        return this.notifications.watchUnread(user.userId);
    }
    async markAllRead(user) {
        await this.notifications.markAllRead(user.userId);
        return { ok: true };
    }
    bulkDelete(user, body) {
        return this.notifications.deleteMany(user.userId, body.ids);
    }
    async markRead(user, id) {
        await this.notifications.markRead(user.userId, id);
        return { ok: true };
    }
    async remove(user, id) {
        await this.notifications.deleteOne(user.userId, id);
        return { ok: true };
    }
};
exports.NotificationsController = NotificationsController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('cursor')),
    tslib_1.__param(2, (0, common_1.Query)('limit')),
    tslib_1.__param(3, (0, common_1.Query)('search')),
    tslib_1.__param(4, (0, common_1.Query)('date')),
    tslib_1.__param(5, (0, common_1.Query)('dateFrom')),
    tslib_1.__param(6, (0, common_1.Query)('dateTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], NotificationsController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)('unread-count'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], NotificationsController.prototype, "unreadCount", null);
tslib_1.__decorate([
    (0, common_1.Sse)('stream'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Function)
], NotificationsController.prototype, "stream", null);
tslib_1.__decorate([
    (0, common_1.Post)('read-all'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], NotificationsController.prototype, "markAllRead", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk-delete'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkDeleteNotificationsDto]),
    tslib_1.__metadata("design:returntype", void 0)
], NotificationsController.prototype, "bulkDelete", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/read'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], NotificationsController.prototype, "markRead", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('notifications.view'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], NotificationsController.prototype, "remove", null);
exports.NotificationsController = NotificationsController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/notifications'),
    tslib_1.__metadata("design:paramtypes", [notifications_service_1.NotificationsService])
], NotificationsController);
