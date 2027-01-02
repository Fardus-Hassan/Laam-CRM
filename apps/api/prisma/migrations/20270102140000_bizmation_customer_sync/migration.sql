-- Sync Bizmation customer tags and status onto existing CRM customers.

CREATE TABLE "BizmationCustomerSyncJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "cursor" TEXT NOT NULL DEFAULT '',
    "total" INTEGER NOT NULL DEFAULT 0,
    "processed" INTEGER NOT NULL DEFAULT 0,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "unchangedCount" INTEGER NOT NULL DEFAULT 0,
    "notFoundCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "BizmationCustomerSyncJob_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BizmationCustomerSyncJob_organizationId_createdAt_idx" ON "BizmationCustomerSyncJob"("organizationId", "createdAt");
CREATE INDEX "BizmationCustomerSyncJob_status_updatedAt_idx" ON "BizmationCustomerSyncJob"("status", "updatedAt");

ALTER TABLE "BizmationCustomerSyncJob" ADD CONSTRAINT "BizmationCustomerSyncJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
