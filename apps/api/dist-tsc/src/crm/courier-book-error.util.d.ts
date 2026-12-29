/**
 * Human-readable courier book/submit errors for toasts + DB notes.
 * Never leak raw Prisma dumps to end users.
 */
export declare function formatCourierBookError(error: unknown, opts?: {
    maxLength?: number;
}): string;
/** True when the failure is “already has a consignment” (not a submit miss). */
export declare function isAlreadyBookedCourierError(error: unknown): boolean;
//# sourceMappingURL=courier-book-error.util.d.ts.map