import { Prisma } from '@prisma/client';
import type { CreateUnitOfMeasurePayload, UnitOfMeasure, UnitOfMeasureListResponse, UpdateUnitOfMeasurePayload } from '@laam/types';
import { PrismaService } from '../prisma/prisma.service';
type UomRow = {
    id: string;
    code: string;
    name: string;
    dimension: string;
    factorToDimensionBase: unknown;
    isSystem: boolean;
};
export declare class InventoryUomService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    toDto(row: UomRow): UnitOfMeasure;
    ensureDefaultUnits(organizationId: string, tx?: Prisma.TransactionClient): Promise<void>;
    listUnits(organizationId: string): Promise<UnitOfMeasureListResponse>;
    createUnit(organizationId: string, input: CreateUnitOfMeasurePayload): Promise<UnitOfMeasure>;
    updateUnit(organizationId: string, unitId: string, input: UpdateUnitOfMeasurePayload): Promise<UnitOfMeasure>;
    deleteUnit(organizationId: string, unitId: string): Promise<void>;
    resolveUnit(organizationId: string, opts: {
        uomId?: string | null;
        uomCode?: string | null;
    }, tx?: Prisma.TransactionClient): Promise<UomRow>;
    resolveVariantBaseUomId(organizationId: string, opts: {
        baseUomId?: string | null;
        baseUomCode?: string | null;
    }, tx?: Prisma.TransactionClient): Promise<string>;
    private loadVariantContext;
    /**
     * Converts a quantity in the given UoM (or variant base when omitted) to variant base units (integer).
     */
    convertToVariantBase(organizationId: string, variantId: string, quantity: number, opts?: {
        uomId?: string | null;
        uomCode?: string | null;
        allowZero?: boolean;
    }, tx?: Prisma.TransactionClient): Promise<{
        baseQuantity: number;
        uomCode: string;
        baseUomCode: string;
    }>;
    /** Converts quantity between two units in the same dimension (for cost/rate math). */
    convertInDimension(quantity: number, from: UomRow, to: UomRow): number;
}
export {};
//# sourceMappingURL=inventory-uom.service.d.ts.map