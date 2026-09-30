CREATE TABLE "WebsiteIngestLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "websiteStoreId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "externalOrderId" TEXT,
    "externalStatus" TEXT,
    "orderId" TEXT,
    "orderNumber" TEXT,
    "crmStatus" TEXT,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "amount" DOUBLE PRECISION,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteIngestLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WebsiteIngestLog_organizationId_websiteStoreId_createdAt_idx" ON "WebsiteIngestLog"("organizationId", "websiteStoreId", "createdAt");
CREATE INDEX "WebsiteIngestLog_organizationId_createdAt_idx" ON "WebsiteIngestLog"("organizationId", "createdAt");
CREATE INDEX "WebsiteIngestLog_createdAt_idx" ON "WebsiteIngestLog"("createdAt");

ALTER TABLE "WebsiteIngestLog" ADD CONSTRAINT "WebsiteIngestLog_websiteStoreId_fkey" FOREIGN KEY ("websiteStoreId") REFERENCES "WebsiteStore"("id") ON DELETE CASCADE ON UPDATE CASCADE;
