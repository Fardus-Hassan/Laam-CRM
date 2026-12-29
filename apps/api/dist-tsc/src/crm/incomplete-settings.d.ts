import type { IncompleteSettings } from '@laam/types';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
export declare const DEFAULT_INCOMPLETE_EXCLUDE_STATUSES: string[];
export declare function isPluginIncompleteReason(value: string | null | undefined): boolean;
/** Stable Incomplete reason for a configured website status. */
export declare function pluginReasonSlug(wooSlug: string): string;
export declare function normalizeWooSlug(value: string | null | undefined): string;
export declare function emptyIncompleteSettings(): IncompleteSettings;
export declare function parseIncompleteSettings(raw: unknown): IncompleteSettings;
export declare function readIncompleteSettings(prisma: PrismaService, organizationId: string): Promise<IncompleteSettings>;
export declare function writeIncompleteSettings(prisma: PrismaService, organizationId: string, next: IncompleteSettings): Promise<IncompleteSettings>;
/** Prisma fragment: `"status" IN (...)` or FALSE when the list is empty. */
export declare function statusInList(slugs: string[]): Prisma.Sql;
//# sourceMappingURL=incomplete-settings.d.ts.map