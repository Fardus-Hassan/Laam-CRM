"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthResponseDto = void 0;
const tslib_1 = require("tslib");
const swagger_1 = require("@nestjs/swagger");
class HealthResponseDto {
}
exports.HealthResponseDto = HealthResponseDto;
tslib_1.__decorate([
    (0, swagger_1.ApiProperty)({ example: 'ok' }),
    tslib_1.__metadata("design:type", String)
], HealthResponseDto.prototype, "status", void 0);
tslib_1.__decorate([
    (0, swagger_1.ApiProperty)({ example: 'laam-api' }),
    tslib_1.__metadata("design:type", String)
], HealthResponseDto.prototype, "service", void 0);
tslib_1.__decorate([
    (0, swagger_1.ApiProperty)({ example: '0.0.1' }),
    tslib_1.__metadata("design:type", String)
], HealthResponseDto.prototype, "version", void 0);
tslib_1.__decorate([
    (0, swagger_1.ApiProperty)({ example: '2026-06-25T00:00:00.000Z' }),
    tslib_1.__metadata("design:type", String)
], HealthResponseDto.prototype, "timestamp", void 0);
