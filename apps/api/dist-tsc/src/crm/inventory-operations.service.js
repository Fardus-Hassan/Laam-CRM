"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryOperationsService = void 0;
const tslib_1 = require("tslib");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const types_1 = require("@laam/types");
const prisma_service_1 = require("../prisma/prisma.service");
const accounting_coa_1 = require("./accounting-coa");
const accounting_service_1 = require("./accounting.service");
const inventory_advanced_service_1 = require("./inventory-advanced.service");
const inventory_shared_1 = require("./inventory-shared");
const inventory_uom_service_1 = require("./inventory-uom.service");
const notifications_service_1 = require("./notifications.service");
const ADJUSTMENT_REASONS = [
    'damage',
    'expiry',
    'count_correction',
    'gift_sample',
    'theft_loss',
    'return_in',
    'other',
];
function parsePurchaseAttachments(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object')
            continue;
        const row = item;
        const id = typeof row.id === 'string' ? row.id : '';
        const name = typeof row.name === 'string' ? row.name : '';
        const url = typeof row.url === 'string' ? row.url : '';
        if (!id || !name || !url)
            continue;
        out.push({
            id,
            name,
            url,
            key: typeof row.key === 'string' ? row.key : undefined,
            uploadedAt: typeof row.uploadedAt === 'string' ? row.uploadedAt : undefined,
        });
    }
    return out;
}
function roundMoney(value) {
    return Math.round(value * 100) / 100;
}
let InventoryOperationsService = class InventoryOperationsService {
    constructor(prisma, advanced, uom, accounting, notifications) {
        this.prisma = prisma;
        this.advanced = advanced;
        this.uom = uom;
        this.accounting = accounting;
        this.notifications = notifications;
    }
    async pendingPurchaseApprovalsCount(organizationId) {
        const [purchases, adjustments, returns] = await Promise.all([
            this.prisma.inventoryPurchase.count({
                where: { organizationId, stockStatus: { in: ['pending', 'partial'] } },
            }),
            this.prisma.stockAdjustmentRequest.count({
                where: { organizationId, status: 'pending' },
            }),
            this.prisma.inventoryPurchaseReturn.count({
                // Legacy `approved` still needs refund + stock complete.
                where: { organizationId, status: { in: ['pending', 'approved'] } },
            }),
        ]);
        return purchases + adjustments + returns;
    }
    async listSuppliers(organizationId, opts) {
        const query = opts?.search?.trim();
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 50));
        const where = {
            organizationId,
            ...(query
                ? {
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { phone: { contains: query } },
                        { contactPerson: { contains: query, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.inventorySupplier.count({ where }),
            this.prisma.inventorySupplier.findMany({
                where,
                include: {
                    purchases: {
                        select: {
                            paymentStatus: true,
                            stockStatus: true,
                            purchaseDate: true,
                            lines: { select: { quantity: true, unitCost: true, productId: true } },
                        },
                        orderBy: { purchaseDate: 'desc' },
                    },
                },
                orderBy: { name: 'asc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((supplier) => this.toSupplierListItem(supplier)),
            total,
            page,
            pageSize,
        };
    }
    async createSupplier(organizationId, input) {
        const name = input.name.trim();
        if (!name)
            throw new common_1.BadRequestException('Supplier name is required');
        const phone = input.phone.trim();
        if (!phone)
            throw new common_1.BadRequestException('Supplier phone is required');
        try {
            const created = await this.prisma.inventorySupplier.create({
                data: {
                    organizationId,
                    name,
                    contactPerson: input.contactPerson?.trim() || null,
                    phone,
                    email: input.email?.trim() || null,
                    address: input.address?.trim() || null,
                    status: input.status ?? 'active',
                    tags: input.tags?.map((tag) => tag.trim()).filter(Boolean) ?? [],
                    suppliedProductIds: input.suppliedProductIds?.filter(Boolean) ?? [],
                },
                include: {
                    purchases: {
                        select: {
                            paymentStatus: true,
                            stockStatus: true,
                            purchaseDate: true,
                            lines: { select: { quantity: true, unitCost: true, productId: true } },
                        },
                        orderBy: { purchaseDate: 'desc' },
                    },
                },
            });
            return this.toSupplierListItem(created);
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A supplier with this name already exists');
            }
            throw error;
        }
    }
    async updateSupplier(organizationId, supplierId, input) {
        const existing = await this.prisma.inventorySupplier.findFirst({
            where: { id: supplierId, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Supplier not found');
        try {
            const updated = await this.prisma.inventorySupplier.update({
                where: { id: supplierId },
                data: {
                    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
                    ...(input.contactPerson !== undefined
                        ? { contactPerson: input.contactPerson.trim() || null }
                        : {}),
                    ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
                    ...(input.email !== undefined ? { email: input.email.trim() || null } : {}),
                    ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
                    ...(input.status !== undefined ? { status: input.status } : {}),
                    ...(input.tags !== undefined
                        ? { tags: input.tags.map((tag) => tag.trim()).filter(Boolean) }
                        : {}),
                    ...(input.suppliedProductIds !== undefined
                        ? { suppliedProductIds: input.suppliedProductIds.filter(Boolean) }
                        : {}),
                },
                include: {
                    purchases: {
                        select: {
                            paymentStatus: true,
                            stockStatus: true,
                            purchaseDate: true,
                            lines: { select: { quantity: true, unitCost: true, productId: true } },
                        },
                        orderBy: { purchaseDate: 'desc' },
                    },
                },
            });
            return this.toSupplierListItem(updated);
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A supplier with this name already exists');
            }
            throw error;
        }
    }
    async deleteSupplier(organizationId, supplierId) {
        const existing = await this.prisma.inventorySupplier.findFirst({
            where: { id: supplierId, organizationId },
            select: { id: true, _count: { select: { purchases: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Supplier not found');
        if (existing._count.purchases > 0) {
            throw new common_1.ConflictException('This supplier has been used in purchases and cannot be deleted. Mark inactive instead.');
        }
        await this.prisma.inventorySupplier.delete({ where: { id: supplierId } });
    }
    async listPurchases(organizationId, opts) {
        const query = opts?.search?.trim();
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 50));
        const where = {
            organizationId,
            ...(opts?.stockStatus ? { stockStatus: opts.stockStatus } : {}),
            ...(query
                ? {
                    OR: [
                        { purchaseNumber: { contains: query, mode: 'insensitive' } },
                        { supplier: { name: { contains: query, mode: 'insensitive' } } },
                    ],
                }
                : {}),
        };
        const [total, rows, unpaidAgg, pendingReceipt] = await Promise.all([
            this.prisma.inventoryPurchase.count({ where }),
            this.prisma.inventoryPurchase.findMany({
                where,
                include: {
                    supplier: { select: { name: true } },
                    lines: { select: { quantity: true, unitCost: true } },
                },
                orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.inventoryPurchase.findMany({
                where: {
                    organizationId,
                    stockStatus: { not: 'cancelled' },
                    paymentStatus: { not: 'paid' },
                },
                include: { lines: { select: { quantity: true, unitCost: true } } },
            }),
            this.prisma.inventoryPurchase.count({
                where: { organizationId, stockStatus: { in: ['pending', 'partial'] } },
            }),
        ]);
        const items = rows.map((purchase) => this.toPurchaseListItem(purchase));
        return {
            items,
            total,
            page,
            pageSize,
            summary: {
                unpaidTotal: unpaidAgg.reduce((sum, purchase) => sum +
                    purchase.lines.reduce((lineSum, line) => lineSum + line.quantity * (0, inventory_shared_1.toNumber)(line.unitCost), 0), 0),
                pendingReceipt,
            },
        };
    }
    async getPurchase(organizationId, purchaseId) {
        const purchase = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: {
                supplier: { select: { name: true } },
                lines: {
                    include: {
                        product: { select: { name: true, sku: true } },
                        variant: { select: { label: true, sku: true } },
                    },
                },
            },
        });
        if (!purchase)
            throw new common_1.NotFoundException('Purchase order not found');
        let receivedRows = [];
        try {
            receivedRows = await this.prisma.$queryRaw `
        SELECT id, COALESCE("receivedQuantity", 0)::int AS "receivedQuantity"
        FROM "InventoryPurchaseLine"
        WHERE "purchaseId" = ${purchaseId}
      `;
        }
        catch {
            receivedRows = [];
        }
        const receivedById = new Map(receivedRows.map((row) => [row.id, row.receivedQuantity]));
        return this.toPurchaseDetail({
            ...purchase,
            lines: purchase.lines.map((line) => ({
                ...line,
                receivedQuantity: receivedById.get(line.id) ?? 0,
            })),
        });
    }
    async updatePurchasePayment(organizationId, purchaseId, paymentStatus) {
        const existing = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            select: { id: true, stockStatus: true, paymentStatus: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Purchase order not found');
        if (existing.stockStatus === 'cancelled') {
            throw new common_1.ConflictException('Cannot update payment on a cancelled purchase');
        }
        // Paid → post AP settlement journal (idempotent). Unpaid/partial stay ops-only.
        if (paymentStatus === 'paid') {
            await this.accounting.postPurchasePayment(organizationId, purchaseId, 'cash');
        }
        else if (existing.paymentStatus === 'paid') {
            throw new common_1.BadRequestException('Purchase is already marked paid in the ledger. Reverse via Accounting if needed — cannot unpay from Inventory.');
        }
        const updated = await this.prisma.inventoryPurchase.update({
            where: { id: purchaseId },
            data: { paymentStatus },
            include: {
                supplier: { select: { name: true } },
                lines: { select: { quantity: true, unitCost: true } },
            },
        });
        return this.toPurchaseListItem(updated);
    }
    async cancelPurchase(organizationId, purchaseId) {
        const claimed = await this.prisma.inventoryPurchase.updateMany({
            where: { id: purchaseId, organizationId, stockStatus: 'pending' },
            data: { stockStatus: 'cancelled' },
        });
        if (claimed.count !== 1) {
            const existing = await this.prisma.inventoryPurchase.findFirst({
                where: { id: purchaseId, organizationId },
                select: { id: true, purchaseNumber: true, stockStatus: true },
            });
            if (!existing)
                throw new common_1.NotFoundException('Purchase order not found');
            throw new common_1.ConflictException(existing.stockStatus === 'cancelled'
                ? `${existing.purchaseNumber} is already cancelled`
                : `Only pending purchases can be cancelled (${existing.purchaseNumber} is ${existing.stockStatus})`);
        }
        const row = await this.prisma.inventoryPurchase.findFirstOrThrow({
            where: { id: purchaseId, organizationId },
            include: {
                supplier: { select: { name: true } },
                lines: { select: { quantity: true, unitCost: true } },
            },
        });
        return this.toPurchaseListItem(row);
    }
    async createPurchase(organizationId, input, actor) {
        const purchaseNumber = input.purchaseNumber.trim().toUpperCase();
        const purchaseDate = this.parseDate(input.purchaseDate, 'purchaseDate');
        const dueDate = input.dueDate ? this.parseDate(input.dueDate, 'dueDate') : null;
        const supplier = await this.prisma.inventorySupplier.findFirst({
            where: { id: input.supplierId, organizationId, status: 'active' },
            select: { id: true },
        });
        if (!supplier)
            throw new common_1.BadRequestException('Invalid or inactive supplier');
        const uniqueVariantIds = [...new Set(input.lines.map((line) => line.variantId))];
        const variants = await this.prisma.productVariant.findMany({
            where: {
                id: { in: uniqueVariantIds },
                organizationId,
                product: { deletedAt: null },
            },
            select: { id: true, productId: true },
        });
        const variantById = new Map(variants.map((variant) => [variant.id, variant]));
        for (const line of input.lines) {
            const variant = variantById.get(line.variantId);
            if (!variant || variant.productId !== line.productId) {
                throw new common_1.BadRequestException('A purchase line contains an invalid product variant');
            }
        }
        try {
            const normalizedLines = await Promise.all(input.lines.map(async (line) => {
                const { baseQuantity } = await this.uom.convertToVariantBase(organizationId, line.variantId, line.quantity, { uomId: line.uomId, uomCode: line.uomCode });
                return {
                    productId: line.productId,
                    variantId: line.variantId,
                    quantity: baseQuantity,
                    unitCost: new client_1.Prisma.Decimal(line.unitCost),
                };
            }));
            const attachments = (input.attachments ?? []).map((file) => ({
                id: (0, crypto_1.randomUUID)(),
                name: file.name.trim(),
                url: file.url,
                key: file.key,
                uploadedAt: new Date().toISOString(),
            }));
            const created = await this.prisma.inventoryPurchase.create({
                data: {
                    organizationId,
                    supplierId: input.supplierId,
                    purchaseNumber,
                    paymentStatus: input.paymentStatus,
                    stockStatus: 'pending',
                    purchaseDate,
                    dueDate,
                    notes: input.notes?.trim() || null,
                    attachments: attachments,
                    createdByUserId: actor?.userId ?? null,
                    createdByName: actor?.name?.trim() || null,
                    lines: {
                        create: normalizedLines,
                    },
                },
                include: {
                    supplier: { select: { name: true } },
                    lines: { select: { quantity: true, unitCost: true } },
                },
            });
            const item = this.toPurchaseListItem(created);
            this.notifications.notifySafe({
                organizationId,
                type: 'purchase_approval',
                title: `Purchase approval: ${item.purchaseNumber}`,
                body: `${item.supplierName} · ${item.itemCount} item${item.itemCount === 1 ? '' : 's'} waiting for approval.`,
                href: `/dashboard/inventory/purchase-approval?id=${item.id}`,
                excludeUserId: actor?.userId,
            });
            return item;
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A purchase with this number already exists');
            }
            throw error;
        }
    }
    /**
     * Set line costs (full bill or per-unit), payment status, optional attachments,
     * then post remaining qty into Store.
     */
    async approvePurchase(organizationId, purchaseId, input, actor) {
        const purchase = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: {
                lines: true,
                supplier: { select: { name: true } },
            },
        });
        if (!purchase)
            throw new common_1.NotFoundException('Purchase order not found');
        if (purchase.stockStatus !== 'pending' && purchase.stockStatus !== 'partial') {
            throw new common_1.ConflictException(`Only pending/partial purchases can be approved (${purchase.purchaseNumber} is ${purchase.stockStatus})`);
        }
        const lineById = new Map(purchase.lines.map((line) => [line.id, line]));
        const costUpdates = [];
        const drafts = input.lines ?? [];
        if (drafts.length !== purchase.lines.length) {
            throw new common_1.BadRequestException(input.paymentMode === 'full'
                ? 'Provide a full amount for every purchase line'
                : 'Provide a per-unit cost for every purchase line');
        }
        for (const draft of drafts) {
            const line = lineById.get(draft.lineId);
            if (!line)
                throw new common_1.BadRequestException(`Unknown purchase line ${draft.lineId}`);
            const qty = Math.max(0, line.quantity - (line.receivedQuantity ?? 0)) || line.quantity;
            if (qty <= 0) {
                costUpdates.push({ id: line.id, unitCost: (0, inventory_shared_1.toNumber)(line.unitCost) });
                continue;
            }
            if (input.paymentMode === 'full') {
                // Per-material full amount → unit cost = amount ÷ qty.
                if (draft.lineTotal == null || !Number.isFinite(draft.lineTotal) || draft.lineTotal < 0) {
                    throw new common_1.BadRequestException(`Enter full amount for line ${line.id}`);
                }
                costUpdates.push({
                    id: line.id,
                    unitCost: roundMoney(draft.lineTotal / qty),
                });
            }
            else {
                if (draft.unitCost == null || !Number.isFinite(draft.unitCost) || draft.unitCost < 0) {
                    throw new common_1.BadRequestException(`Enter per-unit cost for line ${line.id}`);
                }
                costUpdates.push({ id: line.id, unitCost: roundMoney(draft.unitCost) });
            }
        }
        const existingAttachments = parsePurchaseAttachments(purchase.attachments);
        const incoming = (input.attachments ?? []).map((file) => ({
            id: (0, crypto_1.randomUUID)(),
            name: file.name.trim(),
            url: file.url,
            key: file.key,
            uploadedAt: new Date().toISOString(),
        }));
        const attachments = [...existingAttachments, ...incoming].slice(0, 20);
        await this.prisma.$transaction(async (tx) => {
            for (const update of costUpdates) {
                await tx.inventoryPurchaseLine.update({
                    where: { id: update.id },
                    data: { unitCost: new client_1.Prisma.Decimal(update.unitCost) },
                });
            }
            await tx.inventoryPurchase.update({
                where: { id: purchaseId },
                data: {
                    paymentStatus: input.paymentStatus,
                    attachments: attachments,
                    ...(input.notes !== undefined
                        ? { notes: input.notes.trim() ? input.notes.trim() : null }
                        : {}),
                },
            });
        });
        const result = await this.receivePurchase(organizationId, purchaseId, {}, actor);
        if (input.paymentStatus === 'paid') {
            await this.accounting.postPurchasePayment(organizationId, purchaseId, 'cash');
        }
        if (purchase.createdByUserId) {
            const approverLabel = actor?.name?.trim() || 'Approver';
            void this.notifications
                .create({
                organizationId,
                userId: purchase.createdByUserId,
                type: 'purchase_approved',
                title: `Purchase approved: ${purchase.purchaseNumber}`,
                body: `${purchase.supplier.name} · stock posted to Store by ${approverLabel}.`,
                href: `/dashboard/inventory/purchase?id=${purchase.id}`,
            })
                .catch(() => undefined);
        }
        return result;
    }
    async appendPurchaseAttachment(organizationId, purchaseId, file) {
        const purchase = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            select: { id: true, attachments: true },
        });
        if (!purchase)
            throw new common_1.NotFoundException('Purchase order not found');
        const existing = parsePurchaseAttachments(purchase.attachments);
        if (existing.length >= 20) {
            throw new common_1.BadRequestException('Maximum 20 attachments per purchase');
        }
        const next = [
            ...existing,
            {
                id: (0, crypto_1.randomUUID)(),
                name: file.name,
                url: file.url,
                key: file.key,
                uploadedAt: new Date().toISOString(),
            },
        ];
        await this.prisma.inventoryPurchase.update({
            where: { id: purchaseId },
            data: { attachments: next },
        });
        return this.getPurchase(organizationId, purchaseId);
    }
    async updatePurchase(organizationId, purchaseId, input) {
        const existing = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: { lines: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Purchase order not found');
        if (existing.stockStatus !== 'pending') {
            throw new common_1.ConflictException(`Only pending purchases can be edited (${existing.purchaseNumber} is ${existing.stockStatus})`);
        }
        if (existing.lines.some((line) => (line.receivedQuantity ?? 0) > 0)) {
            throw new common_1.ConflictException('Cannot edit a purchase after stock has been received');
        }
        if (input.supplierId) {
            const supplier = await this.prisma.inventorySupplier.findFirst({
                where: { id: input.supplierId, organizationId, status: 'active' },
                select: { id: true },
            });
            if (!supplier)
                throw new common_1.BadRequestException('Invalid or inactive supplier');
        }
        let normalizedLines;
        if (input.lines) {
            const uniqueVariantIds = [...new Set(input.lines.map((line) => line.variantId))];
            const variants = await this.prisma.productVariant.findMany({
                where: {
                    id: { in: uniqueVariantIds },
                    organizationId,
                    product: { deletedAt: null },
                },
                select: { id: true, productId: true },
            });
            const variantById = new Map(variants.map((variant) => [variant.id, variant]));
            for (const line of input.lines) {
                const variant = variantById.get(line.variantId);
                if (!variant || variant.productId !== line.productId) {
                    throw new common_1.BadRequestException('A purchase line contains an invalid product variant');
                }
            }
            normalizedLines = await Promise.all(input.lines.map(async (line) => {
                const { baseQuantity } = await this.uom.convertToVariantBase(organizationId, line.variantId, line.quantity, { uomId: line.uomId, uomCode: line.uomCode });
                return {
                    productId: line.productId,
                    variantId: line.variantId,
                    quantity: baseQuantity,
                    unitCost: new client_1.Prisma.Decimal(line.unitCost),
                };
            }));
        }
        try {
            await this.prisma.$transaction(async (tx) => {
                if (normalizedLines) {
                    await tx.inventoryPurchaseLine.deleteMany({ where: { purchaseId } });
                }
                await tx.inventoryPurchase.update({
                    where: { id: purchaseId },
                    data: {
                        ...(input.supplierId ? { supplierId: input.supplierId } : {}),
                        ...(input.purchaseNumber
                            ? { purchaseNumber: input.purchaseNumber.trim().toUpperCase() }
                            : {}),
                        ...(input.paymentStatus ? { paymentStatus: input.paymentStatus } : {}),
                        ...(input.purchaseDate
                            ? { purchaseDate: this.parseDate(input.purchaseDate, 'purchaseDate') }
                            : {}),
                        ...(input.dueDate !== undefined
                            ? {
                                dueDate: input.dueDate
                                    ? this.parseDate(input.dueDate, 'dueDate')
                                    : null,
                            }
                            : {}),
                        ...(input.notes !== undefined
                            ? { notes: input.notes?.trim() ? input.notes.trim() : null }
                            : {}),
                        ...(normalizedLines
                            ? {
                                lines: {
                                    create: normalizedLines,
                                },
                            }
                            : {}),
                    },
                });
            });
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A purchase with this number already exists');
            }
            throw error;
        }
        return this.getPurchase(organizationId, purchaseId);
    }
    async receivePurchase(organizationId, purchaseId, input = {}, actor) {
        const receiptId = (0, crypto_1.randomUUID)();
        await this.prisma.$transaction(async (tx) => {
            const purchase = await tx.inventoryPurchase.findFirst({
                where: { id: purchaseId, organizationId },
                include: { lines: true, supplier: { select: { name: true } } },
            });
            if (!purchase)
                throw new common_1.NotFoundException('Purchase order not found');
            if (purchase.stockStatus === 'received') {
                throw new common_1.ConflictException(`${purchase.purchaseNumber} is already fully received`);
            }
            if (purchase.stockStatus === 'cancelled') {
                throw new common_1.ConflictException(`${purchase.purchaseNumber} is cancelled`);
            }
            const claimed = await tx.inventoryPurchase.updateMany({
                where: {
                    id: purchaseId,
                    organizationId,
                    stockStatus: { in: ['pending', 'partial'] },
                },
                data: {
                    receivedAt: new Date(),
                    receivedById: actor?.userId ?? null,
                    receivedByName: actor?.name ?? null,
                },
            });
            if (claimed.count !== 1) {
                throw new common_1.ConflictException(`${purchase.purchaseNumber} cannot be received in its current state`);
            }
            let warehouse = input.warehouseId != null
                ? await tx.warehouse.findFirst({
                    where: { id: input.warehouseId, organizationId, isActive: true },
                })
                : null;
            if (input.warehouseId && !warehouse) {
                throw new common_1.BadRequestException('Invalid or inactive warehouse');
            }
            warehouse ??= await this.advanced.ensureDefaultWarehouse(organizationId, tx);
            const receiveByLineId = new Map((input.lines ?? []).map((line) => [line.lineId, line]));
            const receiveAllRemaining = !input.lines?.length;
            const lines = purchase.lines;
            let inventoryAmount = 0;
            let receivedAny = false;
            for (const line of lines) {
                const alreadyReceived = line.receivedQuantity ?? 0;
                const remaining = Math.max(0, line.quantity - alreadyReceived);
                if (remaining <= 0)
                    continue;
                const requested = receiveAllRemaining
                    ? remaining
                    : (receiveByLineId.get(line.id)?.quantity ?? 0);
                if (requested <= 0)
                    continue;
                if (!Number.isInteger(requested)) {
                    throw new common_1.BadRequestException('Receive quantity must be a whole number');
                }
                if (requested > remaining) {
                    throw new common_1.BadRequestException(`Cannot receive ${requested} for line ${line.id.slice(0, 8)} — only ${remaining} remaining`);
                }
                const expiresAtRaw = receiveByLineId.get(line.id)?.expiresAt;
                const expiresAt = expiresAtRaw?.trim()
                    ? this.parseDate(expiresAtRaw, 'expiresAt')
                    : null;
                const variant = await tx.productVariant.findFirst({
                    where: {
                        id: line.variantId,
                        productId: line.productId,
                        organizationId,
                        product: { deletedAt: null },
                    },
                    select: { id: true },
                });
                if (!variant) {
                    throw new common_1.BadRequestException('Purchase contains a product variant that no longer exists');
                }
                const unitCost = (0, inventory_shared_1.toNumber)(line.unitCost);
                inventoryAmount += requested * unitCost;
                receivedAny = true;
                const lotNumber = `PO-${purchase.purchaseNumber}-${line.id.slice(0, 8)}-${receiptId.slice(0, 8)}`.toUpperCase();
                const lot = await tx.inventoryLot.create({
                    data: {
                        organizationId,
                        variantId: line.variantId,
                        warehouseId: warehouse.id,
                        lotNumber,
                        quantity: requested,
                        unitCost: line.unitCost,
                        receivedAt: new Date(),
                        expiresAt,
                        status: 'active',
                    },
                });
                await tx.$executeRaw `
          UPDATE "InventoryPurchaseLine"
          SET "receivedQuantity" = COALESCE("receivedQuantity", 0) + ${requested}
          WHERE "id" = ${line.id}
        `;
                await tx.productVariant.update({
                    where: { id: variant.id },
                    data: { costPrice: line.unitCost },
                });
                await this.advanced.applyWarehouseDelta(tx, organizationId, {
                    warehouseId: warehouse.id,
                    productId: line.productId,
                    variantId: line.variantId,
                    delta: requested,
                    reason: 'purchase_received',
                    note: `Received ${purchase.purchaseNumber}`,
                    unitCost,
                    lotId: lot.id,
                    sourceType: 'purchase',
                    sourceId: purchase.id,
                    actor,
                });
            }
            if (!receivedAny) {
                throw new common_1.BadRequestException('No quantities selected to receive');
            }
            const refreshedLines = await tx.$queryRaw `
        SELECT quantity, COALESCE("receivedQuantity", 0)::int AS "receivedQuantity"
        FROM "InventoryPurchaseLine"
        WHERE "purchaseId" = ${purchaseId}
      `;
            const fullyReceived = refreshedLines.every((line) => line.receivedQuantity >= line.quantity);
            await tx.inventoryPurchase.update({
                where: { id: purchaseId },
                data: { stockStatus: fullyReceived ? 'received' : 'partial' },
            });
            await this.advanced.postInventoryJournal(tx, organizationId, {
                eventKey: `purchase-receipt:${purchase.id}:${receiptId}`,
                sourceType: 'purchase',
                sourceId: purchase.id,
                description: `Stock received ${purchase.purchaseNumber}`,
                reference: purchase.purchaseNumber,
                amount: inventoryAmount,
                kind: 'purchase_receive',
            });
        });
        const row = await this.prisma.inventoryPurchase.findFirst({
            where: { id: purchaseId, organizationId },
            include: {
                supplier: { select: { name: true } },
                lines: { select: { quantity: true, unitCost: true } },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Purchase order not found');
        return this.toPurchaseListItem(row);
    }
    async listAdjustments(organizationId, opts) {
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 50));
        const query = opts?.search?.trim();
        const where = {
            organizationId,
            reason: { in: [...ADJUSTMENT_REASONS] },
            ...(query
                ? {
                    OR: [
                        { product: { name: { contains: query, mode: 'insensitive' } } },
                        { product: { sku: { contains: query, mode: 'insensitive' } } },
                        { note: { contains: query, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.inventoryStockMovement.count({ where }),
            this.prisma.inventoryStockMovement.findMany({
                where,
                include: {
                    product: { select: { name: true, sku: true } },
                    variant: { select: { label: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => ({
                id: row.id,
                productId: row.productId,
                productName: row.product.name,
                sku: row.product.sku,
                variantLabel: row.variant?.label,
                previousStock: row.previousStock,
                delta: row.delta,
                newStock: row.newStock,
                reason: row.reason,
                note: row.note ?? undefined,
                adjustedBy: row.actorName ?? 'System',
                adjustedAt: row.createdAt.toISOString(),
            })),
            total,
            page,
            pageSize,
        };
    }
    /**
     * Submit stock +/- for approval (FG / RM / PM). Stock applies only after approve.
     */
    async createAdjustment(organizationId, input, actor) {
        if (!ADJUSTMENT_REASONS.includes(input.reason)) {
            throw new common_1.BadRequestException('Invalid adjustment reason');
        }
        const product = await this.prisma.product.findFirst({
            where: { id: input.productId, organizationId, deletedAt: null },
            select: {
                id: true,
                name: true,
                sku: true,
                category: { select: { slug: true, label: true } },
            },
        });
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        let variantId = input.variantId?.trim() || '';
        if (!variantId) {
            const first = await this.prisma.productVariant.findFirst({
                where: { productId: product.id, organizationId },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
            });
            if (!first)
                throw new common_1.BadRequestException('Product has no variants');
            variantId = first.id;
        }
        const variant = await this.prisma.productVariant.findFirst({
            where: { id: variantId, productId: product.id, organizationId },
            select: { id: true, label: true, stock: true },
        });
        if (!variant)
            throw new common_1.NotFoundException('Variant not found');
        let delta = Math.trunc(input.delta);
        if (!Number.isFinite(delta) || delta === 0) {
            throw new common_1.BadRequestException('Delta must be a non-zero integer');
        }
        if (input.uomId || input.uomCode?.trim()) {
            const sign = delta < 0 ? -1 : 1;
            const magnitude = Math.abs(delta);
            const { baseQuantity } = await this.uom.convertToVariantBase(organizationId, variant.id, magnitude, { uomId: input.uomId, uomCode: input.uomCode });
            delta = sign * baseQuantity;
        }
        const requestNumber = await this.allocateAdjustmentRequestNumber(organizationId);
        const created = await this.prisma.stockAdjustmentRequest.create({
            data: {
                id: (0, crypto_1.randomUUID)(),
                organizationId,
                requestNumber,
                status: 'pending',
                productId: product.id,
                variantId: variant.id,
                delta,
                reason: input.reason,
                note: input.note?.trim() || null,
                createdByUserId: actor?.userId ?? null,
                createdByName: actor?.name?.trim() || null,
            },
            include: {
                product: {
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        category: { select: { slug: true, label: true } },
                    },
                },
                variant: { select: { id: true, label: true, stock: true } },
            },
        });
        const item = this.mapAdjustmentRequest(created);
        this.notifications.notifySafe({
            organizationId,
            type: 'purchase_approval',
            title: `Stock adjustment: ${item.requestNumber}`,
            body: `${item.productName} (${item.catalogKind.toUpperCase()}) ${item.delta > 0 ? '+' : ''}${item.delta} waiting for approval.`,
            href: `/dashboard/inventory/purchase-approval?tab=adjustments&id=${item.id}`,
            excludeUserId: actor?.userId,
        });
        return item;
    }
    async listAdjustmentRequests(organizationId, opts) {
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 50));
        const status = opts?.status ?? 'pending';
        const query = opts?.search?.trim();
        const where = {
            organizationId,
            ...(status !== 'all' ? { status } : {}),
            ...(query
                ? {
                    OR: [
                        { requestNumber: { contains: query, mode: 'insensitive' } },
                        { product: { name: { contains: query, mode: 'insensitive' } } },
                        { product: { sku: { contains: query, mode: 'insensitive' } } },
                        { note: { contains: query, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.stockAdjustmentRequest.count({ where }),
            this.prisma.stockAdjustmentRequest.findMany({
                where,
                include: {
                    product: {
                        select: {
                            id: true,
                            name: true,
                            sku: true,
                            category: { select: { slug: true, label: true } },
                        },
                    },
                    variant: { select: { id: true, label: true, stock: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.mapAdjustmentRequest(row)),
            total,
            page,
            pageSize,
        };
    }
    async approveAdjustmentRequest(organizationId, requestId, actor) {
        const existing = await this.prisma.stockAdjustmentRequest.findFirst({
            where: { id: requestId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Adjustment request not found');
        if (existing.status !== 'pending') {
            throw new common_1.BadRequestException('Only pending adjustments can be approved');
        }
        // Claim + stock post in one transaction so a mid-fail cannot leave
        // status=approved without warehouse movement.
        await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.stockAdjustmentRequest.updateMany({
                where: { id: requestId, organizationId, status: 'pending' },
                data: {
                    status: 'approved',
                    approvedAt: new Date(),
                    approvedByUserId: actor?.userId ?? null,
                    approvedByName: actor?.name?.trim() || null,
                },
            });
            if (claimed.count !== 1) {
                throw new common_1.ConflictException('Adjustment is no longer pending');
            }
            const qty = Math.abs(existing.delta);
            const note = existing.note?.trim() || `Approved ${existing.requestNumber}`;
            const reason = existing.reason;
            if (existing.delta < 0) {
                const writeoffReasons = ['damage', 'expiry', 'theft_loss', 'gift_sample'];
                await this.advanced.consumeStock(tx, organizationId, {
                    productId: existing.productId,
                    variantId: existing.variantId,
                    quantity: qty,
                    preferFefo: true,
                    reason,
                    note,
                    sourceType: 'stock_adjustment',
                    sourceId: existing.id,
                    actor,
                    journalKind: writeoffReasons.includes(reason) ? 'writeoff' : undefined,
                    journalEventKey: `adj-approve:${existing.id}`,
                    journalDescription: `Stock write-off (${reason})`,
                });
            }
            else {
                await this.advanced.receiveStock(tx, organizationId, {
                    productId: existing.productId,
                    variantId: existing.variantId,
                    quantity: qty,
                    createLot: true,
                    lot: { lotNumber: `ADJ-${existing.requestNumber}` },
                    reason,
                    note,
                    sourceType: 'stock_adjustment',
                    sourceId: existing.id,
                    actor,
                });
            }
        });
        const row = await this.prisma.stockAdjustmentRequest.findFirstOrThrow({
            where: { id: requestId, organizationId },
            include: {
                product: {
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        category: { select: { slug: true, label: true } },
                    },
                },
                variant: { select: { id: true, label: true, stock: true } },
            },
        });
        const item = this.mapAdjustmentRequest(row);
        if (existing.createdByUserId) {
            const approverLabel = actor?.name?.trim() || 'Approver';
            void this.notifications
                .create({
                organizationId,
                userId: existing.createdByUserId,
                type: 'purchase_approved',
                title: `Stock adjustment approved: ${item.requestNumber}`,
                body: `${item.productName} ${item.delta > 0 ? '+' : ''}${item.delta} posted by ${approverLabel}.`,
                href: `/dashboard/inventory/adjustment`,
            })
                .catch(() => undefined);
        }
        return item;
    }
    async rejectAdjustmentRequest(organizationId, requestId, actor) {
        const existing = await this.prisma.stockAdjustmentRequest.findFirst({
            where: { id: requestId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Adjustment request not found');
        if (existing.status !== 'pending') {
            throw new common_1.BadRequestException('Only pending adjustments can be rejected');
        }
        const claimed = await this.prisma.stockAdjustmentRequest.updateMany({
            where: { id: requestId, organizationId, status: 'pending' },
            data: {
                status: 'rejected',
                rejectedAt: new Date(),
                rejectedByUserId: actor?.userId ?? null,
                rejectedByName: actor?.name?.trim() || null,
            },
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException('Adjustment is no longer pending');
        }
        const row = await this.prisma.stockAdjustmentRequest.findFirstOrThrow({
            where: { id: requestId, organizationId },
            include: {
                product: {
                    select: {
                        id: true,
                        name: true,
                        sku: true,
                        category: { select: { slug: true, label: true } },
                    },
                },
                variant: { select: { id: true, label: true, stock: true } },
            },
        });
        return this.mapAdjustmentRequest(row);
    }
    async allocateAdjustmentRequestNumber(organizationId) {
        const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const requestNumber = `ADJ-${date}-${(0, crypto_1.randomUUID)().slice(0, 6).toUpperCase()}`;
            const exists = await this.prisma.stockAdjustmentRequest.findFirst({
                where: { organizationId, requestNumber },
                select: { id: true },
            });
            if (!exists)
                return requestNumber;
        }
        throw new common_1.ConflictException('Could not allocate adjustment request number');
    }
    catalogKindForCategory(slug, label) {
        if ((0, types_1.isPackagingCategorySlug)(slug, label))
            return 'pm';
        if ((0, types_1.isRawMaterialCategorySlug)(slug, label))
            return 'rm';
        if ((0, types_1.isMaterialCategorySlug)(slug, label))
            return 'rm';
        return 'fg';
    }
    mapAdjustmentRequest(row) {
        return {
            id: row.id,
            requestNumber: row.requestNumber,
            status: row.status,
            productId: row.productId,
            productName: row.product.name,
            productSku: row.product.sku,
            variantId: row.variantId,
            variantLabel: row.variant.label,
            catalogKind: this.catalogKindForCategory(row.product.category?.slug, row.product.category?.label),
            currentStock: row.variant.stock,
            delta: row.delta,
            reason: row.reason,
            note: row.note ?? undefined,
            createdByName: row.createdByName ?? undefined,
            createdAt: row.createdAt.toISOString(),
            approvedAt: row.approvedAt?.toISOString(),
            approvedByName: row.approvedByName ?? undefined,
            rejectedAt: row.rejectedAt?.toISOString(),
            rejectedByName: row.rejectedByName ?? undefined,
        };
    }
    /**
     * Issue RM/PM from Store to production floor.
     * Posts `production_consume` movements so daily Store ledger counts them as issue out.
     */
    async issueStoreMaterials(organizationId, input, actor) {
        if (!input.lines?.length) {
            throw new common_1.BadRequestException('Add at least one material to issue');
        }
        const mainWh = await this.advanced.ensureDefaultWarehouse(organizationId);
        const prodWh = await this.advanced.ensureProductionWarehouse(organizationId);
        const note = input.note?.trim() || undefined;
        const issueNumber = `ISS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${(0, crypto_1.randomUUID)().slice(0, 6).toUpperCase()}`;
        const productIds = [...new Set(input.lines.map((line) => line.productId))];
        const products = await this.prisma.product.findMany({
            where: { id: { in: productIds }, organizationId, deletedAt: null },
            select: {
                id: true,
                name: true,
                category: { select: { slug: true, label: true } },
                variants: {
                    select: { id: true, stock: true, baseUom: { select: { code: true } } },
                    orderBy: { createdAt: 'asc' },
                },
            },
        });
        const productById = new Map(products.map((p) => [p.id, p]));
        const prepared = [];
        for (const line of input.lines) {
            const product = productById.get(line.productId);
            if (!product) {
                throw new common_1.BadRequestException(`Material not found: ${line.productId}`);
            }
            if (!(0, types_1.isMaterialCategorySlug)(product.category?.slug, product.category?.label)) {
                throw new common_1.BadRequestException(`${product.name} is not an RM/PM store material`);
            }
            const variant = (line.variantId
                ? product.variants.find((v) => v.id === line.variantId)
                : product.variants[0]) ?? null;
            if (!variant) {
                throw new common_1.BadRequestException(`No stock unit for ${product.name}`);
            }
            let baseQty = Math.trunc(line.quantity);
            let unitLabel = variant.baseUom?.code ?? 'u';
            if (line.uomId || line.uomCode?.trim()) {
                const converted = await this.uom.convertToVariantBase(organizationId, variant.id, line.quantity, { uomId: line.uomId, uomCode: line.uomCode });
                baseQty = converted.baseQuantity;
                unitLabel = line.uomCode?.trim() || unitLabel;
            }
            if (baseQty <= 0) {
                throw new common_1.BadRequestException(`Enter a positive quantity for ${product.name}`);
            }
            prepared.push({
                productId: product.id,
                productName: product.name,
                variantId: variant.id,
                baseQty,
                unitLabel,
            });
        }
        const variantIds = prepared.map((row) => row.variantId);
        const mainLevels = await this.prisma.inventoryStockLevel.findMany({
            where: {
                organizationId,
                warehouseId: mainWh.id,
                variantId: { in: variantIds },
            },
            select: { variantId: true, quantity: true },
        });
        const qtyOnMain = new Map(mainLevels.map((level) => [level.variantId, level.quantity]));
        for (const row of prepared) {
            const available = qtyOnMain.get(row.variantId) ?? 0;
            if (available < row.baseQty) {
                throw new common_1.BadRequestException(`Not enough stock in Main warehouse for ${row.productName} (have ${available}, need ${row.baseQty})`);
            }
        }
        await this.prisma.$transaction(async (tx) => {
            for (const row of prepared) {
                // MAIN out reduces aggregate (Store / catalog); PROD in is warehouse-only.
                await this.applyVariantDelta(tx, organizationId, {
                    productId: row.productId,
                    variantId: row.variantId,
                    delta: -row.baseQty,
                    reason: 'production_consume',
                    note: note ??
                        `Store issue to production — ${row.baseQty}${row.unitLabel} ${row.productName}`,
                    sourceType: 'store_issue',
                    sourceId: issueNumber,
                    actor,
                    warehouseId: mainWh.id,
                });
                await this.applyVariantDelta(tx, organizationId, {
                    productId: row.productId,
                    variantId: row.variantId,
                    delta: row.baseQty,
                    reason: 'production_floor_in',
                    note: note ??
                        `Store issue to production floor — ${row.baseQty}${row.unitLabel} ${row.productName}`,
                    sourceType: 'store_issue',
                    sourceId: issueNumber,
                    actor,
                    warehouseId: prodWh.id,
                    skipAggregate: true,
                });
            }
        });
        return {
            issueNumber,
            lineCount: prepared.length,
            totalQty: prepared.reduce((sum, row) => sum + row.baseQty, 0),
        };
    }
    async getProductionFloor(organizationId) {
        const prodWh = await this.advanced.ensureProductionWarehouse(organizationId);
        const levels = await this.prisma.inventoryStockLevel.findMany({
            where: {
                organizationId,
                warehouseId: prodWh.id,
                quantity: { gt: 0 },
            },
            include: {
                variant: {
                    select: {
                        id: true,
                        label: true,
                        costPrice: true,
                        product: {
                            select: {
                                id: true,
                                name: true,
                                sku: true,
                                category: { select: { slug: true, label: true } },
                            },
                        },
                        baseUom: { select: { code: true } },
                    },
                },
            },
            orderBy: [{ variant: { product: { name: 'asc' } } }, { variant: { label: 'asc' } }],
        });
        const items = levels
            .filter((level) => (0, types_1.isMaterialCategorySlug)(level.variant.product.category?.slug, level.variant.product.category?.label))
            .map((level) => ({
            productId: level.variant.product.id,
            productName: level.variant.product.name,
            sku: level.variant.product.sku,
            variantId: level.variant.id,
            variantLabel: level.variant.label,
            categorySlug: level.variant.product.category?.slug ?? undefined,
            unit: level.variant.baseUom?.code ?? undefined,
            quantity: level.quantity,
            costPrice: level.variant.costPrice
                ? (0, inventory_shared_1.toNumber)(level.variant.costPrice)
                : undefined,
        }));
        return {
            warehouseId: prodWh.id,
            warehouseName: prodWh.name,
            items,
        };
    }
    // ─── Purchase returns ─────────────────────────────────────────────────────
    async listPurchaseReturns(organizationId, opts) {
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 50));
        const query = opts?.search?.trim();
        const where = {
            organizationId,
            ...(query
                ? {
                    OR: [
                        { returnNumber: { contains: query, mode: 'insensitive' } },
                        { purchaseNumber: { contains: query, mode: 'insensitive' } },
                        { supplierName: { contains: query, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.inventoryPurchaseReturn.count({ where }),
            this.prisma.inventoryPurchaseReturn.findMany({
                where,
                include: { lines: { select: { quantity: true, unitCost: true } } },
                orderBy: [{ returnDate: 'desc' }, { createdAt: 'desc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.toPurchaseReturnListItem(row)),
            total,
            page,
            pageSize,
        };
    }
    async getPurchaseReturn(organizationId, returnId) {
        const row = await this.prisma.inventoryPurchaseReturn.findFirst({
            where: { id: returnId, organizationId },
            include: {
                lines: {
                    include: {
                        product: { select: { name: true, sku: true } },
                        variant: { select: { label: true, sku: true } },
                    },
                },
            },
        });
        if (!row)
            throw new common_1.NotFoundException('Purchase return not found');
        return this.toPurchaseReturnDetail(row);
    }
    async createPurchaseReturn(organizationId, input, actor) {
        const returnNumber = input.returnNumber.trim().toUpperCase();
        const purchaseNumber = input.purchaseNumber.trim().toUpperCase();
        const returnDate = this.parseDate(input.returnDate, 'returnDate');
        let purchaseId = null;
        if (input.purchaseId) {
            const purchase = await this.prisma.inventoryPurchase.findFirst({
                where: { id: input.purchaseId, organizationId },
                select: { id: true, purchaseNumber: true, supplier: { select: { name: true } } },
            });
            if (!purchase)
                throw new common_1.BadRequestException('Linked purchase order not found');
            purchaseId = purchase.id;
            if (purchase.purchaseNumber !== purchaseNumber) {
                throw new common_1.BadRequestException('Purchase number does not match the selected purchase');
            }
        }
        const uniqueVariantIds = [...new Set(input.lines.map((line) => line.variantId))];
        const variants = await this.prisma.productVariant.findMany({
            where: {
                id: { in: uniqueVariantIds },
                organizationId,
                product: { deletedAt: null },
            },
            select: { id: true, productId: true },
        });
        const variantById = new Map(variants.map((variant) => [variant.id, variant]));
        for (const line of input.lines) {
            const variant = variantById.get(line.variantId);
            if (!variant || variant.productId !== line.productId) {
                throw new common_1.BadRequestException('A return line contains an invalid product variant');
            }
        }
        try {
            const normalizedLines = await Promise.all(input.lines.map(async (line) => {
                const { baseQuantity } = await this.uom.convertToVariantBase(organizationId, line.variantId, line.quantity, { uomId: line.uomId, uomCode: line.uomCode });
                return {
                    productId: line.productId,
                    variantId: line.variantId,
                    quantity: baseQuantity,
                    // Refund / unit cost is set on Purchase Approval.
                    unitCost: new client_1.Prisma.Decimal(0),
                };
            }));
            const created = await this.prisma.inventoryPurchaseReturn.create({
                data: {
                    organizationId,
                    purchaseId,
                    returnNumber,
                    purchaseNumber,
                    supplierName: input.supplierName.trim(),
                    status: 'pending',
                    returnDate,
                    reason: input.reason?.trim() || null,
                    lines: {
                        create: normalizedLines,
                    },
                },
                include: { lines: { select: { quantity: true, unitCost: true } } },
            });
            const item = this.toPurchaseReturnListItem(created);
            this.notifications.notifySafe({
                organizationId,
                type: 'purchase_approval',
                title: `Return approval: ${item.returnNumber}`,
                body: `${item.supplierName} · ${item.itemCount} item${item.itemCount === 1 ? '' : 's'} waiting for approval.`,
                href: `/dashboard/inventory/purchase-approval?tab=returns&id=${item.id}`,
                excludeUserId: actor?.userId,
            });
            return item;
        }
        catch (error) {
            if ((0, inventory_shared_1.isUniqueConstraintError)(error)) {
                throw new common_1.ConflictException('A purchase return with this number already exists');
            }
            throw error;
        }
    }
    async rejectPurchaseReturn(organizationId, returnId) {
        const existing = await this.prisma.inventoryPurchaseReturn.findFirst({
            where: { id: returnId, organizationId },
            include: { lines: { select: { quantity: true, unitCost: true } } },
        });
        if (!existing)
            throw new common_1.NotFoundException('Purchase return not found');
        if (existing.status === 'completed') {
            throw new common_1.ConflictException(`${existing.returnNumber} is already completed`);
        }
        if (existing.status === 'rejected') {
            throw new common_1.ConflictException(`${existing.returnNumber} is already rejected`);
        }
        const claimed = await this.prisma.inventoryPurchaseReturn.updateMany({
            where: {
                id: returnId,
                organizationId,
                status: { in: ['pending', 'approved'] },
            },
            data: { status: 'rejected' },
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException(`${existing.returnNumber} could not be rejected`);
        }
        return this.toPurchaseReturnListItem({ ...existing, status: 'rejected' });
    }
    /**
     * Approve pending/legacy-approved return — records refund settlement, deducts stock.
     */
    async approvePurchaseReturn(organizationId, returnId, input, actor) {
        const refundAmount = Number(input.refundAmount);
        if (!Number.isFinite(refundAmount) || refundAmount < 0) {
            throw new common_1.BadRequestException('Enter the amount received for this return');
        }
        const settlement = input.settlement ?? 'payable';
        await this.completePurchaseReturn(organizationId, returnId, actor, {
            fromApproval: true,
            refundAmount: roundMoney(refundAmount),
            settlement,
        });
        return this.getPurchaseReturn(organizationId, returnId);
    }
    async completePurchaseReturn(organizationId, returnId, actor, opts) {
        await this.prisma.$transaction(async (tx) => {
            const purchaseReturn = await tx.inventoryPurchaseReturn.findFirst({
                where: { id: returnId, organizationId },
                include: { lines: true },
            });
            if (!purchaseReturn)
                throw new common_1.NotFoundException('Purchase return not found');
            if (purchaseReturn.status === 'completed') {
                throw new common_1.ConflictException(`${purchaseReturn.returnNumber} is already completed`);
            }
            const fromApproval = opts?.fromApproval === true || opts?.requirePending === true;
            if (fromApproval) {
                if (purchaseReturn.status !== 'pending' && purchaseReturn.status !== 'approved') {
                    throw new common_1.ConflictException(`${purchaseReturn.returnNumber} is not waiting for approval`);
                }
            }
            else if (purchaseReturn.status !== 'approved') {
                throw new common_1.ConflictException(`${purchaseReturn.returnNumber} must be approved on Purchase Approval first`);
            }
            const refundAmount = opts?.refundAmount != null
                ? opts.refundAmount
                : purchaseReturn.refundAmount != null
                    ? (0, inventory_shared_1.toNumber)(purchaseReturn.refundAmount)
                    : purchaseReturn.lines.reduce((sum, line) => sum + line.quantity * (0, inventory_shared_1.toNumber)(line.unitCost), 0);
            const settlement = opts?.settlement ??
                purchaseReturn.refundSettlement ??
                'payable';
            const totalQty = purchaseReturn.lines.reduce((sum, line) => sum + line.quantity, 0);
            let allocated = 0;
            const lineMoney = purchaseReturn.lines.map((line, index) => {
                if (totalQty <= 0 || line.quantity <= 0) {
                    return { id: line.id, unitCost: 0, lineTotal: 0 };
                }
                const isLast = index === purchaseReturn.lines.length - 1;
                const lineTotal = isLast
                    ? roundMoney(refundAmount - allocated)
                    : roundMoney((refundAmount * line.quantity) / totalQty);
                if (!isLast)
                    allocated = roundMoney(allocated + lineTotal);
                return {
                    id: line.id,
                    unitCost: roundMoney(lineTotal / line.quantity),
                    lineTotal,
                };
            });
            for (const row of lineMoney) {
                await tx.inventoryPurchaseReturnLine.update({
                    where: { id: row.id },
                    data: { unitCost: new client_1.Prisma.Decimal(row.unitCost) },
                });
            }
            const claimed = await tx.inventoryPurchaseReturn.updateMany({
                where: {
                    id: returnId,
                    organizationId,
                    status: fromApproval
                        ? { in: ['pending', 'approved'] }
                        : 'approved',
                },
                data: {
                    status: 'completed',
                    completedAt: new Date(),
                    refundAmount: new client_1.Prisma.Decimal(refundAmount),
                    refundSettlement: settlement,
                },
            });
            if (claimed.count !== 1) {
                throw new common_1.ConflictException(`${purchaseReturn.returnNumber} is already completed`);
            }
            for (const line of purchaseReturn.lines) {
                const money = lineMoney.find((row) => row.id === line.id);
                await this.applyVariantDelta(tx, organizationId, {
                    productId: line.productId,
                    variantId: line.variantId,
                    delta: -line.quantity,
                    reason: 'purchase_return',
                    note: `Returned ${purchaseReturn.returnNumber}`,
                    unitCost: money?.unitCost ?? 0,
                    sourceType: 'purchase_return',
                    sourceId: purchaseReturn.id,
                    actor,
                });
            }
            const cashDebit = settlement === 'payable'
                ? undefined
                : (0, accounting_coa_1.cashAccountForPaymentMethod)(settlement === 'cash' ? 'cash' : settlement);
            await this.advanced.postInventoryJournal(tx, organizationId, {
                eventKey: `purchase-return:${purchaseReturn.id}`,
                sourceType: 'purchase_return',
                sourceId: purchaseReturn.id,
                description: settlement === 'payable'
                    ? `Purchase return ${purchaseReturn.returnNumber} (reduce payable)`
                    : `Purchase return ${purchaseReturn.returnNumber} (refund via ${settlement})`,
                reference: purchaseReturn.returnNumber,
                amount: refundAmount,
                kind: 'purchase_return',
                debitAccount: cashDebit,
            });
        });
    }
    // ─── Mixer / production ───────────────────────────────────────────────────
    async listMixerRecipes(organizationId, opts) {
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 25));
        const query = opts?.search?.trim();
        const where = {
            organizationId,
            ...(query
                ? {
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { outputProduct: { name: { contains: query, mode: 'insensitive' } } },
                        { outputProduct: { sku: { contains: query, mode: 'insensitive' } } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.mixerRecipe.count({ where }),
            this.prisma.mixerRecipe.findMany({
                where,
                include: { outputProduct: { select: { name: true, sku: true } } },
                orderBy: [{ status: 'asc' }, { name: 'asc' }],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.toMixerRecipe(row)),
            total,
            page,
            pageSize,
        };
    }
    async createMixerRecipe(organizationId, input) {
        const name = input.name.trim();
        if (!name)
            throw new common_1.BadRequestException('Recipe name is required');
        const inputs = await this.resolveRecipeInputs(organizationId, input.inputs);
        await this.requireActiveProduct(organizationId, input.outputProductId);
        const created = await this.prisma.mixerRecipe.create({
            data: {
                organizationId,
                name,
                outputProductId: input.outputProductId,
                outputQty: input.outputQty,
                status: input.status ?? 'draft',
                inputs,
                ...(input.outputs !== undefined
                    ? { outputs: input.outputs }
                    : {}),
            },
            include: { outputProduct: { select: { name: true, sku: true } } },
        });
        return this.toMixerRecipe(created);
    }
    async updateMixerRecipe(organizationId, recipeId, input) {
        const existing = await this.prisma.mixerRecipe.findFirst({
            where: { id: recipeId, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Mixer recipe not found');
        if (input.outputProductId) {
            await this.requireActiveProduct(organizationId, input.outputProductId);
        }
        const inputs = input.inputs !== undefined
            ? await this.resolveRecipeInputs(organizationId, input.inputs)
            : undefined;
        const outputs = input.outputs !== undefined
            ? input.outputs
            : undefined;
        const updated = await this.prisma.mixerRecipe.update({
            where: { id: recipeId },
            data: {
                ...(input.name !== undefined ? { name: input.name.trim() } : {}),
                ...(input.outputProductId !== undefined
                    ? { outputProductId: input.outputProductId }
                    : {}),
                ...(input.outputQty !== undefined ? { outputQty: input.outputQty } : {}),
                ...(input.status !== undefined ? { status: input.status } : {}),
                ...(inputs !== undefined ? { inputs } : {}),
                ...(outputs !== undefined
                    ? { outputs: outputs.length ? outputs : client_1.Prisma.JsonNull }
                    : {}),
            },
            include: { outputProduct: { select: { name: true, sku: true } } },
        });
        return this.toMixerRecipe(updated);
    }
    async deleteMixerRecipe(organizationId, recipeId) {
        const existing = await this.prisma.mixerRecipe.findFirst({
            where: { id: recipeId, organizationId },
            select: { id: true },
        });
        if (!existing)
            throw new common_1.NotFoundException('Mixer recipe not found');
        await this.prisma.mixerRecipe.delete({ where: { id: recipeId } });
    }
    async listProductionRuns(organizationId, opts) {
        const page = Math.max(1, opts?.page ?? 1);
        const pageSize = Math.min(1000, Math.max(1, opts?.pageSize ?? 25));
        const status = opts?.status?.trim();
        const where = {
            organizationId,
            ...(status ? { status } : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.productionBatch.count({ where }),
            this.prisma.productionBatch.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
        ]);
        return {
            items: rows.map((row) => this.mapProductionBatchRow(row)),
            total,
            page,
            pageSize,
        };
    }
    async previewProduction(organizationId, payload) {
        return this.buildProductionPreview(organizationId, payload);
    }
    async runProduction(organizationId, payload, actor) {
        const preview = await this.buildProductionPreview(organizationId, payload);
        if (!preview.ok || preview.unitsProduced <= 0) {
            throw new common_1.BadRequestException(preview.limitedBy || 'Cannot run production');
        }
        const output = await this.prisma.product.findFirst({
            where: { id: payload.outputProductId, organizationId, deletedAt: null },
            select: { id: true, name: true, sku: true },
        });
        if (!output)
            throw new common_1.NotFoundException('Finished product not found');
        if (payload.recipeId) {
            const recipe = await this.prisma.mixerRecipe.findFirst({
                where: { id: payload.recipeId, organizationId },
                select: { id: true, outputProductId: true },
            });
            if (!recipe)
                throw new common_1.BadRequestException('Mixer recipe not found');
            if (recipe.outputProductId !== payload.outputProductId) {
                throw new common_1.BadRequestException('Recipe output product does not match this run');
            }
        }
        const warehouseId = await this.resolveProductionWarehouseId(organizationId, payload.warehouseId);
        const batchNumber = await this.allocateProductionBatchNumber(organizationId);
        const result = await this.prisma.$transaction(async (tx) => {
            await this.applyProductionStockMoves(tx, organizationId, {
                preview,
                output,
                batchNumber,
                consumeWarehouseId: warehouseId,
                receiveWarehouseId: warehouseId,
                actor,
            });
            const batchResult = {
                id: (0, crypto_1.randomUUID)(),
                batchNumber,
                outputProductId: output.id,
                outputProductName: output.name,
                outputSku: output.sku,
                recipeId: payload.recipeId,
                warehouseId,
                unitsProduced: preview.unitsProduced,
                materialCost: preview.materialCost,
                costPerUnit: preview.costPerUnit,
                inputs: preview.inputs,
                outputs: preview.outputs,
                perUnitRawUsage: preview.perUnitRawUsage,
                note: payload.note?.trim() || undefined,
                status: 'approved',
                createdAt: new Date().toISOString(),
            };
            await tx.productionBatch.create({
                data: {
                    id: batchResult.id,
                    organizationId,
                    batchNumber,
                    outputProductId: output.id,
                    result: batchResult,
                    status: 'approved',
                    note: payload.note?.trim() || null,
                    payload: payload,
                    actorUserId: actor?.userId ?? null,
                    actorName: actor?.name ?? null,
                },
            });
            await this.touchMixerRecipeLastMixed(tx, organizationId, output.id, payload.recipeId);
            return batchResult;
        });
        return result;
    }
    async submitProductionRun(organizationId, payload, actor) {
        const prodWh = await this.advanced.ensureProductionWarehouse(organizationId);
        const previewPayload = {
            ...payload,
            warehouseId: prodWh.id,
        };
        const preview = await this.buildProductionPreview(organizationId, previewPayload);
        if (!preview.ok || preview.unitsProduced <= 0) {
            throw new common_1.BadRequestException(preview.limitedBy || 'Cannot submit production run');
        }
        const output = await this.prisma.product.findFirst({
            where: { id: payload.outputProductId, organizationId, deletedAt: null },
            select: { id: true, name: true, sku: true },
        });
        if (!output)
            throw new common_1.NotFoundException('Finished product not found');
        if (payload.recipeId) {
            const recipe = await this.prisma.mixerRecipe.findFirst({
                where: { id: payload.recipeId, organizationId },
                select: { id: true, outputProductId: true },
            });
            if (!recipe)
                throw new common_1.BadRequestException('Mixer recipe not found');
            if (recipe.outputProductId !== payload.outputProductId) {
                throw new common_1.BadRequestException('Recipe output product does not match this run');
            }
        }
        const batchNumber = await this.allocateProductionBatchNumber(organizationId);
        const id = (0, crypto_1.randomUUID)();
        const createdAt = new Date().toISOString();
        const batchResult = {
            id,
            batchNumber,
            outputProductId: output.id,
            outputProductName: output.name,
            outputSku: output.sku,
            recipeId: payload.recipeId,
            warehouseId: prodWh.id,
            unitsProduced: preview.unitsProduced,
            materialCost: preview.materialCost,
            costPerUnit: preview.costPerUnit,
            inputs: preview.inputs,
            outputs: preview.outputs,
            perUnitRawUsage: preview.perUnitRawUsage,
            note: payload.note?.trim() || undefined,
            status: 'pending',
            createdAt,
        };
        await this.prisma.productionBatch.create({
            data: {
                id,
                organizationId,
                batchNumber,
                outputProductId: output.id,
                result: batchResult,
                status: 'pending',
                payload: previewPayload,
                note: payload.note?.trim() || null,
                actorUserId: actor?.userId ?? null,
                actorName: actor?.name ?? null,
            },
        });
        return batchResult;
    }
    async approveProductionRun(organizationId, batchId, actor) {
        const existing = await this.prisma.productionBatch.findFirst({
            where: { id: batchId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Production batch not found');
        if (existing.status !== 'pending') {
            throw new common_1.BadRequestException('Only pending production runs can be approved');
        }
        if (!existing.payload || typeof existing.payload !== 'object') {
            throw new common_1.BadRequestException('Production run has no saved payload');
        }
        const prodWh = await this.advanced.ensureProductionWarehouse(organizationId);
        const mainWh = await this.advanced.ensureDefaultWarehouse(organizationId);
        const payload = {
            ...existing.payload,
            warehouseId: prodWh.id,
        };
        const preview = await this.buildProductionPreview(organizationId, payload);
        if (!preview.ok || preview.unitsProduced <= 0) {
            throw new common_1.BadRequestException(preview.limitedBy || 'Cannot approve production run');
        }
        const output = await this.prisma.product.findFirst({
            where: { id: existing.outputProductId, organizationId, deletedAt: null },
            select: { id: true, name: true, sku: true },
        });
        if (!output)
            throw new common_1.NotFoundException('Finished product not found');
        const approvedAt = new Date();
        const result = await this.prisma.$transaction(async (tx) => {
            const claimed = await tx.productionBatch.updateMany({
                where: { id: batchId, organizationId, status: 'pending' },
                data: { status: 'approved' },
            });
            if (claimed.count !== 1) {
                throw new common_1.ConflictException('Production run is no longer pending');
            }
            await this.applyProductionStockMoves(tx, organizationId, {
                preview,
                output,
                batchNumber: existing.batchNumber,
                consumeWarehouseId: prodWh.id,
                receiveWarehouseId: mainWh.id,
                actor,
            });
            const batchResult = {
                ...existing.result,
                warehouseId: mainWh.id,
                unitsProduced: preview.unitsProduced,
                materialCost: preview.materialCost,
                costPerUnit: preview.costPerUnit,
                inputs: preview.inputs,
                outputs: preview.outputs,
                perUnitRawUsage: preview.perUnitRawUsage,
                note: existing.note?.trim() || payload.note?.trim() || undefined,
                status: 'approved',
            };
            await tx.productionBatch.update({
                where: { id: batchId },
                data: {
                    result: batchResult,
                    approvedAt,
                    approvedByUserId: actor?.userId ?? null,
                    approvedByName: actor?.name ?? null,
                },
            });
            await this.touchMixerRecipeLastMixed(tx, organizationId, output.id, payload.recipeId);
            return batchResult;
        });
        return result;
    }
    async rejectProductionRun(organizationId, batchId, _actor) {
        const existing = await this.prisma.productionBatch.findFirst({
            where: { id: batchId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Production batch not found');
        if (existing.status !== 'pending') {
            throw new common_1.BadRequestException('Only pending production runs can be rejected');
        }
        const claimed = await this.prisma.productionBatch.updateMany({
            where: { id: batchId, organizationId, status: 'pending' },
            data: { status: 'rejected' },
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException('Production run is no longer pending');
        }
        const batchResult = {
            ...existing.result,
            status: 'rejected',
            note: existing.note?.trim() || undefined,
        };
        await this.prisma.productionBatch.update({
            where: { id: batchId },
            data: { result: batchResult },
        });
        return batchResult;
    }
    async voidProduction(organizationId, batchId, actor) {
        const existing = await this.prisma.productionBatch.findFirst({
            where: { id: batchId, organizationId },
        });
        if (!existing)
            throw new common_1.NotFoundException('Production batch not found');
        if (existing.status === 'pending') {
            throw new common_1.BadRequestException('Approve or reject the pending run before voiding');
        }
        if (existing.status === 'rejected') {
            throw new common_1.BadRequestException('Rejected production runs cannot be voided');
        }
        if (existing.voidedAt) {
            throw new common_1.ConflictException('Production batch is already voided');
        }
        const result = existing.result;
        const warehouseId = result.warehouseId;
        if (!warehouseId) {
            throw new common_1.BadRequestException('This batch has no warehouse on record and cannot be voided safely');
        }
        const now = new Date();
        const claimed = await this.prisma.productionBatch.updateMany({
            where: { id: batchId, organizationId, voidedAt: null },
            data: {
                voidedAt: now,
                voidedByUserId: actor?.userId ?? null,
                voidedByName: actor?.name ?? null,
            },
        });
        if (claimed.count !== 1) {
            throw new common_1.ConflictException('Production batch is already voided');
        }
        try {
            const voided = await this.prisma.$transaction(async (tx) => {
                // Reverse finished goods first (consume output).
                for (const line of result.outputs ?? []) {
                    if (!line.variantId || !line.units)
                        continue;
                    await this.applyVariantDelta(tx, organizationId, {
                        productId: result.outputProductId,
                        variantId: line.variantId,
                        delta: -line.units,
                        reason: 'production_void_output',
                        note: `Void ${result.batchNumber} — reverse ${line.variantLabel} ×${line.units}`,
                        sourceType: 'production_void',
                        sourceId: result.batchNumber,
                        actor,
                        warehouseId,
                    });
                }
                // Restore raw materials.
                for (const input of result.inputs ?? []) {
                    if (!input.productId || !input.variantId || !input.usedUnits)
                        continue;
                    await this.applyVariantDelta(tx, organizationId, {
                        productId: input.productId,
                        variantId: input.variantId,
                        delta: input.usedUnits,
                        reason: 'production_void_restore',
                        note: `Void ${result.batchNumber} — restore ${input.name}`,
                        sourceType: 'production_void',
                        sourceId: result.batchNumber,
                        actor,
                        warehouseId,
                    });
                }
                const nextResult = {
                    ...result,
                    voidedAt: now.toISOString(),
                    voidedByName: actor?.name || undefined,
                };
                await tx.productionBatch.update({
                    where: { id: batchId },
                    data: { result: nextResult },
                });
                return nextResult;
            });
            return voided;
        }
        catch (error) {
            // Roll back claim so the batch can be retried after fixing stock.
            await this.prisma.productionBatch.updateMany({
                where: { id: batchId, organizationId, voidedAt: now },
                data: {
                    voidedAt: null,
                    voidedByUserId: null,
                    voidedByName: null,
                },
            });
            throw error;
        }
    }
    async resolveProductionWarehouseId(organizationId, warehouseId) {
        if (warehouseId) {
            const wh = await this.prisma.warehouse.findFirst({
                where: { id: warehouseId, organizationId, isActive: true },
                select: { id: true },
            });
            if (!wh)
                throw new common_1.BadRequestException('Invalid or inactive warehouse');
            return wh.id;
        }
        const ensured = await this.advanced.ensureDefaultWarehouse(organizationId);
        return ensured.id;
    }
    async pickRawVariantForProduction(organizationId, productId, warehouseId, preferredVariantId) {
        const variants = await this.prisma.productVariant.findMany({
            where: { productId, organizationId },
            select: { id: true, stock: true },
            orderBy: { createdAt: 'asc' },
        });
        if (!variants.length)
            return null;
        const levels = await this.prisma.inventoryStockLevel.findMany({
            where: {
                organizationId,
                warehouseId,
                variantId: { in: variants.map((v) => v.id) },
            },
            select: { variantId: true, quantity: true },
        });
        const qtyByVariant = new Map(levels.map((l) => [l.variantId, l.quantity]));
        if (preferredVariantId && variants.some((v) => v.id === preferredVariantId)) {
            return {
                id: preferredVariantId,
                stock: qtyByVariant.get(preferredVariantId) ?? 0,
            };
        }
        const ranked = variants
            .map((v) => ({ id: v.id, stock: qtyByVariant.get(v.id) ?? 0 }))
            .sort((a, b) => b.stock - a.stock || a.id.localeCompare(b.id));
        return ranked[0] ?? null;
    }
    async buildProductionPreview(organizationId, payload) {
        const empty = {
            unitsProduced: 0,
            materialCost: 0,
            costPerUnit: 0,
            limitedBy: 'Missing product',
            ok: false,
            inputs: [],
            outputs: [],
            perUnitRawUsage: [],
        };
        const output = await this.prisma.product.findFirst({
            where: { id: payload.outputProductId, organizationId, deletedAt: null },
            include: { variants: { select: { id: true, stock: true } } },
        });
        if (!output)
            return empty;
        let warehouseId;
        try {
            warehouseId = await this.resolveProductionWarehouseId(organizationId, payload.warehouseId);
        }
        catch (err) {
            return {
                ...empty,
                limitedBy: err instanceof Error ? err.message : 'Warehouse required',
            };
        }
        const raws = (payload.rawMaterials ?? []).filter((r) => r.name.trim() && r.quantity > 0);
        const lines = (payload.outputs ?? []).filter((o) => o.units > 0);
        if (!raws.length) {
            return { ...empty, limitedBy: 'Add at least one raw material' };
        }
        if (!lines.length) {
            return { ...empty, limitedBy: 'Enter units for at least one variant' };
        }
        if (raws.some((r) => !r.productId?.trim())) {
            return { ...empty, limitedBy: 'Every raw material must be a linked product' };
        }
        for (const line of lines) {
            const ownsVariant = output.variants.some((variant) => variant.id === line.variantId);
            if (!ownsVariant) {
                return { ...empty, limitedBy: `Variant ${line.variantLabel} is invalid for this product` };
            }
        }
        const unitsProduced = lines.reduce((sum, line) => sum + line.units, 0);
        const totalFinishedGrams = lines.reduce((sum, line) => sum + line.units * line.gramsPerUnit, 0);
        const inputs = [];
        for (const raw of raws) {
            const unitCode = raw.uomId ? undefined : raw.unit;
            const product = await this.prisma.product.findFirst({
                where: { id: raw.productId, organizationId, deletedAt: null },
                select: { id: true, name: true, sku: true },
            });
            if (!product) {
                return { ...empty, limitedBy: `Raw material product not found: ${raw.name}` };
            }
            const picked = await this.pickRawVariantForProduction(organizationId, product.id, warehouseId, raw.variantId);
            if (!picked) {
                return { ...empty, limitedBy: `${raw.name.trim()} has no stock variants` };
            }
            let usedUnits;
            try {
                const converted = await this.uom.convertToVariantBase(organizationId, picked.id, raw.quantity, { uomId: raw.uomId, uomCode: unitCode, allowZero: true });
                usedUnits = converted.baseQuantity;
            }
            catch (err) {
                return {
                    ...empty,
                    limitedBy: err instanceof Error
                        ? `${raw.name.trim()}: ${err.message}`
                        : `${raw.name.trim()}: unit conversion failed`,
                };
            }
            if (usedUnits <= 0) {
                return {
                    ...empty,
                    limitedBy: `${raw.name.trim()}: quantity converts to 0 stock units — increase qty or check UOM`,
                };
            }
            if (picked.stock < usedUnits) {
                return {
                    ...empty,
                    limitedBy: `${raw.name.trim()} stock in warehouse (need ${usedUnits}, have ${picked.stock})`,
                    ok: false,
                    inputs: [],
                    outputs: [],
                    perUnitRawUsage: [],
                };
            }
            const qtyForRate = raw.quantity;
            const costPerKg = raw.costPerKg > 0 ? raw.costPerKg : qtyForRate > 0 ? raw.totalCost / qtyForRate : 0;
            const totalCost = raw.totalCost > 0 ? raw.totalCost : Math.round(costPerKg * qtyForRate);
            inputs.push({
                productId: product.id,
                variantId: picked.id,
                name: raw.name.trim() || product.name,
                sku: product.sku,
                quantity: raw.quantity,
                unit: unitCode ?? raw.unit,
                uomId: raw.uomId,
                totalCost: Math.round(totalCost),
                costPerKg: Math.round(costPerKg * 100) / 100,
                usedUnits,
            });
        }
        const materialCost = inputs.reduce((sum, input) => sum + input.totalCost, 0);
        const costPerUnit = unitsProduced > 0 ? Math.round(materialCost / unitsProduced) : 0;
        const perUnitRawUsage = inputs.map((input) => ({
            name: input.name,
            unit: input.unit,
            quantityPerUnit: unitsProduced > 0 ? Math.round((input.quantity / unitsProduced) * 1000) / 1000 : 0,
            costPerUnit: unitsProduced > 0 ? Math.round(input.totalCost / unitsProduced) : 0,
        }));
        const outputs = lines.map((line) => {
            const lineGrams = line.units * line.gramsPerUnit;
            const share = totalFinishedGrams > 0 ? lineGrams / totalFinishedGrams : 0;
            const lineCost = Math.round(materialCost * share);
            const rawUsage = inputs.map((input) => {
                const qtyInInputUnit = input.quantity * share;
                const perOneUnit = line.units > 0 ? qtyInInputUnit / line.units : 0;
                return {
                    name: input.name,
                    unit: input.unit,
                    quantityPerUnit: Math.round(perOneUnit * 1000) / 1000,
                    costPerUnit: line.units > 0 ? Math.round((input.totalCost * share) / line.units) : 0,
                };
            });
            return {
                variantId: line.variantId,
                variantLabel: line.variantLabel,
                gramsPerUnit: line.gramsPerUnit,
                units: line.units,
                cost: lineCost,
                costPerUnit: line.units > 0 ? Math.round(lineCost / line.units) : 0,
                rawUsage,
            };
        });
        return {
            unitsProduced,
            materialCost,
            costPerUnit,
            limitedBy: 'OK',
            ok: true,
            inputs,
            outputs,
            perUnitRawUsage,
        };
    }
    async requireActiveProduct(organizationId, productId) {
        const product = await this.prisma.product.findFirst({
            where: { id: productId, organizationId, deletedAt: null },
            select: { id: true, name: true, sku: true },
        });
        if (!product)
            throw new common_1.BadRequestException('Invalid or deleted product');
        return product;
    }
    async resolveRecipeInputs(organizationId, inputs) {
        if (!inputs.length)
            throw new common_1.BadRequestException('At least one recipe input is required');
        const productIds = [...new Set(inputs.map((input) => input.productId))];
        const products = await this.prisma.product.findMany({
            where: { id: { in: productIds }, organizationId, deletedAt: null },
            select: { id: true, name: true, sku: true },
        });
        const byId = new Map(products.map((product) => [product.id, product]));
        return inputs.map((input) => {
            const product = byId.get(input.productId);
            if (!product) {
                throw new common_1.BadRequestException('A recipe input references an invalid product');
            }
            return {
                productId: product.id,
                productName: product.name,
                sku: product.sku,
                quantity: input.quantity,
                unit: input.unit.trim() || 'pcs',
                uomId: input.uomId,
            };
        });
    }
    toMixerRecipe(row) {
        const inputs = Array.isArray(row.inputs)
            ? row.inputs
            : [];
        const outputs = Array.isArray(row.outputs)
            ? row.outputs
            : undefined;
        return {
            id: row.id,
            name: row.name,
            outputProductId: row.outputProductId,
            outputProductName: row.outputProduct.name,
            outputSku: row.outputProduct.sku,
            outputQty: row.outputQty,
            inputCount: inputs.length,
            inputs,
            ...(outputs?.length ? { outputs } : {}),
            lastMixedAt: row.lastMixedAt?.toISOString(),
            status: row.status,
        };
    }
    mapProductionBatchRow(row) {
        const result = row.result;
        const status = row.status;
        const merged = {
            ...result,
            status: status ?? result.status,
            note: row.note?.trim() || result.note,
        };
        if (row.voidedAt && !merged.voidedAt) {
            merged.voidedAt = row.voidedAt.toISOString();
            merged.voidedByName = row.voidedByName ?? undefined;
            merged.status = 'voided';
        }
        return merged;
    }
    async allocateProductionBatchNumber(organizationId) {
        const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const batchNumber = `PRD-${date}-${(0, crypto_1.randomUUID)().slice(0, 6).toUpperCase()}`;
            const exists = await this.prisma.productionBatch.findFirst({
                where: { organizationId, batchNumber },
                select: { id: true },
            });
            if (!exists)
                return batchNumber;
        }
        throw new common_1.ConflictException('Could not allocate production batch number');
    }
    async applyProductionStockMoves(tx, organizationId, params) {
        const { preview, output, batchNumber, consumeWarehouseId, receiveWarehouseId, actor } = params;
        // Floor consume is warehouse-only when materials were already deducted from MAIN on issue.
        const floorConsume = consumeWarehouseId !== receiveWarehouseId;
        for (const input of preview.inputs) {
            if (!input.productId || !input.variantId || !input.usedUnits) {
                throw new common_1.BadRequestException(`${input.name} must be a linked product with convertible stock units`);
            }
            await this.applyVariantDelta(tx, organizationId, {
                productId: input.productId,
                variantId: input.variantId,
                delta: -input.usedUnits,
                reason: 'production_consume',
                note: `Production — ${input.quantity}${input.unit} ${input.name}`,
                sourceType: 'production',
                sourceId: batchNumber,
                actor,
                warehouseId: consumeWarehouseId,
                skipAggregate: floorConsume,
            });
        }
        for (const line of preview.outputs) {
            await this.applyVariantDelta(tx, organizationId, {
                productId: output.id,
                variantId: line.variantId,
                delta: line.units,
                reason: 'production_output',
                note: `Production ${line.variantLabel} ×${line.units}`,
                unitCost: line.costPerUnit || preview.costPerUnit,
                lotNumber: `PRD-${batchNumber}-${line.variantId.slice(0, 6)}`,
                sourceType: 'production',
                sourceId: batchNumber,
                actor,
                warehouseId: receiveWarehouseId,
            });
            await tx.productVariant.update({
                where: { id: line.variantId },
                data: { costPrice: new client_1.Prisma.Decimal(line.costPerUnit || preview.costPerUnit) },
            });
        }
    }
    async touchMixerRecipeLastMixed(tx, organizationId, outputProductId, recipeId) {
        if (recipeId) {
            await tx.mixerRecipe.updateMany({
                where: { id: recipeId, organizationId },
                data: { lastMixedAt: new Date() },
            });
            return;
        }
        await tx.mixerRecipe.updateMany({
            where: {
                organizationId,
                outputProductId,
                status: 'active',
            },
            data: { lastMixedAt: new Date() },
        });
    }
    toPurchaseReturnListItem(row) {
        const refund = row.refundAmount != null && row.refundAmount !== undefined
            ? (0, inventory_shared_1.toNumber)(row.refundAmount)
            : undefined;
        const fromLines = row.lines.reduce((sum, line) => sum + line.quantity * (0, inventory_shared_1.toNumber)(line.unitCost), 0);
        const settlementRaw = row.refundSettlement?.trim();
        const refundSettlement = settlementRaw === 'payable' ||
            settlementRaw === 'cash' ||
            settlementRaw === 'bank' ||
            settlementRaw === 'bkash' ||
            settlementRaw === 'nagad'
            ? settlementRaw
            : undefined;
        return {
            id: row.id,
            returnNumber: row.returnNumber,
            purchaseNumber: row.purchaseNumber,
            supplierName: row.supplierName,
            itemCount: row.lines.reduce((sum, line) => sum + line.quantity, 0),
            totalAmount: refund ?? fromLines,
            refundAmount: refund,
            refundSettlement,
            status: row.status,
            returnDate: row.returnDate.toISOString().slice(0, 10),
            reason: row.reason ?? undefined,
        };
    }
    toPurchaseReturnDetail(row) {
        const base = this.toPurchaseReturnListItem(row);
        return {
            ...base,
            purchaseId: row.purchaseId ?? undefined,
            completedAt: row.completedAt?.toISOString(),
            createdAt: row.createdAt.toISOString(),
            lines: row.lines.map((line) => {
                const unitCost = (0, inventory_shared_1.toNumber)(line.unitCost);
                return {
                    id: line.id,
                    productId: line.productId,
                    productName: line.product.name,
                    productSku: line.product.sku,
                    variantId: line.variantId,
                    variantLabel: line.variant.label,
                    variantSku: line.variant.sku,
                    quantity: line.quantity,
                    unitCost,
                    lineTotal: line.quantity * unitCost,
                };
            }),
        };
    }
    async applyVariantDelta(tx, organizationId, input) {
        const qty = Math.abs(Math.trunc(input.delta));
        if (qty <= 0)
            return;
        if (input.delta < 0) {
            const writeoffReasons = ['damage', 'expiry', 'theft_loss', 'gift_sample'];
            await this.advanced.consumeStock(tx, organizationId, {
                productId: input.productId,
                variantId: input.variantId,
                quantity: qty,
                warehouseId: input.warehouseId,
                preferFefo: true,
                reason: input.reason,
                note: input.note,
                sourceType: input.sourceType,
                sourceId: input.sourceId,
                actor: input.actor,
                skipAggregate: input.skipAggregate,
                // purchase_return journal is posted once by completePurchaseReturn
                journalKind: writeoffReasons.includes(input.reason) ? 'writeoff' : undefined,
                journalEventKey: input.sourceId
                    ? `writeoff:${input.sourceId}:${input.variantId}`
                    : undefined,
                journalDescription: `Stock write-off (${input.reason})`,
            });
            return;
        }
        await this.advanced.receiveStock(tx, organizationId, {
            productId: input.productId,
            variantId: input.variantId,
            quantity: qty,
            warehouseId: input.warehouseId,
            unitCost: input.unitCost,
            createLot: true,
            lot: {
                lotNumber: input.lotNumber ?? `${input.reason.slice(0, 10)}-${(0, crypto_1.randomUUID)().slice(0, 8)}`,
                expiresAt: input.expiresAt ?? null,
            },
            reason: input.reason,
            note: input.note,
            sourceType: input.sourceType,
            sourceId: input.sourceId,
            actor: input.actor,
            skipAggregate: input.skipAggregate,
        });
    }
    parseDate(value, field) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            throw new common_1.BadRequestException(`${field} must be a valid date`);
        }
        return date;
    }
    toSupplierListItem(supplier) {
        const openPurchases = supplier.purchases.filter((purchase) => purchase.paymentStatus !== 'paid' && purchase.stockStatus !== 'cancelled');
        const balance = openPurchases.reduce((sum, purchase) => sum +
            purchase.lines.reduce((lineSum, line) => lineSum + line.quantity * (0, inventory_shared_1.toNumber)(line.unitCost), 0), 0);
        const linked = supplier.suppliedProductIds ?? [];
        const productIds = new Set(linked);
        for (const purchase of supplier.purchases) {
            for (const line of purchase.lines)
                productIds.add(line.productId);
        }
        return {
            id: supplier.id,
            name: supplier.name,
            contactPerson: supplier.contactPerson ?? undefined,
            phone: supplier.phone,
            email: supplier.email ?? undefined,
            address: supplier.address ?? undefined,
            balance,
            productCount: productIds.size,
            hasPurchases: supplier.purchases.length > 0,
            lastPurchaseAt: supplier.purchases[0]?.purchaseDate.toISOString(),
            status: supplier.status,
            tags: supplier.tags,
            suppliedProductIds: linked,
        };
    }
    toPurchaseDetail(purchase) {
        const base = this.toPurchaseListItem(purchase);
        return {
            ...base,
            receivedAt: purchase.receivedAt?.toISOString(),
            receivedByName: purchase.receivedByName ?? undefined,
            lines: purchase.lines.map((line) => {
                const unitCost = (0, inventory_shared_1.toNumber)(line.unitCost);
                const receivedQuantity = line.receivedQuantity ?? 0;
                return {
                    id: line.id,
                    productId: line.productId,
                    productName: line.product.name,
                    productSku: line.product.sku,
                    variantId: line.variantId,
                    variantLabel: line.variant.label,
                    variantSku: line.variant.sku,
                    quantity: line.quantity,
                    receivedQuantity,
                    remainingQuantity: Math.max(0, line.quantity - receivedQuantity),
                    unitCost,
                    lineTotal: line.quantity * unitCost,
                };
            }),
        };
    }
    toPurchaseListItem(purchase) {
        return {
            id: purchase.id,
            purchaseNumber: purchase.purchaseNumber,
            supplierName: purchase.supplier.name,
            supplierId: purchase.supplierId,
            itemCount: purchase.lines.reduce((sum, line) => sum + line.quantity, 0),
            totalAmount: purchase.lines.reduce((sum, line) => sum + line.quantity * (0, inventory_shared_1.toNumber)(line.unitCost), 0),
            paymentStatus: purchase.paymentStatus,
            stockStatus: purchase.stockStatus,
            purchaseDate: purchase.purchaseDate.toISOString().slice(0, 10),
            dueDate: purchase.dueDate?.toISOString().slice(0, 10),
            notes: purchase.notes ?? undefined,
            attachments: parsePurchaseAttachments(purchase.attachments),
        };
    }
};
exports.InventoryOperationsService = InventoryOperationsService;
exports.InventoryOperationsService = InventoryOperationsService = tslib_1.__decorate([
    (0, common_1.Injectable)(),
    tslib_1.__metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_advanced_service_1.InventoryAdvancedService,
        inventory_uom_service_1.InventoryUomService,
        accounting_service_1.AccountingService,
        notifications_service_1.NotificationsService])
], InventoryOperationsService);
