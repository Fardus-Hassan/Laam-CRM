/** Pathao official courier status catalog (docs / webhook events). */
export type PathaoStatusSeed = {
    slug: string;
    label: string;
    crmStatus: string | null;
    isTerminal: boolean;
    sortOrder: number;
};
export declare const PATHAO_STATUS_SEEDS: PathaoStatusSeed[];
/** Normalize Pathao slug / event / display status to catalog slug. */
export declare function normalizePathaoStatusSlug(raw: string | null | undefined): string;
/** Turns a raw courier status into a readable label when it is not in the catalog. */
export declare function humanizeCourierStatus(raw: string): string;
/** True when Pathao status means the consignment is cancelled / gone. */
export declare function isPathaoCancelledStatus(status?: string | null, slug?: string | null): boolean;
//# sourceMappingURL=pathao-status.defaults.d.ts.map