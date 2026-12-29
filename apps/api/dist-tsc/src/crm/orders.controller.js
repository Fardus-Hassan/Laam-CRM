"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrdersController = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const multer_1 = require("multer");
const types_1 = require("@laam/types");
const decorators_1 = require("../common/decorators");
const actor_util_1 = require("../common/actor.util");
const permission_resolver_service_1 = require("../common/permission-resolver.service");
const order_access_acl_1 = require("../common/order-access-acl");
const courier_live_tracking_service_1 = require("./courier-live-tracking.service");
const object_storage_service_1 = require("./object-storage.service");
const order_payments_service_1 = require("./order-payments.service");
const incomplete_orders_service_1 = require("./incomplete-orders.service");
const order_presence_service_1 = require("./order-presence.service");
const order_realtime_service_1 = require("./order-realtime.service");
const orders_service_1 = require("./orders.service");
const actor_util_2 = require("../common/actor.util");
class CreateOrderLineDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderLineDto.prototype, "productName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderLineDto.prototype, "sku", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderLineDto.prototype, "productId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderLineDto.prototype, "variantId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderLineDto.prototype, "variationLabel", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    tslib_1.__metadata("design:type", Number)
], CreateOrderLineDto.prototype, "quantity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderLineDto.prototype, "unitPrice", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderLineDto.prototype, "discount", void 0);
class CreateOrderDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "customerName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "customerPhone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "customerEmail", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "altMobile", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "shippingAddress", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "shippingArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "source", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "followUpDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "statusReason", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "paymentStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "paymentMethod", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "deliveryCharge", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "discount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "paidAmount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CreateOrderLineDto),
    tslib_1.__metadata("design:type", Array)
], CreateOrderDto.prototype, "lineItems", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "customerNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "courierNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "packingNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "assignedUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['auto_split', 'specific_member']),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "assignmentMode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateOrderDto.prototype, "routingTeamIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "routingUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], CreateOrderDto.prototype, "skipFollowup", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "couponCode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "leadId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "customerTag", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "orderTag", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "referenceNo", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "orderDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "courierChargedToMe", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "pathaoCity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "pathaoZone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "pathaoArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "pathaoCityId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "pathaoZoneId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "pathaoAreaId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "carrybeeCity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "carrybeeZone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "carrybeeArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "carrybeeCityId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "carrybeeZoneId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "carrybeeAreaId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "utmSource", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "utmId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "utmContent", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "utmCampaign", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], CreateOrderDto.prototype, "courierWeightKg", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CreateOrderDto.prototype, "courierDeliveryType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateOrderDto.prototype, "attachmentNames", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], CreateOrderDto.prototype, "attachmentUrls", void 0);
class BulkDeleteIncompleteDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], BulkDeleteIncompleteDto.prototype, "ids", void 0);
class UpdateOrderDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "customerName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "customerPhone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "customerEmail", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "altMobile", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "shippingAddress", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "shippingArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "district", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "source", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "followUpDate", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "statusReason", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "paymentStatus", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "paymentMethod", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], UpdateOrderDto.prototype, "deliveryCharge", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], UpdateOrderDto.prototype, "discount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Number)
], UpdateOrderDto.prototype, "paidAmount", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "notes", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "customerNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "courierNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "packingNote", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "referenceNo", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateOrderDto.prototype, "skipFollowup", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "couponCode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "customerTag", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "orderTag", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "assignedAgentName", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "assignedUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "pathaoCity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "pathaoZone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "pathaoArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "pathaoCityId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "pathaoZoneId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "pathaoAreaId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "carrybeeCity", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "carrybeeZone", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "carrybeeArea", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "carrybeeCityId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "carrybeeZoneId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "carrybeeAreaId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CreateOrderLineDto),
    tslib_1.__metadata("design:type", Array)
], UpdateOrderDto.prototype, "lineItems", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateOrderDto.prototype, "attachmentNames", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], UpdateOrderDto.prototype, "attachmentUrls", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "utmSource", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "utmId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "utmContent", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], UpdateOrderDto.prototype, "utmCampaign", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => value === null || value === undefined || value === ''
        ? value
        : Number(value)),
    (0, class_validator_1.IsNumber)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "courierWeightKg", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "courierDeliveryType", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", Object)
], UpdateOrderDto.prototype, "fulfillmentWarehouseId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    tslib_1.__metadata("design:type", Boolean)
], UpdateOrderDto.prototype, "quietFulfillmentDefault", void 0);
class RoutingRuleDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], RoutingRuleDto.prototype, "mode", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], RoutingRuleDto.prototype, "teamIds", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], RoutingRuleDto.prototype, "assigneeUserId", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    tslib_1.__metadata("design:type", Array)
], RoutingRuleDto.prototype, "disabledUserIds", void 0);
class StatusRoutingRuleDto extends RoutingRuleDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], StatusRoutingRuleDto.prototype, "status", void 0);
class RoutingConfigDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => RoutingRuleDto),
    tslib_1.__metadata("design:type", RoutingRuleDto)
], RoutingConfigDto.prototype, "orderRouting", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => RoutingRuleDto),
    tslib_1.__metadata("design:type", RoutingRuleDto)
], RoutingConfigDto.prototype, "courierRouting", void 0);
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => StatusRoutingRuleDto),
    tslib_1.__metadata("design:type", Array)
], RoutingConfigDto.prototype, "statusRules", void 0);
class CustomerCreateSourceDto {
}
tslib_1.__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    tslib_1.__metadata("design:type", String)
], CustomerCreateSourceDto.prototype, "value", void 0);
function parseBoolQuery(value) {
    if (value === 'true' || value === '1')
        return true;
    if (value === 'false' || value === '0')
        return false;
    return undefined;
}
function optionalNumberQuery(value) {
    return value != null && value !== '' ? Number(value) : undefined;
}
/** Order list filters from the query string — shared by the list and its summaries. */
function parseOrderListFilters(q) {
    return {
        status: q.status,
        source: q.source,
        search: q.search,
        courier: q.courier,
        courierStatusSlug: q.courierStatusSlug,
        employee: q.employee,
        district: q.district,
        excludeDistrict: parseBoolQuery(q.excludeDistrict),
        excludeStatus: parseBoolQuery(q.excludeStatus),
        excludeSource: parseBoolQuery(q.excludeSource),
        excludeCourier: parseBoolQuery(q.excludeCourier),
        websiteStoreIds: q.websiteStoreIds,
        utmProperty: q.utmProperty,
        utmValue: q.utmValue,
        recoveredFromIncomplete: parseBoolQuery(q.recoveredFromIncomplete),
        tz: q.tz,
        paymentStatus: q.paymentStatus,
        product: q.product,
        productId: q.productId,
        amountMin: optionalNumberQuery(q.amountMin),
        amountMax: optionalNumberQuery(q.amountMax),
        pathaoCity: q.pathaoCity,
        pathaoZone: q.pathaoZone,
        noteStatus: q.noteStatus,
        dateRange: q.dateRange,
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
        createdTimeFrom: q.createdTimeFrom,
        createdTimeTo: q.createdTimeTo,
        courierDateRange: q.courierDateRange,
        courierDateFrom: q.courierDateFrom,
        courierDateTo: q.courierDateTo,
        courierTimeFrom: q.courierTimeFrom,
        courierTimeTo: q.courierTimeTo,
        followUpDue: parseBoolQuery(q.followUpDue),
        staleHours: optionalNumberQuery(q.staleHours),
        repeatCustomer: parseBoolQuery(q.repeatCustomer),
        outcome: q.outcome,
        courierSubmitFailed: parseBoolQuery(q.courierSubmitFailed),
        incompleteReason: q.incompleteReason,
        sortBy: q.sortBy,
        sortDir: q.sortDir,
    };
}
let OrdersController = class OrdersController {
    constructor(orders, payments, incomplete, storage, orderRealtime, orderPresence, permissions, courierLive) {
        this.orders = orders;
        this.payments = payments;
        this.incomplete = incomplete;
        this.storage = storage;
        this.orderRealtime = orderRealtime;
        this.orderPresence = orderPresence;
        this.permissions = permissions;
        this.courierLive = courierLive;
    }
    actor(user) {
        return (0, actor_util_1.actorFromUser)(user);
    }
    toCreateInput(body) {
        return {
            customerName: body.customerName,
            customerPhone: body.customerPhone,
            customerEmail: body.customerEmail,
            altMobile: body.altMobile,
            shippingAddress: body.shippingAddress,
            shippingArea: body.shippingArea ?? body.district ?? '',
            district: body.district,
            source: body.source,
            status: (body.status ?? 'pending'),
            followUpDate: body.followUpDate,
            statusReason: body.statusReason,
            paymentStatus: body.paymentStatus,
            paymentMethod: body.paymentMethod,
            deliveryCharge: body.deliveryCharge ?? 0,
            discount: body.discount ?? 0,
            paidAmount: body.paidAmount,
            lineItems: body.lineItems,
            notes: body.notes,
            customerNote: body.customerNote,
            courierNote: body.courierNote,
            packingNote: body.packingNote,
            assignedAgentName: body.assignedAgentName,
            assignedUserId: body.assignedUserId,
            assignmentMode: body.assignmentMode,
            routingTeamIds: body.routingTeamIds,
            routingUserId: body.routingUserId,
            skipFollowup: body.skipFollowup,
            couponCode: body.couponCode,
            leadId: body.leadId,
            customerTag: body.customerTag,
            orderTag: body.orderTag,
            referenceNo: body.referenceNo,
            orderDate: body.orderDate,
            courierChargedToMe: body.courierChargedToMe,
            pathaoCity: body.pathaoCity,
            pathaoZone: body.pathaoZone,
            pathaoArea: body.pathaoArea,
            pathaoCityId: body.pathaoCityId,
            pathaoZoneId: body.pathaoZoneId,
            pathaoAreaId: body.pathaoAreaId,
            carrybeeCity: body.carrybeeCity,
            carrybeeZone: body.carrybeeZone,
            carrybeeArea: body.carrybeeArea,
            carrybeeCityId: body.carrybeeCityId,
            carrybeeZoneId: body.carrybeeZoneId,
            carrybeeAreaId: body.carrybeeAreaId,
            utmSource: body.utmSource,
            utmId: body.utmId,
            utmContent: body.utmContent,
            utmCampaign: body.utmCampaign,
            courierWeightKg: body.courierWeightKg,
            courierDeliveryType: body.courierDeliveryType,
            attachmentNames: body.attachmentNames,
            attachmentUrls: body.attachmentUrls,
        };
    }
    formOptions(user) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.getFormOptions(user.organizationId, user.userId);
    }
    statusTransitionShortcuts(user, fromStatus, limitRaw) {
        this.orders.requireOrg(user.organizationId);
        const limit = limitRaw ? Number(limitRaw) : undefined;
        return this.orders.getStatusTransitionShortcuts(user.organizationId, user.userId, String(fromStatus ?? ''), { limit: Number.isFinite(limit) ? limit : undefined });
    }
    async statusCounts(user) {
        this.orders.requireOrg(user.organizationId);
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        const counts = await this.orders.getNavStatusCounts(user.organizationId, {
            visibleToUserId: acl.assignedOnly ? user.userId : undefined,
            allowedStatuses: acl.restricted ? acl.allowedSlugs : undefined,
        });
        if (!acl.restricted)
            return counts;
        const byStatus = {};
        for (const [slug, count] of Object.entries(counts.byStatus)) {
            if ((0, order_access_acl_1.canAccessOrderSlug)(acl, slug))
                byStatus[slug] = count;
        }
        return {
            ...counts,
            byStatus,
            byIncompleteReason: (0, order_access_acl_1.canAccessOrderSlug)(acl, 'incomplete')
                ? counts.byIncompleteReason
                : {},
        };
    }
    async agentSummary(user, query) {
        this.orders.requireOrg(user.organizationId);
        const filters = await this.aclScopedListFilters(user, query);
        const teamView = await this.permissions.userHasPermission(user.userId, [
            'orders.assign',
            'reports.view',
        ]);
        return this.orders.agentSummary(user.organizationId, {
            ...filters,
            groupBy: query.groupBy === 'logistic' ? 'logistic' : 'sales',
            self: teamView ? undefined : { userId: user.userId, name: user.name },
        });
    }
    realtime(user) {
        this.orders.requireOrg(user.organizationId);
        return this.orderRealtime.watchOrganization(user.organizationId);
    }
    listPresence(user) {
        this.orders.requireOrg(user.organizationId);
        return { items: this.orderPresence.listOpen(user.organizationId) };
    }
    async heartbeatPresence(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        const facts = await this.orders.findOrderAccessFacts(user.organizationId, id);
        if (!facts)
            throw new common_1.BadRequestException('Order not found');
        const firstOpened = await this.orders.markMemberOpened(user.organizationId, facts.id, {
            userId: user.userId,
            name: (0, actor_util_2.formatActorLabel)(user.name, user.email),
        });
        const snapshot = this.orderPresence.heartbeat(user.organizationId, facts.id, {
            userId: user.userId,
            name: (0, actor_util_2.formatActorLabel)(user.name, user.email),
        });
        return { ...snapshot, firstOpened };
    }
    async leavePresence(user, id) {
        this.orders.requireOrg(user.organizationId);
        const facts = await this.orders.findOrderAccessFacts(user.organizationId, id);
        if (!facts)
            throw new common_1.BadRequestException('Order not found');
        return this.orderPresence.leave(user.organizationId, facts.id, user.userId);
    }
    async bulkFollowUp(user, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrdersAccess(user, body.orderIds ?? []);
        return this.orders.bulkSetFollowUp(user.organizationId, body.orderIds ?? [], body.followUpDate ?? '', this.actor(user), body.statusReason);
    }
    async bulkAction(user, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrdersAccess(user, body.orderIds ?? []);
        return this.orders.bulkAction(user.organizationId, {
            action: body.action ?? 'status_change',
            orderIds: body.orderIds ?? [],
            status: body.status,
            followUpDate: body.followUpDate,
            statusReason: body.statusReason,
            employeeName: body.employeeName,
            employeeUserId: body.employeeUserId,
            employeeUserIds: body.employeeUserIds,
            courier: body.courier,
            fulfillmentWarehouseId: body.fulfillmentWarehouseId,
            confirmRemoteCancelled: body.confirmRemoteCancelled,
            assignmentMode: body.assignmentMode,
            routingTeamIds: body.routingTeamIds,
            routingUserId: body.routingUserId,
        }, this.actor(user));
    }
    getRoutingConfig(user) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.getRoutingConfig(user.organizationId);
    }
    updateRoutingConfig(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.updateRoutingConfig(user.organizationId, {
            orderRouting: body.orderRouting
                ? {
                    mode: body.orderRouting.mode ?? 'auto_split',
                    teamIds: body.orderRouting.teamIds ?? [],
                    assigneeUserId: body.orderRouting.assigneeUserId,
                    disabledUserIds: body.orderRouting.disabledUserIds ?? [],
                }
                : undefined,
            courierRouting: body.courierRouting
                ? {
                    mode: body.courierRouting.mode ?? 'auto_split',
                    teamIds: body.courierRouting.teamIds ?? [],
                    assigneeUserId: body.courierRouting.assigneeUserId,
                    disabledUserIds: body.courierRouting.disabledUserIds ?? [],
                }
                : undefined,
            statusRules: body.statusRules?.map((rule) => ({
                status: rule.status,
                mode: rule.mode ?? 'auto_split',
                teamIds: rule.teamIds ?? [],
                assigneeUserId: rule.assigneeUserId,
                disabledUserIds: rule.disabledUserIds ?? [],
            })),
        });
    }
    setCustomerCreateSource(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.setCustomerCreateSource(user.organizationId, body.value ?? '');
    }
    listFormOptions(user, kind) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.listFormOptionRows(user.organizationId, kind);
    }
    createFormOption(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.createFormOption(user.organizationId, body);
    }
    ensureStatus(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.ensureStatusFormOption(user.organizationId, {
            value: body.value ?? '',
            label: body.label,
        });
    }
    updateFormOption(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.updateFormOption(user.organizationId, id, body);
    }
    async deleteFormOption(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.orders.deleteFormOption(user.organizationId, id);
    }
    customerLookup(user, phone) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.lookupCustomer(user.organizationId, phone ?? '');
    }
    checkDuplicate(user, phone, windowHoursRaw, productIdsRaw) {
        this.orders.requireOrg(user.organizationId);
        const windowHours = windowHoursRaw ? Number(windowHoursRaw) : undefined;
        const productIds = Array.isArray(productIdsRaw)
            ? productIdsRaw
            : typeof productIdsRaw === 'string' && productIdsRaw.trim()
                ? productIdsRaw
                    .split(',')
                    .map((id) => id.trim())
                    .filter(Boolean)
                : undefined;
        return this.orders.checkDuplicate(user.organizationId, phone ?? '', {
            windowHours: Number.isFinite(windowHours) ? windowHours : undefined,
            productIds,
        });
    }
    async scanLookup(user, code) {
        this.orders.requireOrg(user.organizationId);
        const result = await this.orders.lookupScanCode(user.organizationId, code ?? '');
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        if (!acl.restricted)
            return result;
        return {
            orders: result.orders.filter((order) => (0, order_access_acl_1.canAccessOrderSlug)(acl, order.status)),
        };
    }
    async listByPhone(user, phone, exclude) {
        this.orders.requireOrg(user.organizationId);
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        // Phone lookup is intentional discovery — status ACL only, not assignee.
        return this.orders.listByPhone(user.organizationId, phone ?? '', exclude, (0, order_access_acl_1.orderAccessWhere)(acl, user.userId, { enforceAssigned: false }));
    }
    async courierTracking(user, idOrNumber) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, idOrNumber);
        return this.orders.getCourierTracking(user.organizationId, idOrNumber);
    }
    async courierLiveTracking(user, idOrNumber) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, idOrNumber);
        return this.courierLive.getLiveTracking(user.organizationId, idOrNumber);
    }
    async list(user, query) {
        this.orders.requireOrg(user.organizationId);
        const filters = await this.aclScopedListFilters(user, query);
        return this.orders.list(user.organizationId, {
            ...filters,
            page: Number(query.page ?? 1) || 1,
            pageSize: Number(query.pageSize ?? 20) || 20,
            part: query.part === 'rows' || query.part === 'summary'
                ? query.part
                : undefined,
        });
    }
    async aclScopedListFilters(user, query) {
        const filters = parseOrderListFilters(query);
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        if (filters.status && !(0, order_access_acl_1.canAccessOrderSlug)(acl, filters.status)) {
            throw new common_1.ForbiddenException('You do not have access to this order status');
        }
        return {
            ...filters,
            allowedStatusSlugs: acl.restricted ? acl.allowedSlugs : undefined,
            // Queues stay "my orders"; search/lookup can find anyone's order.
            visibleToUserId: acl.assignedOnly && !(0, order_access_acl_1.isOrderLookupSearch)(filters.search)
                ? user.userId
                : undefined,
        };
    }
    /**
     * Status ACL for one order. Assigned-only is queue-scoped — agents may open
     * and work orders found by phone / order # / search within allowed statuses.
     */
    async assertOrderAccess(user, idOrNumber) {
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        if (!acl.restricted)
            return;
        const facts = await this.orders.findOrderAccessFacts(user.organizationId, idOrNumber);
        if (facts &&
            !(0, order_access_acl_1.canAccessOrder)(acl, user.userId, facts, { enforceAssigned: false })) {
            throw new common_1.ForbiddenException('You do not have access to this order');
        }
    }
    async assertOrdersAccess(user, ids) {
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        if (!acl.restricted)
            return;
        if (!ids.length)
            return;
        const rows = await this.orders.findOrdersAccessFacts(user.organizationId, ids);
        const blocked = rows.filter((row) => !(0, order_access_acl_1.canAccessOrder)(acl, user.userId, row, { enforceAssigned: false }));
        if (blocked.length) {
            throw new common_1.ForbiddenException(`You do not have access to ${blocked.length} of the selected orders`);
        }
    }
    async listPayments(user, search, status, method, dateRange, page = '1', pageSize = '20') {
        this.orders.requireOrg(user.organizationId);
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        return this.payments.list(user.organizationId, {
            search,
            status: status,
            method: method,
            dateRange: dateRange,
            page: Number(page) || 1,
            pageSize: Number(pageSize) || 20,
        }, (0, order_access_acl_1.orderAccessWhere)(acl, user.userId));
    }
    async reconcilePayment(user, paymentId) {
        this.orders.requireOrg(user.organizationId);
        const orderId = await this.payments.findOrderIdForPayment(user.organizationId, paymentId);
        if (orderId)
            await this.assertOrderAccess(user, orderId);
        return this.payments.reconcile(user.organizationId, paymentId, (0, actor_util_1.actorFromUser)(user));
    }
    async recordPayment(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.payments.recordCollection(user.organizationId, id, {
            amount: Number(body.amount),
            method: body.method,
            note: body.note,
        }, (0, actor_util_1.actorFromUser)(user));
    }
    async assertIncompleteAccess(user) {
        const acl = await this.permissions.resolveOrderAccessForUserId(user.userId);
        if (!(0, order_access_acl_1.canAccessOrderSlug)(acl, types_1.INCOMPLETE_ORDER_STATUS)) {
            throw new common_1.ForbiddenException('You do not have access to Incomplete orders');
        }
    }
    async incompleteReport(user, from, to, websiteStoreIds, timeFrom, timeTo) {
        this.orders.requireOrg(user.organizationId);
        await this.assertIncompleteAccess(user);
        return this.incomplete.report(user.organizationId, { from, to, timeFrom, timeTo }, (websiteStoreIds ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean));
    }
    async incompleteSettings(user) {
        this.orders.requireOrg(user.organizationId);
        return this.incomplete.getSettings(user.organizationId);
    }
    async updateIncompleteSettings(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.incomplete.updateSettings(user.organizationId, body);
    }
    async incompleteSyncStatus(user) {
        this.orders.requireOrg(user.organizationId);
        await this.assertIncompleteAccess(user);
        return this.incomplete.syncStatus(user.organizationId);
    }
    async incompleteSync(user) {
        this.orders.requireOrg(user.organizationId);
        await this.assertIncompleteAccess(user);
        return this.incomplete.syncFromWoo(user.organizationId);
    }
    async incompleteBulkDelete(user, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertIncompleteAccess(user);
        const parsed = types_1.bulkDeleteIncompletePayloadSchema.safeParse(body);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Select 1–200 orders');
        }
        await this.assertOrdersAccess(user, parsed.data.ids);
        return this.orders.bulkDeleteIncomplete(user.organizationId, parsed.data.ids, this.actor(user));
    }
    async get(user, idOrNumber) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, idOrNumber);
        return this.orders.getByIdOrNumber(user.organizationId, idOrNumber);
    }
    create(user, body) {
        this.orders.requireOrg(user.organizationId);
        return this.orders.create(user.organizationId, this.toCreateInput(body), this.actor(user));
    }
    async uploadAttachment(user, file) {
        this.orders.requireOrg(user.organizationId);
        return this.storage.uploadOrderAttachment(user.organizationId, {
            buffer: file.buffer,
            mimetype: file.mimetype,
            size: file.size,
            originalname: file.originalname,
        });
    }
    async bookPathao(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.bookWithPathao(user.organizationId, id, this.actor(user));
    }
    async syncPathao(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.syncPathaoStatus(user.organizationId, id);
    }
    async bookCarrybee(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.bookWithCarrybee(user.organizationId, id, this.actor(user));
    }
    async syncCarrybee(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.syncCarrybeeStatus(user.organizationId, id);
    }
    async cancelCourier(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.cancelCourierShipment(user.organizationId, id, this.actor(user), body?.reason?.trim() || 'Cancelled from CRM');
    }
    async unlinkCourier(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.unlinkCourierShipment(user.organizationId, id, this.actor(user), { confirmRemoteCancelled: Boolean(body?.confirmRemoteCancelled) });
    }
    async returnLines(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.returnLines(user.organizationId, id, {
            lines: (body.lines ?? [])
                .filter((l) => l.lineItemId && l.quantity)
                .map((l) => ({
                lineItemId: String(l.lineItemId),
                quantity: Number(l.quantity),
            })),
        }, this.actor(user));
    }
    async listActivities(user, id, before, limit) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        const parsedLimit = limit ? Number.parseInt(limit, 10) : 5;
        return this.orders.listTimeline(user.organizationId, id, {
            before: before?.trim() || undefined,
            limit: Number.isFinite(parsedLimit) ? parsedLimit : 5,
        });
    }
    async recordActivity(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        const parsed = types_1.recordOrderActivityPayloadSchema.safeParse(body);
        if (!parsed.success) {
            throw new common_1.BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid activity payload');
        }
        return this.orders.recordClientActivity(user.organizationId, id, parsed.data.action, this.actor(user), parsed.data.description);
    }
    async update(user, id, body) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.update(user.organizationId, id, body, this.actor(user));
    }
    async remove(user, id) {
        this.orders.requireOrg(user.organizationId);
        await this.assertOrderAccess(user, id);
        return this.orders.softDelete(user.organizationId, id, this.actor(user));
    }
};
exports.OrdersController = OrdersController;
tslib_1.__decorate([
    (0, common_1.Get)('meta/form-options'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create'),
    (0, swagger_1.ApiOperation)({
        summary: 'Create-order dropdowns and defaults (org-configurable)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "formOptions", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/status-transition-shortcuts'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Statuses this user most often moves to from a given status (personal shortcuts)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('fromStatus')),
    tslib_1.__param(2, (0, common_1.Query)('limit')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "statusTransitionShortcuts", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/status-counts'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Order counts by status for sidebar nav badges' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "statusCounts", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/agent-summary'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Per-agent breakdown (status, value, upsell) of the orders the list filters select',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "agentSummary", null);
tslib_1.__decorate([
    (0, common_1.Sse)('meta/realtime'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'SSE stream for org order list / nav count updates',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Function)
], OrdersController.prototype, "realtime", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/presence'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Orders currently open by someone (soft lock snapshot)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "listPresence", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/presence'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiOperation)({
        summary: 'Heartbeat — mark this user as viewing the order (soft lock)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "heartbeatPresence", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id/presence'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiOperation)({ summary: 'Leave order viewing presence (clear soft lock)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "leavePresence", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk/follow-up'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign'),
    (0, swagger_1.ApiOperation)({
        summary: 'Bulk set follow-up date: move orders to On Hold (promotes to Hold Followup on due date)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "bulkFollowUp", null);
tslib_1.__decorate([
    (0, common_1.Post)('bulk'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign', 'orders.cancel'),
    (0, swagger_1.ApiOperation)({ summary: 'Bulk order actions (status change, assign, …)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "bulkAction", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/routing-config'),
    (0, decorators_1.RequirePermissions)('orders.assign', 'settings.manage', 'orders.confirm', 'courier.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Get org default routing config for order/courier assignment',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "getRoutingConfig", null);
tslib_1.__decorate([
    (0, common_1.Patch)('meta/routing-config'),
    (0, decorators_1.RequirePermissions)('orders.assign', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Update org default routing config for order/courier assignment',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, RoutingConfigDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "updateRoutingConfig", null);
tslib_1.__decorate([
    (0, common_1.Patch)('meta/customer-create-source'),
    (0, decorators_1.RequirePermissions)('orders.create', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Default order source when creating an order from a customer record',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CustomerCreateSourceDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "setCustomerCreateSource", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/form-options/manage'),
    (0, decorators_1.RequirePermissions)('orders.create', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'List form options for settings CRUD' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('kind')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "listFormOptions", null);
tslib_1.__decorate([
    (0, common_1.Post)('meta/form-options'),
    (0, decorators_1.RequirePermissions)('orders.create', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create form option' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "createFormOption", null);
tslib_1.__decorate([
    (0, common_1.Post)('meta/statuses/ensure'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.confirm', 'settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Ensure a status exists in org form options (ops + settings can call)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "ensureStatus", null);
tslib_1.__decorate([
    (0, common_1.Patch)('meta/form-options/:id'),
    (0, decorators_1.RequirePermissions)('orders.create', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update form option' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "updateFormOption", null);
tslib_1.__decorate([
    (0, common_1.Delete)('meta/form-options/:id'),
    (0, decorators_1.RequirePermissions)('orders.create', 'settings.manage'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete form option' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "deleteFormOption", null);
tslib_1.__decorate([
    (0, common_1.Get)('meta/customer-lookup'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create'),
    (0, swagger_1.ApiOperation)({
        summary: 'Lookup customer profile by phone from past orders',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('phone')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "customerLookup", null);
tslib_1.__decorate([
    (0, common_1.Get)('check-duplicate'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create'),
    (0, swagger_1.ApiOperation)({
        summary: 'Check duplicate order by phone (optional 72h window + products)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('phone')),
    tslib_1.__param(2, (0, common_1.Query)('windowHours')),
    tslib_1.__param(3, (0, common_1.Query)('productIds')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, Object]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "checkDuplicate", null);
tslib_1.__decorate([
    (0, common_1.Get)('scan-lookup'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Find an order from a scanned barcode (order number, or legacy mobile)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('code')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "scanLookup", null);
tslib_1.__decorate([
    (0, common_1.Get)('by-phone'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List orders for a customer phone (history)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('phone')),
    tslib_1.__param(2, (0, common_1.Query)('exclude')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "listByPhone", null);
tslib_1.__decorate([
    (0, common_1.Get)(':idOrNumber/courier'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Courier progress for an order (status-derived until booking live)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('idOrNumber')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "courierTracking", null);
tslib_1.__decorate([
    (0, common_1.Get)(':idOrNumber/courier/live'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Live parcel tracking from Pathao / Carrybee (read-only)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('idOrNumber')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "courierLiveTracking", null);
tslib_1.__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List orders' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "list", null);
tslib_1.__decorate([
    (0, common_1.Get)('payments'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'List order payment ledger rows' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('search')),
    tslib_1.__param(2, (0, common_1.Query)('status')),
    tslib_1.__param(3, (0, common_1.Query)('method')),
    tslib_1.__param(4, (0, common_1.Query)('dateRange')),
    tslib_1.__param(5, (0, common_1.Query)('page')),
    tslib_1.__param(6, (0, common_1.Query)('pageSize')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "listPayments", null);
tslib_1.__decorate([
    (0, common_1.Post)('payments/:paymentId/reconcile'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Reconcile payment — mark order fully paid' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('paymentId')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "reconcilePayment", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/payments'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.create', 'orders.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Record a collection against an order' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "recordPayment", null);
tslib_1.__decorate([
    (0, common_1.Get)('incomplete/report'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Incomplete funnel for a Dhaka date range (from/to YYYY-MM-DD)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Query)('from')),
    tslib_1.__param(2, (0, common_1.Query)('to')),
    tslib_1.__param(3, (0, common_1.Query)('websiteStoreIds')),
    tslib_1.__param(4, (0, common_1.Query)('timeFrom')),
    tslib_1.__param(5, (0, common_1.Query)('timeTo')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "incompleteReport", null);
tslib_1.__decorate([
    (0, common_1.Get)('incomplete/settings'),
    (0, decorators_1.RequirePermissions)('orders.view', 'settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Incomplete conversion rules and website status names' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "incompleteSettings", null);
tslib_1.__decorate([
    (0, common_1.Put)('incomplete/settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({
        summary: 'Choose which statuses are not a conversion, and name website statuses',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "updateIncompleteSettings", null);
tslib_1.__decorate([
    (0, common_1.Get)('incomplete/sync'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Whether "Sync from Woo" is possible (REST keys present)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "incompleteSyncStatus", null);
tslib_1.__decorate([
    (0, common_1.Post)('incomplete/sync'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({
        summary: 'Pull recently modified WooCommerce orders (missed webhooks, live CIP edits)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "incompleteSync", null);
tslib_1.__decorate([
    (0, common_1.Post)('incomplete/bulk-delete'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.cancel'),
    (0, swagger_1.ApiOperation)({
        summary: 'Move selected Incomplete orders to the recycle bin',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, BulkDeleteIncompleteDto]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "incompleteBulkDelete", null);
tslib_1.__decorate([
    (0, common_1.Get)(':idOrNumber'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({ summary: 'Get order by ID or order number' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('idOrNumber')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "get", null);
tslib_1.__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Create order' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, CreateOrderDto]),
    tslib_1.__metadata("design:returntype", void 0)
], OrdersController.prototype, "create", null);
tslib_1.__decorate([
    (0, common_1.Post)('attachments'),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        limits: { fileSize: 10 * 1024 * 1024 },
    })),
    (0, swagger_1.ApiOperation)({ summary: 'Upload order attachment (before create)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipe({
        validators: [new common_1.MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 })],
        fileIsRequired: true,
    }))),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "uploadAttachment", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/pathao/book'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({
        summary: 'Book order with Pathao (org Settings credentials)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "bookPathao", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/pathao/sync'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.view', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({ summary: 'Refresh Pathao courier status (Short Info)' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "syncPathao", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/carrybee/book'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({
        summary: 'Book order with Carrybee (org Settings credentials)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "bookCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/carrybee/sync'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.view', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({ summary: 'Refresh Carrybee courier status' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "syncCarrybee", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/cancel'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.cancel', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({
        summary: 'Cancel Pathao/Carrybee consignment for this order and clear local courier link',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "cancelCourier", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/courier/unlink'),
    (0, decorators_1.RequirePermissions)('courier.manage', 'orders.cancel', 'orders.confirm'),
    (0, swagger_1.ApiOperation)({
        summary: 'Unlink courier: tries remote cancel first; force-clear with confirmRemoteCancelled when already cancelled in panel',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "unlinkCourier", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/return-lines'),
    (0, decorators_1.RequirePermissions)('orders.confirm', 'orders.cancel', 'orders.create'),
    (0, swagger_1.ApiOperation)({
        summary: 'Record partial/full line returns and restock returned qty',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "returnLines", null);
tslib_1.__decorate([
    (0, common_1.Get)(':id/activities'),
    (0, decorators_1.RequirePermissions)('orders.view'),
    (0, swagger_1.ApiOperation)({
        summary: 'Paginated Activity (newest first). Use before= for next page.',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Query)('before')),
    tslib_1.__param(3, (0, common_1.Query)('limit')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, String, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "listActivities", null);
tslib_1.__decorate([
    (0, common_1.Post)(':id/activities'),
    (0, decorators_1.RequirePermissions)('orders.view', 'orders.create', 'orders.confirm', 'orders.cancel', 'orders.assign'),
    (0, swagger_1.ApiOperation)({
        summary: 'Record a detail-page client action in Activity (WhatsApp, print, phone copy)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, Object]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "recordActivity", null);
tslib_1.__decorate([
    (0, common_1.Patch)(':id'),
    (0, decorators_1.RequirePermissions)('orders.create', 'orders.confirm', 'orders.cancel', 'orders.assign'),
    (0, swagger_1.ApiOperation)({ summary: 'Update order fields and/or status' }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__param(2, (0, common_1.Body)()),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String, UpdateOrderDto]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "update", null);
tslib_1.__decorate([
    (0, common_1.Delete)(':id'),
    (0, decorators_1.RequirePermissions)('orders.cancel'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiOperation)({
        summary: 'Soft-delete order (recycle bin + restock if needed)',
    }),
    tslib_1.__param(0, (0, decorators_1.CurrentUser)()),
    tslib_1.__param(1, (0, common_1.Param)('id')),
    tslib_1.__metadata("design:type", Function),
    tslib_1.__metadata("design:paramtypes", [Object, String]),
    tslib_1.__metadata("design:returntype", Promise)
], OrdersController.prototype, "remove", null);
exports.OrdersController = OrdersController = tslib_1.__decorate([
    (0, swagger_1.ApiTags)('CRM — Orders'),
    (0, common_1.Controller)('crm/orders'),
    tslib_1.__metadata("design:paramtypes", [orders_service_1.OrdersService,
        order_payments_service_1.OrderPaymentsService,
        incomplete_orders_service_1.IncompleteOrdersService,
        object_storage_service_1.ObjectStorageService,
        order_realtime_service_1.OrderRealtimeService,
        order_presence_service_1.OrderPresenceService,
        permission_resolver_service_1.PermissionResolverService,
        courier_live_tracking_service_1.CourierLiveTrackingService])
], OrdersController);
