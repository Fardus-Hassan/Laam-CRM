ALTER TABLE "CourierStatusMap" ADD COLUMN "displayMode" TEXT NOT NULL DEFAULT 'filter_only';
ALTER TABLE "CourierStatusMap" ADD COLUMN "parentSlug" TEXT;
ALTER TABLE "CourierStatusMap" ADD COLUMN "showInSidebar" BOOLEAN;
ALTER TABLE "CourierStatusMap" ADD COLUMN "showInNestedTabs" BOOLEAN;
