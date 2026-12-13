import 'reflect-metadata';

import { InventoryOperationsService } from './inventory-operations.service';

const ORG = 'org-1';

function createMocks() {
  const tx = {
    productionBatch: {
      update: jest.fn(),
    },
    inventoryPurchase: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    inventoryPurchaseLine: {
      update: jest.fn(),
      findMany: jest.fn(),
    },
    productVariant: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    inventoryStockMovement: {
      create: jest.fn(),
    },
    inventoryLot: {
      create: jest.fn(async (args) => ({ id: 'lot-1', ...args.data })),
    },
    inventoryStockLevel: {
      upsert: jest.fn(),
    },
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(async () => [{ quantity: 5, receivedQuantity: 5 }]),
  };
  const prisma = {
    inventorySupplier: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    inventoryPurchase: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
    },
    productVariant: {
      findMany: jest.fn(),
    },
    inventoryStockMovement: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    inventoryPurchaseReturn: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
    productionBatch: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const catalog = {
    adjustStock: jest.fn(),
  };
  const advanced = {
    ensureDefaultWarehouse: jest.fn(async () => ({ id: 'wh-main' })),
    postInventoryJournal: jest.fn(),
    applyWarehouseDelta: jest.fn(),
    consumeStock: jest.fn(),
    receiveStock: jest.fn(),
  };
  const uom = {
    convertToVariantBase: jest.fn(async (_org, _variantId, quantity) => ({
      baseQuantity: Math.round(quantity),
      uomCode: 'pcs',
      baseUomCode: 'pcs',
    })),
  };
  const notifications = {
    notifySafe: jest.fn(),
    create: jest.fn(async () => undefined),
  };
  return { prisma, catalog, advanced, uom, tx, notifications };
}

describe('InventoryOperationsService', () => {
  const { prisma, catalog, advanced, uom, tx, notifications } = createMocks();
  const service = new InventoryOperationsService(
    prisma as never,
    catalog as never,
    advanced as never,
    uom as never,
    { postPurchasePayment: jest.fn(), postOrderCollection: jest.fn() } as never,
    notifications as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('maps manual stock movements to adjustment history', async () => {
    prisma.inventoryStockMovement.count.mockResolvedValue(1);
    prisma.inventoryStockMovement.findMany.mockResolvedValue([
      {
        id: 'movement-1',
        productId: 'product-1',
        product: { name: 'Honey', sku: 'HNY-1' },
        previousStock: 10,
        delta: -2,
        newStock: 8,
        reason: 'damage',
        note: 'Broken jar',
        actorName: 'Admin',
        createdAt: new Date('2026-07-19T00:00:00.000Z'),
      },
    ]);

    const result = await service.listAdjustments(ORG);

    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      productName: 'Honey',
      sku: 'HNY-1',
      reason: 'damage',
      adjustedBy: 'Admin',
    });
  });

  it('queues stock adjustment for purchase approval instead of posting immediately', async () => {
    prisma.product = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'product-1',
        name: 'Honey',
        sku: 'HNY-1',
        category: { slug: 'honey', label: 'Honey' },
      }),
    };
    prisma.productVariant = {
      ...prisma.productVariant,
      findFirst: jest.fn().mockResolvedValue({ id: 'variant-1', label: '1kg', stock: 10 }),
    };
    prisma.stockAdjustmentRequest = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({
        id: 'req-1',
        requestNumber: 'ADJ-20260313-AAAAAA',
        status: 'pending',
        productId: 'product-1',
        variantId: 'variant-1',
        delta: 3,
        reason: 'count_correction',
        note: 'Cycle count',
        createdByName: 'Admin',
        createdAt: new Date('2026-03-13T00:00:00.000Z'),
        approvedAt: null,
        approvedByName: null,
        rejectedAt: null,
        rejectedByName: null,
        product: {
          id: 'product-1',
          name: 'Honey',
          sku: 'HNY-1',
          category: { slug: 'honey', label: 'Honey' },
        },
        variant: { id: 'variant-1', label: '1kg', stock: 10 },
      }),
    };

    const result = await service.createAdjustment(
      ORG,
      {
        productId: 'product-1',
        variantId: 'variant-1',
        delta: 3,
        reason: 'count_correction',
        note: 'Cycle count',
      },
      { userId: 'user-1', name: 'Admin' },
    );

    expect(catalog.adjustStock).not.toHaveBeenCalled();
    expect(prisma.stockAdjustmentRequest.create).toHaveBeenCalled();
    expect(notifications.notifySafe).toHaveBeenCalled();
    expect(result).toMatchObject({
      status: 'pending',
      delta: 3,
      catalogKind: 'fg',
    });
  });

  it('receives a purchase once and writes its stock movement', async () => {
    const purchase = {
      id: 'purchase-1',
      organizationId: ORG,
      purchaseNumber: 'PO-1',
      stockStatus: 'pending',
      lines: [
        {
          id: 'line-1',
          productId: 'product-1',
          variantId: 'variant-1',
          quantity: 5,
          receivedQuantity: 0,
          unitCost: 100,
        },
      ],
    };
    tx.inventoryPurchase.findFirst.mockResolvedValue(purchase);
    tx.inventoryPurchase.updateMany.mockResolvedValue({ count: 1 });
    tx.productVariant.findFirst.mockResolvedValue({ id: 'variant-1', stock: 10 });
    prisma.inventoryPurchase.findFirst.mockResolvedValue({
      ...purchase,
      supplierId: 'supplier-1',
      supplier: { name: 'Supplier' },
      paymentStatus: 'unpaid',
      stockStatus: 'received',
      purchaseDate: new Date('2026-07-19T00:00:00.000Z'),
      dueDate: null,
      notes: null,
    });

    const result = await service.receivePurchase(ORG, 'purchase-1', {}, {
      userId: 'user-1',
      name: 'Admin',
    });

    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(advanced.applyWarehouseDelta).toHaveBeenCalledWith(
      tx,
      ORG,
      expect.objectContaining({
        warehouseId: 'wh-main',
        variantId: 'variant-1',
        delta: 5,
        reason: 'purchase_received',
      }),
    );
    expect(advanced.postInventoryJournal).toHaveBeenCalled();
    expect(result.stockStatus).toBe('received');
  });

  it('voids production by consuming outputs then restoring inputs', async () => {
    prisma.productionBatch.findFirst.mockResolvedValue({
      id: 'batch_1',
      organizationId: ORG,
      voidedAt: null,
      result: {
        id: 'batch_1',
        batchNumber: 'PRD-2401',
        outputProductId: 'prod_fg',
        outputProductName: 'Honey',
        outputSku: 'H1',
        warehouseId: 'wh-main',
        unitsProduced: 10,
        materialCost: 100,
        costPerUnit: 10,
        inputs: [
          {
            productId: 'prod_raw',
            variantId: 'var_raw',
            name: 'Raw',
            quantity: 5,
            unit: 'kg',
            totalCost: 100,
            costPerKg: 20,
            usedUnits: 5,
          },
        ],
        outputs: [
          {
            variantId: 'var_fg',
            variantLabel: '1kg',
            gramsPerUnit: 1000,
            units: 10,
            cost: 100,
            costPerUnit: 10,
            rawUsage: [],
          },
        ],
        perUnitRawUsage: [],
        createdAt: new Date().toISOString(),
      },
    });
    prisma.productionBatch.updateMany.mockResolvedValue({ count: 1 });
    tx.productionBatch.update.mockResolvedValue({});
    advanced.consumeStock.mockResolvedValue({});
    advanced.receiveStock.mockResolvedValue({});

    const result = await service.voidProduction(ORG, 'batch_1', {
      userId: 'user-1',
      name: 'Admin',
    });

    expect(result.voidedAt).toBeTruthy();
    expect(advanced.consumeStock).toHaveBeenCalledWith(
      tx,
      ORG,
      expect.objectContaining({
        variantId: 'var_fg',
        quantity: 10,
        reason: 'production_void_output',
      }),
    );
    expect(advanced.receiveStock).toHaveBeenCalledWith(
      tx,
      ORG,
      expect.objectContaining({
        variantId: 'var_raw',
        quantity: 5,
        reason: 'production_void_restore',
      }),
    );
  });

  it('rejects void when batch already voided', async () => {
    prisma.productionBatch.findFirst.mockResolvedValue({
      id: 'batch_1',
      voidedAt: new Date(),
      result: { warehouseId: 'wh-main' },
    });

    await expect(service.voidProduction(ORG, 'batch_1')).rejects.toThrow(
      /already voided/i,
    );
  });
});
