-- Delayed SMS: one text per order, N days after it enters a chosen status.
CREATE TABLE IF NOT EXISTS "SmsFollowupConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "sendHour" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SmsFollowupConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SmsFollowupConfig_organizationId_key" ON "SmsFollowupConfig"("organizationId");

ALTER TABLE "SmsFollowupConfig" DROP CONSTRAINT IF EXISTS "SmsFollowupConfig_organizationId_fkey";
ALTER TABLE "SmsFollowupConfig"
  ADD CONSTRAINT "SmsFollowupConfig_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "SmsFollowupRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "statusSlug" TEXT NOT NULL,
    "daysAfter" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SmsFollowupRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SmsFollowupRule_organizationId_enabled_idx" ON "SmsFollowupRule"("organizationId", "enabled");
CREATE INDEX IF NOT EXISTS "SmsFollowupRule_configId_idx" ON "SmsFollowupRule"("configId");

ALTER TABLE "SmsFollowupRule" DROP CONSTRAINT IF EXISTS "SmsFollowupRule_configId_fkey";
ALTER TABLE "SmsFollowupRule"
  ADD CONSTRAINT "SmsFollowupRule_configId_fkey"
  FOREIGN KEY ("configId") REFERENCES "SmsFollowupConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "SmsFollowupSend" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ruleId" TEXT,
    "statusSlug" TEXT NOT NULL,
    "daysAfter" INTEGER NOT NULL,
    "orderId" TEXT NOT NULL,
    "statusEnteredAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SmsFollowupSend_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SmsFollowupSend" ADD COLUMN IF NOT EXISTS "statusSlug" TEXT;
ALTER TABLE "SmsFollowupSend" ADD COLUMN IF NOT EXISTS "daysAfter" INTEGER;
ALTER TABLE "SmsFollowupSend" ALTER COLUMN "ruleId" DROP NOT NULL;
ALTER TABLE "SmsFollowupSend" ALTER COLUMN "statusSlug" SET NOT NULL;
ALTER TABLE "SmsFollowupSend" ALTER COLUMN "daysAfter" SET NOT NULL;

DROP INDEX IF EXISTS "SmsFollowupSend_ruleId_orderId_statusEnteredAt_key";
CREATE UNIQUE INDEX IF NOT EXISTS "sms_followup_send_once"
  ON "SmsFollowupSend"("organizationId", "statusSlug", "daysAfter", "orderId", "statusEnteredAt");
CREATE INDEX IF NOT EXISTS "SmsFollowupSend_organizationId_createdAt_idx"
  ON "SmsFollowupSend"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "SmsFollowupSend_ruleId_status_idx"
  ON "SmsFollowupSend"("ruleId", "status");

ALTER TABLE "SmsFollowupSend" DROP CONSTRAINT IF EXISTS "SmsFollowupSend_ruleId_fkey";
ALTER TABLE "SmsFollowupSend"
  ADD CONSTRAINT "SmsFollowupSend_ruleId_fkey"
  FOREIGN KEY ("ruleId") REFERENCES "SmsFollowupRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "OrderActivity_organizationId_label_createdAt_idx"
  ON "OrderActivity"("organizationId", "label", "createdAt");
