ALTER TABLE "MetaAdsInsights" ADD COLUMN "location" TEXT NOT NULL DEFAULT '';
ALTER TABLE "MetaAdsInsights" ADD COLUMN "dailyBudget" DECIMAL(14,2);

DROP INDEX "MetaAdsInsights_organizationId_level_objectId_date_key";

CREATE UNIQUE INDEX "MetaAdsInsights_organizationId_level_objectId_date_location_key"
  ON "MetaAdsInsights"("organizationId", "level", "objectId", "date", "location");

CREATE INDEX "MetaAdsInsights_organizationId_level_location_idx"
  ON "MetaAdsInsights"("organizationId", "level", "location");
