-- AlterTable
ALTER TABLE "CourierIntegration" ADD COLUMN "webhookTokenHash" TEXT;
ALTER TABLE "CourierIntegration" ADD COLUMN "webhookTokenEnc" TEXT;
ALTER TABLE "CourierIntegration" ADD COLUMN "webhookSecretEnc" TEXT;
ALTER TABLE "CourierIntegration" ADD COLUMN "webhookHandshakeEnc" TEXT;
ALTER TABLE "CourierIntegration" ADD COLUMN "lastWebhookAt" TIMESTAMP(3);
ALTER TABLE "CourierIntegration" ADD COLUMN "lastWebhookError" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CourierIntegration_webhookTokenHash_key" ON "CourierIntegration"("webhookTokenHash");
