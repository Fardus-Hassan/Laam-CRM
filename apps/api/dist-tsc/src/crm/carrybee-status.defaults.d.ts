/** Carrybee webhook / transfer status catalog → CRM map. */
export type CarrybeeStatusSeed = {
    slug: string;
    label: string;
    crmStatus: string | null;
    isTerminal: boolean;
    sortOrder: number;
};
export declare const CARRYBEE_STATUS_SEEDS: CarrybeeStatusSeed[];
export declare function normalizeCarrybeeStatusSlug(raw: string | null | undefined): string;
//# sourceMappingURL=carrybee-status.defaults.d.ts.map