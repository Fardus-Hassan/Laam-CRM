-- CreateTable
CREATE TABLE "TikTokAdsSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "advertiserIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accessTokenEnc" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "accountNames" JSONB,
    "lastTestedAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TikTokAdsSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TikTokAdsInsight" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "advertiserId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "objectName" TEXT NOT NULL,
    "campaignId" TEXT,
    "campaignName" TEXT,
    "adgroupId" TEXT,
    "adgroupName" TEXT,
    "status" TEXT,
    "objective" TEXT NOT NULL DEFAULT '',
    "dailyBudget" DECIMAL(14,2),
    "date" TEXT NOT NULL,
    "spend" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "reach" INTEGER NOT NULL DEFAULT 0,
    "purchases" INTEGER NOT NULL DEFAULT 0,
    "purchaseValue" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "TikTokAdsInsight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TikTokAdsSettings_organizationId_key" ON "TikTokAdsSettings"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "TikTokAdsInsights_slice_key" ON "TikTokAdsInsight"("organizationId", "level", "objectId", "date");

-- CreateIndex
CREATE INDEX "TikTokAdsInsight_organizationId_level_date_idx" ON "TikTokAdsInsight"("organizationId", "level", "date");

-- CreateIndex
CREATE INDEX "TikTokAdsInsight_organizationId_advertiserId_date_idx" ON "TikTokAdsInsight"("organizationId", "advertiserId", "date");

-- CreateIndex
CREATE INDEX "TikTokAdsInsight_organizationId_objective_idx" ON "TikTokAdsInsight"("organizationId", "objective");

-- AddForeignKey
ALTER TABLE "TikTokAdsSettings" ADD CONSTRAINT "TikTokAdsSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TikTokAdsInsight" ADD CONSTRAINT "TikTokAdsInsight_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
