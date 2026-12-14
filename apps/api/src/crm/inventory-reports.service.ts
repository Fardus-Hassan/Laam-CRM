import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  InventoryReportsQuery,
  InventoryReportsResponse,
  ProductionBatchResult,
  StoreLedgerKind,
  StoreLedgerQuery,
  StoreLedgerResponse,
} from '@laam/types';

import { PrismaService } from '../prisma/prisma.service';
import { toNumber } from './inventory-shared';

function isRmPmCategory(slug?: string | null, label?: string | null): boolean {
  const s = (slug ?? '').trim().toLowerCase();
  const l = (label ?? '').trim().toLowerCase();
  if (
    s === 'raw_material' ||
    s === 'packaging' ||
    s.startsWith('raw_material') ||
    s.startsWith('packaging')
  ) {
    return true;
  }
  return l === 'raw material' || l === 'packaging' || l.includes('raw material');
}

@Injectable()
export class InventoryReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(
    organizationId: string,
    query: InventoryReportsQuery = {},
  ): Promise<InventoryReportsResponse> {
    const period = this.parsePeriod(query);

    const purchaseDateWhere =
      period.from || period.to
        ? {
            ...(period.from ? { gte: period.from } : {}),
            ...(period.to ? { lte: period.to } : {}),
          }
        : undefined;
    const returnDateWhere = purchaseDateWhere;
    const createdAtWhere = purchaseDateWhere;

    const [
      variants,
      pendingPurchases,
      pendingReturns,
      recentPurchases,
      recentReturns,
      recentProduction,
      recentMovements,
      expiringLotRows,
    ] = await Promise.all([
      this.prisma.productVariant.findMany({
        where: {
          organizationId,
          product: { deletedAt: null },
        },
        select: {
          id: true,
          label: true,
          sku: true,
          stock: true,
          reorderLevel: true,
          costPrice: true,
          productId: true,
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              brandId: true,
              brand: { select: { id: true, name: true } },
              categoryId: true,
              category: { select: { id: true, label: true } },
            },
          },
        },
      }),
      this.prisma.inventoryPurchase.count({
        where: {
          organizationId,
          stockStatus: { in: ['pending', 'partial'] },
        },
      }),
      this.prisma.inventoryPurchaseReturn.count({
        where: {
          organizationId,
          status: { in: ['pending', 'approved'] },
        },
      }),
      this.prisma.inventoryPurchase.findMany({
        where: {
          organizationId,
          ...(purchaseDateWhere ? { purchaseDate: purchaseDateWhere } : {}),
        },
        include: {
          supplier: { select: { name: true } },
          lines: { select: { quantity: true, unitCost: true } },
        },
        orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
      this.prisma.inventoryPurchaseReturn.findMany({
        where: {
          organizationId,
          ...(returnDateWhere ? { returnDate: returnDateWhere } : {}),
        },
        include: { lines: { select: { quantity: true, unitCost: true } } },
        orderBy: [{ returnDate: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
      this.prisma.productionBatch.findMany({
        where: {
          organizationId,
          ...(createdAtWhere ? { createdAt: createdAtWhere } : {}),
        },
        include: { outputProduct: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.inventoryStockMovement.findMany({
        where: {
          organizationId,
          ...(createdAtWhere ? { createdAt: createdAtWhere } : {}),
        },
        include: {
          product: { select: { id: true, name: true, sku: true } },
          variant: { select: { label: true, sku: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      this.prisma.inventoryLot.findMany({
        where: {
          organizationId,
          status: 'active',
          quantity: { gt: 0 },
          expiresAt: { not: null, lte: (() => {
            const d = new Date();
            d.setUTCDate(d.getUTCDate() + 60);
            return d;
          })() },
        },
        include: {
          variant: {
            select: {
              sku: true,
              product: { select: { name: true } },
            },
          },
          warehouse: { select: { code: true, name: true } },
        },
        orderBy: { expiresAt: 'asc' },
        take: 20,
      }),
    ]);

    let totalStockUnits = 0;
    let inventoryValuationAtCost = 0;
    let uncostedSkuCount = 0;
    const lowStock: InventoryReportsResponse['lowStock'] = [];
    const categoryMap = new Map<
      string,
      { id?: string; label: string; units: number; valueAtCost: number }
    >();
    const brandMap = new Map<
      string,
      { id?: string; label: string; units: number; valueAtCost: number }
    >();

    for (const variant of variants) {
      const stock = variant.stock;
      const unitCost =
        variant.costPrice == null ? undefined : toNumber(variant.costPrice);
      const stockValue = unitCost == null ? 0 : stock * unitCost;
      totalStockUnits += stock;
      if (unitCost == null) uncostedSkuCount += 1;
      else inventoryValuationAtCost += stockValue;

      if (stock <= variant.reorderLevel) {
        lowStock.push({
          productId: variant.product.id,
          productName: variant.product.name,
          variantId: variant.id,
          sku: variant.sku,
          variantLabel: variant.label,
          stock,
          reorderLevel: variant.reorderLevel,
          status: stock <= 0 ? 'out_of_stock' : 'low_stock',
          unitCost,
          stockValueAtCost: stockValue,
        });
      }

      const categoryKey = variant.product.categoryId ?? 'uncategorized';
      const categoryLabel = variant.product.category?.label ?? 'Uncategorized';
      const category = categoryMap.get(categoryKey) ?? {
        id: variant.product.categoryId ?? undefined,
        label: categoryLabel,
        units: 0,
        valueAtCost: 0,
      };
      category.units += stock;
      category.valueAtCost += stockValue;
      categoryMap.set(categoryKey, category);

      const brandKey = variant.product.brandId ?? 'unbranded';
      const brandLabel = variant.product.brand?.name ?? 'Unbranded';
      const brand = brandMap.get(brandKey) ?? {
        id: variant.product.brandId ?? undefined,
        label: brandLabel,
        units: 0,
        valueAtCost: 0,
      };
      brand.units += stock;
      brand.valueAtCost += stockValue;
      brandMap.set(brandKey, brand);
    }

    lowStock.sort((a, b) => a.stock - b.stock || a.productName.localeCompare(b.productName));

    const sortBreakdown = (
      items: Map<string, { id?: string; label: string; units: number; valueAtCost: number }>,
    ) =>
      [...items.values()]
        .sort((a, b) => b.valueAtCost - a.valueAtCost || b.units - a.units)
        .slice(0, 8);

    return {
      generatedAt: new Date().toISOString(),
      period: {
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
      },
      summary: {
        skuCount: variants.length,
        totalStockUnits,
        inventoryValuationAtCost: Math.round(inventoryValuationAtCost * 100) / 100,
        uncostedSkuCount,
        lowStockCount: lowStock.length,
        pendingPurchases,
        pendingReturns,
      },
      lowStock: lowStock.slice(0, 20),
      recent: {
        purchases: recentPurchases.map((purchase) => ({
          id: purchase.id,
          purchaseNumber: purchase.purchaseNumber,
          supplierName: purchase.supplier.name,
          stockStatus: purchase.stockStatus,
          paymentStatus: purchase.paymentStatus,
          itemCount: purchase.lines.reduce((sum, line) => sum + line.quantity, 0),
          totalAmount: purchase.lines.reduce(
            (sum, line) => sum + line.quantity * toNumber(line.unitCost),
            0,
          ),
          occurredAt: purchase.purchaseDate.toISOString(),
        })),
        returns: recentReturns.map((row) => ({
          id: row.id,
          returnNumber: row.returnNumber,
          supplierName: row.supplierName,
          status: row.status,
          itemCount: row.lines.reduce((sum, line) => sum + line.quantity, 0),
          totalAmount: row.lines.reduce(
            (sum, line) => sum + line.quantity * toNumber(line.unitCost),
            0,
          ),
          occurredAt: row.returnDate.toISOString(),
        })),
        production: recentProduction.map((batch) => {
          const result = batch.result as unknown as ProductionBatchResult | null;
          return {
            id: batch.id,
            batchNumber: batch.batchNumber,
            productId: batch.outputProduct.id,
            productName: batch.outputProduct.name,
            unitsProduced: result?.unitsProduced ?? 0,
            materialCost: result?.materialCost ?? 0,
            occurredAt: batch.createdAt.toISOString(),
          };
        }),
        movements: recentMovements.map((row) => ({
          id: row.id,
          productId: row.product.id,
          productName: row.product.name,
          productSku: row.product.sku,
          variantId: row.variantId,
          variantLabel: row.variant?.label ?? '—',
          variantSku: row.variant?.sku ?? '—',
          delta: row.delta,
          previousStock: row.previousStock,
          newStock: row.newStock,
          reason: row.reason,
          note: row.note ?? undefined,
          actorName: row.actorName ?? undefined,
          occurredAt: row.createdAt.toISOString(),
        })),
      },
      valuationBreakdown: {
        categories: sortBreakdown(categoryMap),
        brands: sortBreakdown(brandMap),
      },
      expiringLots: (() => {
        const now = Date.now();
        return expiringLotRows.map((row) => ({
          id: row.id,
          lotNumber: row.lotNumber,
          productName: row.variant.product.name,
          variantSku: row.variant.sku,
          quantity: row.quantity,
          expiresAt: row.expiresAt?.toISOString(),
          daysToExpiry: row.expiresAt
            ? Math.ceil((row.expiresAt.getTime() - now) / (24 * 60 * 60 * 1000))
            : undefined,
          warehouseName: row.warehouse
            ? `${row.warehouse.code} · ${row.warehouse.name}`
            : undefined,
        }));
      })(),
    };
  }

  /**
   * Daily Store / FG Store ledger for the org default warehouse view.
   * Opening = closing − today's net; buckets by movement reason.
   */
  async getStoreLedger(
    organizationId: string,
    query: StoreLedgerQuery = { kind: 'rm_pm' },
  ): Promise<StoreLedgerResponse> {
    const kind: StoreLedgerKind = query.kind ?? 'rm_pm';
    const dateStr =
      query.date?.trim() || new Date().toISOString().slice(0, 10);
    const dayStart = this.parseDayStart(dateStr, 'date');
    const dayEnd = this.parseDayEnd(dateStr, 'date');

    // Closing qty = MAIN warehouse (FG Store / RM·PM Store), not production floor.
    let mainWh = await this.prisma.warehouse.findFirst({
      where: { organizationId, isDefault: true },
      select: { id: true },
    });
    if (!mainWh) {
      try {
        mainWh = await this.prisma.warehouse.create({
          data: {
            organizationId,
            code: 'MAIN',
            name: 'Main warehouse',
            isDefault: true,
            isActive: true,
          },
          select: { id: true },
        });
      } catch {
        mainWh = await this.prisma.warehouse.findFirstOrThrow({
          where: { organizationId, isDefault: true },
          select: { id: true },
        });
      }
    }
    const mainWarehouseId = mainWh.id;

    const variants = await this.prisma.productVariant.findMany({
      where: {
        organizationId,
        product: { deletedAt: null },
      },
      select: {
        id: true,
        label: true,
        sku: true,
        stock: true,
        costPrice: true,
        productId: true,
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            category: { select: { slug: true, label: true } },
          },
        },
      },
      orderBy: [{ product: { name: 'asc' } }, { label: 'asc' }],
    });

    const filtered = variants.filter((v) => {
      const isRmPm = isRmPmCategory(
        v.product.category?.slug,
        v.product.category?.label,
      );
      return kind === 'rm_pm' ? isRmPm : !isRmPm;
    });

    const variantIds = filtered.map((v) => v.id);
    const [movements, lots, levels] =
      variantIds.length === 0
        ? [[], [], []]
        : await Promise.all([
            this.prisma.inventoryStockMovement.findMany({
              where: {
                organizationId,
                warehouseId: mainWarehouseId,
                variantId: { in: variantIds },
                createdAt: { gte: dayStart, lte: dayEnd },
              },
              select: {
                variantId: true,
                delta: true,
                reason: true,
                unitCost: true,
              },
            }),
            this.prisma.inventoryLot.findMany({
              where: {
                organizationId,
                warehouseId: mainWarehouseId,
                variantId: { in: variantIds },
              },
              orderBy: { receivedAt: 'desc' },
              select: {
                variantId: true,
                unitCost: true,
                receivedAt: true,
              },
            }),
            this.prisma.inventoryStockLevel.findMany({
              where: {
                organizationId,
                warehouseId: mainWarehouseId,
                variantId: { in: variantIds },
              },
              select: { variantId: true, quantity: true },
            }),
          ]);

    const closingByVariant = new Map(
      levels.map((level) => [level.variantId, Math.max(0, level.quantity)]),
    );

    type Acc = {
      purchaseIn: number;
      purchaseCostValue: number;
      purchaseCostQty: number;
      productionIn: number;
      issueOut: number;
      courierOut: number;
      returnIn: number;
      otherIn: number;
      otherOut: number;
      net: number;
    };
    const byVariant = new Map<string, Acc>();
    const emptyAcc = (): Acc => ({
      purchaseIn: 0,
      purchaseCostValue: 0,
      purchaseCostQty: 0,
      productionIn: 0,
      issueOut: 0,
      courierOut: 0,
      returnIn: 0,
      otherIn: 0,
      otherOut: 0,
      net: 0,
    });

    for (const m of movements) {
      const acc = byVariant.get(m.variantId) ?? emptyAcc();
      acc.net += m.delta;
      const reason = m.reason;
      if (m.delta > 0) {
        if (reason === 'purchase_received') {
          acc.purchaseIn += m.delta;
          if (m.unitCost != null) {
            acc.purchaseCostValue += m.delta * toNumber(m.unitCost);
            acc.purchaseCostQty += m.delta;
          }
        } else if (reason === 'production_output' || reason === 'production_void_restore')
          acc.productionIn += m.delta;
        else if (reason === 'order_restock') acc.returnIn += m.delta;
        else acc.otherIn += m.delta;
      } else if (m.delta < 0) {
        const abs = Math.abs(m.delta);
        if (reason === 'production_consume' || reason === 'production_void_output')
          acc.issueOut += abs;
        else if (reason === 'order_sale') acc.courierOut += abs;
        else acc.otherOut += abs;
      }
      byVariant.set(m.variantId, acc);
    }

    const lastLotByVariant = new Map<
      string,
      { unitCost?: number; receivedAt: Date }
    >();
    for (const lot of lots) {
      if (lastLotByVariant.has(lot.variantId)) continue;
      lastLotByVariant.set(lot.variantId, {
        unitCost: lot.unitCost == null ? undefined : toNumber(lot.unitCost),
        receivedAt: lot.receivedAt,
      });
    }

    const items = filtered.map((v) => {
      const acc = byVariant.get(v.id) ?? emptyAcc();
      const closing = closingByVariant.get(v.id) ?? 0;
      const opening = closing - acc.net;
      const purchaseUnitCost =
        acc.purchaseCostQty > 0
          ? Math.round((acc.purchaseCostValue / acc.purchaseCostQty) * 100) / 100
          : undefined;
      const lastLot = lastLotByVariant.get(v.id);
      const lastUnitCost =
        lastLot?.unitCost ??
        (v.costPrice == null ? undefined : toNumber(v.costPrice));
      return {
        productId: v.product.id,
        productName: v.product.name,
        productSku: v.product.sku,
        variantId: v.id,
        variantLabel: v.label,
        variantSku: v.sku,
        categorySlug: v.product.category?.slug,
        categoryLabel: v.product.category?.label,
        opening,
        purchaseIn: acc.purchaseIn,
        productionIn: acc.productionIn,
        issueOut: acc.issueOut,
        courierOut: acc.courierOut,
        returnIn: acc.returnIn,
        otherIn: acc.otherIn,
        otherOut: acc.otherOut,
        closing,
        purchaseUnitCost,
        lastUnitCost,
        lastPurchaseAt: lastLot?.receivedAt.toISOString(),
      };
    });

    const sum = (key: keyof (typeof items)[number]) =>
      items.reduce((s, row) => s + (row[key] as number), 0);

    return {
      date: dateStr,
      kind,
      generatedAt: new Date().toISOString(),
      summary: {
        skuCount: items.length,
        openingTotal: sum('opening'),
        purchaseInTotal: sum('purchaseIn'),
        productionInTotal: sum('productionIn'),
        issueOutTotal: sum('issueOut'),
        courierOutTotal: sum('courierOut'),
        returnInTotal: sum('returnIn'),
        closingTotal: sum('closing'),
      },
      items,
    };
  }

  private parsePeriod(query: InventoryReportsQuery): {
    from?: Date;
    to?: Date;
  } {
    const dateFrom = query.dateFrom?.trim();
    const dateTo = query.dateTo?.trim();
    if (!dateFrom && !dateTo) return {};

    const from = dateFrom ? this.parseDayStart(dateFrom, 'dateFrom') : undefined;
    const to = dateTo ? this.parseDayEnd(dateTo, 'dateTo') : undefined;
    if (from && to && from > to) {
      throw new BadRequestException('dateFrom must be on or before dateTo');
    }
    return { from, to };
  }

  private parseDayStart(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Invalid ${field}`);
    }
    return date;
  }

  private parseDayEnd(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const date = new Date(`${value}T23:59:59.999Z`);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Invalid ${field}`);
    }
    return date;
  }
}
