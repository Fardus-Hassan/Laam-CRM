"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CourierWebhookController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../common/decorators");
const courier_webhook_service_1 = require("./courier-webhook.service");
let CourierWebhookController = class CourierWebhookController {
    constructor(webhooks) {
        this.webhooks = webhooks;
    }
    async pathao(token, headers, body, res) {
        return this.reply(res, 'pathao', token, headers, body);
    }
    async carrybee(token, headers, body, res) {
        return this.reply(res, 'carrybee', token, headers, body);
    }
    async reply(res, provider, token, headers, body) {
        try {
            const result = await this.webhooks.handle(provider, token, headers, body);
            for (const [key, value] of Object.entries(result.headers)) {
                res.setHeader(key, value);
            }
            return res.status(result.status).json(result.body);
        }
        catch (err) {
            if (err instanceof common_1.HttpException) {
                const status = err.getStatus();
                const payload = err.getResponse();
                return res.status(status).json(typeof payload === 'string' ? { ok: false, message: payload } : payload);
            }
            throw err;
        }
    }
};
exports.CourierWebhookController = CourierWebhookController;
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('pathao/:token'),
    (0, swagger_1.ApiOperation)({
        summary: 'Pathao parcel webhook. Auth: URL token + X-Pathao-Signature secret. Status is re-read from Pathao.',
    }),
    tslib_1.__param(0, (0, common_1.Param)('token')),
    tslib_1.__param(1, (0, common_1.Headers)()),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__param(3, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CourierWebhookController.prototype, "pathao", null);
tslib_1.__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Post)('carrybee/:token'),
    (0, swagger_1.ApiOperation)({
        summary: 'Carrybee parcel webhook. Auth: URL token + X-Carrybee-Webhook-Signature. Status is re-read from Carrybee.',
    }),
    tslib_1.__param(0, (0, common_1.Param)('token')),
    tslib_1.__param(1, (0, common_1.Headers)()),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__param(3, (0, common_1.Res)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [String, Object, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], CourierWebhookController.prototype, "carrybee", null);
exports.CourierWebhookController = CourierWebhookController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('Courier webhooks'),
    (0, common_1.Controller)('crm/webhooks'),
    tslib_1.__metadata("design:paramtypes", [courier_webhook_service_1.CourierWebhookService])
], CourierWebhookController);
