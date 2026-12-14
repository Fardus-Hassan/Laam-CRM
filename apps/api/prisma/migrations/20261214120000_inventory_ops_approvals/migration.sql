-- Inventory ops (inventory done): columns + StockAdjustmentRequest that were in
-- schema.prisma without a migration — caused 500s on suppliers/purchase/mixer/etc.

-- Supplier ↔ RM/PM product links
ALTER TABLE "InventorySupplier"
  ADD COLUMN IF NOT EXISTS "suppliedProductIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Purchase invoice files + creator (approval notify)
ALTER TABLE "InventoryPurchase"
  ADD COLUMN IF NOT EXISTS "attachments" JSONB NOT NULL DEFAULT '[]'::JSONB;
ALTER TABLE "InventoryPurchase"
  ADD COLUMN IF NOT EXISTS "createdByUserId" TEXT;
ALTER TABLE "InventoryPurchase"
  ADD COLUMN IF NOT EXISTS "createdByName" TEXT;
CREATE INDEX IF NOT EXISTS "InventoryPurchase_createdByUserId_idx"
  ON "InventoryPurchase"("createdByUserId");

-- Purchase return refund on approval
ALTER TABLE "InventoryPurchaseReturn"
  ADD COLUMN IF NOT EXISTS "refundAmount" DECIMAL(14,2);
ALTER TABLE "InventoryPurchaseReturn"
  ADD COLUMN IF NOT EXISTS "refundSettlement" TEXT;

-- Mixer multi-output recipes
ALTER TABLE "MixerRecipe"
  ADD COLUMN IF NOT EXISTS "outputs" JSONB;

-- Production batch approval workflow
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "payload" JSONB;
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "note" TEXT;
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "approvedByUserId" TEXT;
ALTER TABLE "ProductionBatch"
  ADD COLUMN IF NOT EXISTS "approvedByName" TEXT;
CREATE INDEX IF NOT EXISTS "ProductionBatch_organizationId_status_idx"
  ON "ProductionBatch"("organizationId", "status");

-- Stock adjustment requests (approve on Purchase Approval)
CREATE TABLE IF NOT EXISTS "StockAdjustmentRequest" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "createdByUserId" TEXT,
    "createdByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedByUserId" TEXT,
    "approvedByName" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectedByUserId" TEXT,
    "rejectedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockAdjustmentRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StockAdjustmentRequest_organizationId_requestNumber_key"
  ON "StockAdjustmentRequest"("organizationId", "requestNumber");
CREATE INDEX IF NOT EXISTS "StockAdjustmentRequest_organizationId_status_idx"
  ON "StockAdjustmentRequest"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "StockAdjustmentRequest_organizationId_createdAt_idx"
  ON "StockAdjustmentRequest"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "StockAdjustmentRequest_productId_idx"
  ON "StockAdjustmentRequest"("productId");
CREATE INDEX IF NOT EXISTS "StockAdjustmentRequest_variantId_idx"
  ON "StockAdjustmentRequest"("variantId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustmentRequest_organizationId_fkey'
  ) THEN
    ALTER TABLE "StockAdjustmentRequest"
      ADD CONSTRAINT "StockAdjustmentRequest_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustmentRequest_productId_fkey'
  ) THEN
    ALTER TABLE "StockAdjustmentRequest"
      ADD CONSTRAINT "StockAdjustmentRequest_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "Product"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustmentRequest_variantId_fkey'
  ) THEN
    ALTER TABLE "StockAdjustmentRequest"
      ADD CONSTRAINT "StockAdjustmentRequest_variantId_fkey"
      FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
