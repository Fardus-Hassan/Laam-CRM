-- CreateTable
CREATE TABLE "ClickToCallIntegration" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "credentialsEnc" TEXT,
    "lastCalledAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClickToCallIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallAttempt" (
    "id" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT,
    "phoneNumber" TEXT NOT NULL,
    "agentEmail" TEXT NOT NULL,
    "agentUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'dialing',
    "providerRaw" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CallAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClickToCallIntegration_organizationId_key" ON "ClickToCallIntegration"("organizationId");

-- CreateIndex
CREATE INDEX "ClickToCallIntegration_organizationId_enabled_idx" ON "ClickToCallIntegration"("organizationId", "enabled");

-- CreateIndex
CREATE INDEX "CallAttempt_organizationId_createdAt_idx" ON "CallAttempt"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "CallAttempt_organizationId_orderId_idx" ON "CallAttempt"("organizationId", "orderId");

-- AddForeignKey
ALTER TABLE "ClickToCallIntegration" ADD CONSTRAINT "ClickToCallIntegration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CallAttempt" ADD CONSTRAINT "CallAttempt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
