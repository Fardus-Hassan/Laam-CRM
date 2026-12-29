"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CRM_MAX_PAGE_SIZE = void 0;
exports.clampPageSize = clampPageSize;
/**
 * Shared list pagination clamp for CRM APIs.
 * Matches web `CRM_MAX_PAGE_SIZE` (apps/web/.../page-size-options.ts).
 */
exports.CRM_MAX_PAGE_SIZE = 2_000;
function clampPageSize(raw, fallback = 20) {
    const n = Number(raw);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(exports.CRM_MAX_PAGE_SIZE, Math.max(1, Math.floor(n)));
}
