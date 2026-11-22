-- Late consider: employee applies (pending) → HR approves/rejects.
ALTER TABLE "AttendanceLateConsiderations"
  ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS "reviewedByUserId" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewNote" TEXT;

-- Existing rows were HR-applied waivers — keep them approved.
UPDATE "AttendanceLateConsiderations"
SET "status" = 'approved'
WHERE "status" IS NULL OR "status" = '';

ALTER TABLE "AttendanceLateConsiderations"
  ALTER COLUMN "status" SET DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS "AttendanceLateConsiderations_organizationId_status_date_idx"
  ON "AttendanceLateConsiderations"("organizationId", "status", "date");
