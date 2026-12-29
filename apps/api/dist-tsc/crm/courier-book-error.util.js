"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatCourierBookError = formatCourierBookError;
exports.isAlreadyBookedCourierError = isAlreadyBookedCourierError;
const common_1 = require("@nestjs/common");
/**
 * Human-readable courier book/submit errors for toasts + DB notes.
 * Never leak raw Prisma dumps to end users.
 */
function formatCourierBookError(error, opts) {
    const max = opts?.maxLength ?? 500;
    if (error instanceof common_1.HttpException) {
        const body = error.getResponse();
        if (typeof body === 'string' && body.trim()) {
            return body.trim().slice(0, max);
        }
        if (body && typeof body === 'object') {
            const msg = body.message;
            if (Array.isArray(msg) && msg.length) {
                return msg.map(String).join(', ').slice(0, max);
            }
            if (typeof msg === 'string' && msg.trim()) {
                return msg.trim().slice(0, max);
            }
        }
    }
    if (error instanceof Error && error.message.trim()) {
        const m = error.message.trim();
        if (m.includes('prisma.') || m.includes('Invalid `')) {
            return 'Could not save courier submit status. Run prisma generate and restart the API.';
        }
        return m.slice(0, max);
    }
    if (typeof error === 'string' && error.trim()) {
        return error.trim().slice(0, max);
    }
    return 'Courier submit failed';
}
/** True when the failure is “already has a consignment” (not a submit miss). */
function isAlreadyBookedCourierError(error) {
    return formatCourierBookError(error).startsWith('Already booked');
}
