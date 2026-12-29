/**
 * Shared list pagination clamp for CRM APIs.
 * Matches web `CRM_MAX_PAGE_SIZE` (apps/web/.../page-size-options.ts).
 */
export declare const CRM_MAX_PAGE_SIZE = 2000;
export declare function clampPageSize(raw: number | undefined | null, fallback?: number): number;
//# sourceMappingURL=pagination.d.ts.map