"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZodExceptionFilter = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const zod_1 = require("zod");
/** Invalid request payloads parsed with Zod → 400 with a readable message (not 500). */
let ZodExceptionFilter = class ZodExceptionFilter {
    catch(exception, host) {
        const res = host.switchToHttp().getResponse();
        const issues = exception.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
        }));
        const first = exception.issues[0];
        // Custom refinements already read as sentences; built-in ones ("Required") need the field name.
        const message = !first
            ? 'Invalid request'
            : first.code === 'custom' || first.path.length === 0
                ? first.message
                : `${first.path.join('.')}: ${first.message}`;
        res.status(common_1.HttpStatus.BAD_REQUEST).json({
            statusCode: common_1.HttpStatus.BAD_REQUEST,
            error: 'Bad Request',
            message,
            issues,
        });
    }
};
exports.ZodExceptionFilter = ZodExceptionFilter;
exports.ZodExceptionFilter = ZodExceptionFilter = tslib_1.__decorate([
    (0, common_1.Catch)(zod_1.ZodError)
], ZodExceptionFilter);
