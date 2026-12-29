"use strict";
/** Shared inventory helpers (kept out of service files to avoid circular imports). */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isUniqueConstraintError = isUniqueConstraintError;
exports.toNumber = toNumber;
function isUniqueConstraintError(error) {
    return (typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002');
}
/** Converts a Prisma Decimal (or number/string) to a plain number. */
function toNumber(value) {
    if (value == null)
        return 0;
    if (typeof value === 'number')
        return value;
    const maybe = value;
    if (typeof maybe.toNumber === 'function')
        return maybe.toNumber();
    return Number(value);
}
