-- Gender, age, and campaign objective for Meta filters.
ALTER TABLE "MetaAdsInsights" ADD COLUMN "gender" TEXT NOT NULL DEFAULT '';
ALTER TABLE "MetaAdsInsights" ADD COLUMN "age" TEXT NOT NULL DEFAULT '';
ALTER TABLE "MetaAdsInsights" ADD COLUMN "objective" TEXT NOT NULL DEFAULT '';

DROP INDEX "MetaAdsInsights_organizationId_level_objectId_date_location_key";

CREATE UNIQUE INDEX "MetaAdsInsights_slice_key"
  ON "MetaAdsInsights"("organizationId", "level", "objectId", "date", "location", "gender", "age");

CREATE INDEX "MetaAdsInsights_organizationId_objective_idx"
  ON "MetaAdsInsights"("organizationId", "objective");
