-- Bizmation range import: credentials/mapping, jobs, staged raw orders.

CREATE TABLE "BizmationImportConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "credentialsEnc" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'manual',
    "fieldMap" JSONB NOT NULL DEFAULT '{}',
    "statusMap" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BizmationImportConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BizmationImportConfig_organizationId_key" ON "BizmationImportConfig"("organizationId");

ALTER TABLE "BizmationImportConfig" ADD CONSTRAINT "BizmationImportConfig_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BizmationImportJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fromId" INTEGER NOT NULL,
    "toId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "nextId" INTEGER NOT NULL,
    "fetchedCount" INTEGER NOT NULL DEFAULT 0,
    "missingCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "missingIds" JSONB NOT NULL DEFAULT '[]',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "BizmationImportJob_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BizmationImportJob_organizationId_createdAt_idx" ON "BizmationImportJob"("organizationId", "createdAt");
CREATE INDEX "BizmationImportJob_status_updatedAt_idx" ON "BizmationImportJob"("status", "updatedAt");

ALTER TABLE "BizmationImportJob" ADD CONSTRAINT "BizmationImportJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BizmationStagedOrder" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "bizOrderId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'staged',
    "payload" JSONB NOT NULL,
    "preview" JSONB,
    "error" TEXT,
    "crmOrderId" TEXT,
    "crmCustomerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BizmationStagedOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BizmationStagedOrder_organizationId_bizOrderId_key" ON "BizmationStagedOrder"("organizationId", "bizOrderId");
CREATE INDEX "BizmationStagedOrder_organizationId_jobId_status_idx" ON "BizmationStagedOrder"("organizationId", "jobId", "status");
CREATE INDEX "BizmationStagedOrder_jobId_bizOrderId_idx" ON "BizmationStagedOrder"("jobId", "bizOrderId");

ALTER TABLE "BizmationStagedOrder" ADD CONSTRAINT "BizmationStagedOrder_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BizmationStagedOrder" ADD CONSTRAINT "BizmationStagedOrder_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "BizmationImportJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
