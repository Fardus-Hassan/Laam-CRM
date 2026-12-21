-- Bizmation product/variant → Laam catalog mapping
ALTER TABLE "BizmationImportConfig"
ADD COLUMN IF NOT EXISTS "productMap" JSONB NOT NULL DEFAULT '{}';
