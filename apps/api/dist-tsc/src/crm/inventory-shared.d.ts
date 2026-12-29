/** Shared inventory helpers (kept out of service files to avoid circular imports). */
export declare function isUniqueConstraintError(error: unknown): boolean;
/** Converts a Prisma Decimal (or number/string) to a plain number. */
export declare function toNumber(value: unknown): number;
export type Actor = {
    userId?: string;
    name?: string;
};
//# sourceMappingURL=inventory-shared.d.ts.map