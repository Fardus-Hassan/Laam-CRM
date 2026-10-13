-- CreateTable
CREATE TABLE "GoogleAdsSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "customerIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "loginCustomerId" TEXT,
    "clientId" TEXT,
    "clientSecretEnc" TEXT,
    "developerTokenEnc" TEXT,
    "refreshTokenEnc" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "accountNames" JSONB,
    "lastTestedAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoogleAdsSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoogleAdsInsights" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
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

    CONSTRAINT "GoogleAdsInsights_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GoogleAdsSettings_organizationId_key" ON "GoogleAdsSettings"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "GoogleAdsInsights_slice_key" ON "GoogleAdsInsights"("organizationId", "level", "objectId", "date");

-- CreateIndex
CREATE INDEX "GoogleAdsInsights_organizationId_level_date_idx" ON "GoogleAdsInsights"("organizationId", "level", "date");

-- CreateIndex
CREATE INDEX "GoogleAdsInsights_organizationId_customerId_date_idx" ON "GoogleAdsInsights"("organizationId", "customerId", "date");

-- CreateIndex
CREATE INDEX "GoogleAdsInsights_organizationId_objective_idx" ON "GoogleAdsInsights"("organizationId", "objective");

-- AddForeignKey
ALTER TABLE "GoogleAdsSettings" ADD CONSTRAINT "GoogleAdsSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleAdsInsights" ADD CONSTRAINT "GoogleAdsInsights_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
