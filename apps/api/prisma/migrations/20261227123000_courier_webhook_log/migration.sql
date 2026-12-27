-- CreateTable
CREATE TABLE "CourierWebhookLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "event" TEXT,
    "consignmentId" TEXT,
    "merchantOrderId" TEXT,
    "orderId" TEXT,
    "orderNumber" TEXT,
    "result" TEXT NOT NULL,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierWebhookLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourierWebhookLog_organizationId_provider_createdAt_idx" ON "CourierWebhookLog"("organizationId", "provider", "createdAt");

-- CreateIndex
CREATE INDEX "CourierWebhookLog_createdAt_idx" ON "CourierWebhookLog"("createdAt");
