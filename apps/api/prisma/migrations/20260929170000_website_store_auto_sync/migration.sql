ALTER TABLE "WebsiteStore" ADD COLUMN "lastAutoSyncAt" TIMESTAMP(3);
ALTER TABLE "WebsiteStore" ADD COLUMN "autoSyncLeaseUntil" TIMESTAMP(3);
ALTER TABLE "WebsiteStore" ADD COLUMN "lastAutoSyncError" TEXT;
