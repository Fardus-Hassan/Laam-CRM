"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StaffPresenceController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const rxjs_1 = require("rxjs");
const decorators_1 = require("../common/decorators");
const staff_presence_service_1 = require("./staff-presence.service");
class PresenceTabDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    (0, class_validator_1.MaxLength)(80),
    tslib_1.__metadata("design:type", String)
], PresenceTabDto.prototype, "tabId", void 0);
class PresenceHeartbeatDto extends PresenceTabDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsIn)(['active', 'away']),
    tslib_1.__metadata("design:type", String)
], PresenceHeartbeatDto.prototype, "state", void 0);
let StaffPresenceController = class StaffPresenceController {
    constructor(presence) {
        this.presence = presence;
    }
    list(user) {
        if (!user.organizationId)
            return [];
        return this.presence.list(user.organizationId);
    }
    stream(user) {
        if (!user.organizationId) {
            return new rxjs_1.Observable((subscriber) => {
                subscriber.next({ data: { type: 'presence', people: [] } });
            });
        }
        return this.presence.watch(user.organizationId);
    }
    heartbeat(user, body) {
        if (user.organizationId) {
            this.presence.heartbeat(user.organizationId, user.userId, body.tabId, body.state);
        }
        return { ok: true };
    }
    leave(user, body) {
        if (user.organizationId) {
            this.presence.leave(user.organizationId, user.userId, body.tabId);
        }
        return { ok: true };
    }
};
exports.StaffPresenceController = StaffPresenceController;
tslib_1.__decorate([
    (0, common_1.Get)(),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffPresenceController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Sse)('stream'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", rxjs_1.Observable)
], StaffPresenceController.prototype, "stream", null);
tslib_1.__decorate([
    (0, common_1.Post)('heartbeat'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PresenceHeartbeatDto]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffPresenceController.prototype, "heartbeat", null);
tslib_1.__decorate([
    (0, common_1.Post)('leave'),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, PresenceTabDto]),
    tslib_1.__metadata("design:returntype", void 0)
], StaffPresenceController.prototype, "leave", null);
exports.StaffPresenceController = StaffPresenceController = tslib_1.__decorate([
    (0, common_1.Controller)('crm/presence'),
    tslib_1.__metadata("design:paramtypes", [staff_presence_service_1.StaffPresenceService])
], StaffPresenceController);
