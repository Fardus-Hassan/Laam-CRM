-- Per-member on/off within assigned routing teams (empty = all eligible).
ALTER TABLE "OrgRoutingConfig" ADD COLUMN IF NOT EXISTS "orderDisabledUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "OrgRoutingConfig" ADD COLUMN IF NOT EXISTS "courierDisabledUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
