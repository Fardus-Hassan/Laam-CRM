CREATE TABLE "MetaAdsSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "adAccountIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accessTokenEnc" TEXT,
    "pixelId" TEXT,
    "capiTokenEnc" TEXT,
    "saleBasis" TEXT NOT NULL DEFAULT 'delivered',
    "accountNames" JSONB,
    "lastTestedAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetaAdsSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MetaAdsSettings_organizationId_key" ON "MetaAdsSettings"("organizationId");

ALTER TABLE "MetaAdsSettings" ADD CONSTRAINT "MetaAdsSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MetaAdsInsights" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "adAccountId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "objectName" TEXT NOT NULL,
    "campaignId" TEXT,
    "campaignName" TEXT,
    "adsetId" TEXT,
    "adsetName" TEXT,
    "status" TEXT,
    "date" TEXT NOT NULL,
    "spend" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "purchases" INTEGER NOT NULL DEFAULT 0,
    "purchaseValue" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "MetaAdsInsights_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MetaAdsInsights_organizationId_level_objectId_date_key" ON "MetaAdsInsights"("organizationId", "level", "objectId", "date");
CREATE INDEX "MetaAdsInsights_organizationId_level_date_idx" ON "MetaAdsInsights"("organizationId", "level", "date");
CREATE INDEX "MetaAdsInsights_organizationId_adAccountId_date_idx" ON "MetaAdsInsights"("organizationId", "adAccountId", "date");

ALTER TABLE "MetaAdsInsights" ADD CONSTRAINT "MetaAdsInsights_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
