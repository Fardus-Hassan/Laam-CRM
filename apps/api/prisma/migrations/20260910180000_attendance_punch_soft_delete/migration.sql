-- Soft-delete for MANUAL punches (audit trail). Device punches stay active forever.
ALTER TABLE "AttendancePunches" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "AttendancePunches" ADD COLUMN IF NOT EXISTS "deletedByUserId" TEXT;

CREATE INDEX IF NOT EXISTS "AttendancePunches_organizationId_deletedAt_idx"
  ON "AttendancePunches"("organizationId", "deletedAt");

-- Replace hard unique with active-only unique so soft-deleted MANUAL can be re-added.
DO $$ BEGIN
  ALTER TABLE "AttendancePunches"
    DROP CONSTRAINT IF EXISTS "AttendancePunches_organizationId_serialNumber_devicePin_punchedAt_key";
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

DROP INDEX IF EXISTS "AttendancePunches_organizationId_serialNumber_devicePin_punchedAt_key";

CREATE UNIQUE INDEX IF NOT EXISTS "AttendancePunches_active_unique"
  ON "AttendancePunches"("organizationId", "serialNumber", "devicePin", "punchedAt")
  WHERE "deletedAt" IS NULL;
