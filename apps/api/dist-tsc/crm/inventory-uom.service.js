"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryUomService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const inventory_shared_1 = require("./inventory-shared");
const DEFAULT_UNITS = [
    { code: 'pcs', name: 'Pieces', dimension: 'count', factor: 1 },
    { code: 'box', name: 'Box', dimension: 'count', factor: 1 },
    { code: 'dozen', name: 'Dozen', dimension: 'count', factor: 12 },
    { code: 'g', name: 'Gram', dimension: 'mass', factor: 1 },
    { code: 'kg', name: 'Kilogram', dimension: 'mass', factor: 1000 },
    { code: 'mg', name: 'Milligram', dimension: 'mass', factor: 0.001 },
    { code: 'ml', name: 'Millilitre', dimension: 'volume', factor: 1 },
    { code: 'L', name: 'Litre', dimension: 'volume', factor: 1000 },
    { code: 'm', name: 'Metre', dimension: 'length', factor: 1 },
    { code: 'cm', name: 'Centimetre', dimension: 'length', factor: 0.01 },
];
let InventoryUomService = class InventoryUomService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    toDto(row) {
        return {
            id: row.id,
            code: row.code,
            name: row.name,
            dimension: row.dimension,
            factorToDimensionBase: (0, inventory_shared_1.toNumber)(row.factorToDimensionBase),
            isSystem: row.isSystem,
        };
    }
    async ensureDefaultUnits(organizationId, tx) {
        const db = tx ?? this.prisma;
        for (const unit of DEFAULT_UNITS) {
            const existing = await db.unitOfMeasure.findFirst({
                where: { organizationId, code: unit.code },
                select: { id: true },
            });
            if (existing)
                continue;
            await db.unitOfMeasure.create({
                data: {
                    organizationId,
                    code: unit.code,
                    name: unit.name,
                    dimension: unit.dimension,
                    factorToDimensionBase: new client_1.Prisma.Decimal(unit.factor),
                    isSystem: true,
                },
            });
        }
    }
    async listUnits(organizationId) {
        await this.ensureDefaultUnits(organizationId);
        const rows = await this.prisma.unitOfMeasure.findMany({
            where: { organizationId },
            orderBy: [{ dimension: 'asc' }, { code: 'asc' }],
        });
        return {
            items: rows.map((row) => this.toDto(row)),
            total: rows.length,
        };
    }
    async createUnit(organizationId, input) {
        await this.ensureDefaultUnits(organizationId);
        const code = input.code.trim();
        const name = input.name.trim();
        if (!code || !name)
            throw new common_1.BadRequestException('Code and name are required');
        try {
            const created = await this.prisma.unitOfMeasure.create({
                data: {
                    organizationId,
                    code,
                    name,
                    dimension: input.dimension ?? 'count',
                    factorToDimensionBase: new client_1.Prisma.Decimal(input.factorToDimensionBase ?? 1),
                    isSystem: false,
                },
            });
            return this.toDto(created);
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException(`Unit code "${code}" already exists`);
            }
            throw error;
        }
    }
    async updateUnit(organizationId, unitId, input) {
        const existing = await this.prisma.unitOfMeasure.findFirst({
            where: { id: unitId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Unit of measure not found');
        if (existing.isSystem && (input.code !== undefined || input.dimension !== undefined)) {
            throw new common_1.BadRequestException('System units cannot change code or dimension');
        }
        try {
            const updated = await this.prisma.unitOfMeasure.update({
                where: { id: unitId },
                data: {
                    ...(input.code !== undefined ? { code: input.code.trim() } : {}),
                    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
                    ...(input.dimension !== undefined ? { dimension: input.dimension } : {}),
                    ...(input.factorToDimensionBase !== undefined
                        ? { factorToDimensionBase: new client_1.Prisma.Decimal(input.factorToDimensionBase) }
                        : {}),
                },
            });
            return this.toDto(updated);
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('Unit code already exists');
            }
            throw error;
        }
    }
    async deleteUnit(organizationId, unitId) {
        const existing = await this.prisma.unitOfMeasure.findFirst({
            where: { id: unitId, organizationId },
            select: { id: true, isSystem: true, code: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Unit of measure not found');
        if (existing.isSystem) {
            throw new common_1.BadRequestException(`System unit "${existing.code}" cannot be deleted`);
        }
        const inUse = await this.prisma.productVariant.count({
            where: { organizationId, baseUomId: unitId },
        });
        if (inUse > 0) {
            throw new common_1.ConflictException('Unit is used as a product base unit and cannot be deleted');
        }
        const conversions = await this.prisma.variantUomConversion.count({
            where: { uomId: unitId },
        });
        if (conversions > 0) {
            throw new common_1.ConflictException('Unit is used in product conversions and cannot be deleted');
        }
        await this.prisma.unitOfMeasure.delete({ where: { id: unitId } });
    }
    async resolveUnit(organizationId, opts, tx) {
        await this.ensureDefaultUnits(organizationId, tx);
        const db = tx ?? this.prisma;
        const code = opts.uomCode?.trim();
        const row = opts.uomId
            ? await db.unitOfMeasure.findFirst({
                where: { id: opts.uomId, organizationId },
            })
            : code
                ? await db.unitOfMeasure.findFirst({
                    where: { organizationId, code: { equals: code, mode: 'insensitive' } },
                })
                : null;
        if (!row) {
            throw new common_1.BadRequestException(code ? `Unknown unit of measure: ${code}` : 'Unit of measure is required');
        }
        return row;
    }
    async resolveVariantBaseUomId(organizationId, opts, tx) {
        await this.ensureDefaultUnits(organizationId, tx);
        // Prefer code when both are sent — product edit UI keeps the old baseUomId
        // while the dropdown updates baseUomCode; code reflects current user intent.
        if (opts.baseUomCode?.trim()) {
            const byCode = await this.resolveUnit(organizationId, { uomCode: opts.baseUomCode }, tx);
            return byCode.id;
        }
        if (opts.baseUomId) {
            const byId = await this.resolveUnit(organizationId, { uomId: opts.baseUomId }, tx);
            return byId.id;
        }
        const pcs = await this.resolveUnit(organizationId, { uomCode: 'pcs' }, tx);
        return pcs.id;
    }
    async loadVariantContext(organizationId, variantId, tx) {
        await this.ensureDefaultUnits(organizationId, tx);
        const db = tx ?? this.prisma;
        const variant = await db.productVariant.findFirst({
            where: { id: variantId, organizationId },
            include: {
                baseUom: true,
                uomConversions: { select: { uomId: true, factorToVariantBase: true } },
            },
        });
        if (!variant)
            throw new common_1.NotFoundException('Variant not found');
        let baseUom = variant.baseUom;
        if (!baseUom) {
            const pcsId = await this.resolveVariantBaseUomId(organizationId, { baseUomCode: 'pcs' }, tx);
            baseUom = await db.unitOfMeasure.findFirstOrThrow({ where: { id: pcsId } });
            await db.productVariant.update({
                where: { id: variantId },
                data: { baseUomId: pcsId },
            });
        }
        return {
            variantId,
            baseUom,
            conversions: variant.uomConversions,
        };
    }
    /**
     * Converts a quantity in the given UoM (or variant base when omitted) to variant base units (integer).
     */
    async convertToVariantBase(organizationId, variantId, quantity, opts, tx) {
        if (!Number.isFinite(quantity) || quantity <= 0) {
            throw new common_1.BadRequestException('Quantity must be a positive number');
        }
        const ctx = await this.loadVariantContext(organizationId, variantId, tx);
        const baseUom = ctx.baseUom;
        const minBase = opts?.allowZero ? 0 : 1;
        const toBaseInt = (n) => Math.max(minBase, Math.round(n));
        if (!opts?.uomId && !opts?.uomCode?.trim()) {
            return {
                baseQuantity: toBaseInt(quantity),
                uomCode: baseUom.code,
                baseUomCode: baseUom.code,
            };
        }
        const inputUom = await this.resolveUnit(organizationId, opts ?? {}, tx);
        if (inputUom.id === baseUom.id) {
            return {
                baseQuantity: toBaseInt(quantity),
                uomCode: inputUom.code,
                baseUomCode: baseUom.code,
            };
        }
        const variantConversion = ctx.conversions.find((c) => c.uomId === inputUom.id);
        if (variantConversion) {
            const factor = (0, inventory_shared_1.toNumber)(variantConversion.factorToVariantBase);
            return {
                baseQuantity: toBaseInt(quantity * factor),
                uomCode: inputUom.code,
                baseUomCode: baseUom.code,
            };
        }
        if (inputUom.dimension !== baseUom.dimension) {
            throw new common_1.BadRequestException(`Cannot convert ${inputUom.code} (${inputUom.dimension}) to variant base ${baseUom.code} (${baseUom.dimension})`);
        }
        const inputFactor = (0, inventory_shared_1.toNumber)(inputUom.factorToDimensionBase);
        const baseFactor = (0, inventory_shared_1.toNumber)(baseUom.factorToDimensionBase);
        if (baseFactor <= 0) {
            throw new common_1.BadRequestException('Invalid variant base unit configuration');
        }
        const dimensionBaseQty = quantity * inputFactor;
        const baseQty = dimensionBaseQty / baseFactor;
        return {
            baseQuantity: toBaseInt(baseQty),
            uomCode: inputUom.code,
            baseUomCode: baseUom.code,
        };
    }
    /** Converts quantity between two units in the same dimension (for cost/rate math). */
    convertInDimension(quantity, from, to) {
        if (from.dimension !== to.dimension) {
            throw new common_1.BadRequestException(`Cannot convert ${from.code} to ${to.code}: different dimensions`);
        }
        const fromFactor = (0, inventory_shared_1.toNumber)(from.factorToDimensionBase);
        const toFactor = (0, inventory_shared_1.toNumber)(to.factorToDimensionBase);
        if (toFactor <= 0)
            return quantity;
        return (quantity * fromFactor) / toFactor;
    }
};
exports.InventoryUomService = InventoryUomService;
exports.InventoryUomService = InventoryUomService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService])
], InventoryUomService);
