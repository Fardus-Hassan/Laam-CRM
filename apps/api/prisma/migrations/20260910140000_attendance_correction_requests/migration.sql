-- Employee attendance correction requests (approve → MANUAL punches).
CREATE TABLE IF NOT EXISTS "AttendanceCorrectionRequests" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "checkInTime" TEXT,
    "checkOutTime" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceCorrectionRequests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionRequests_organizationId_status_createdAt_idx"
  ON "AttendanceCorrectionRequests"("organizationId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "AttendanceCorrectionRequests_organizationId_employeeId_date_idx"
  ON "AttendanceCorrectionRequests"("organizationId", "employeeId", "date");

DO $$ BEGIN
  ALTER TABLE "AttendanceCorrectionRequests"
    ADD CONSTRAINT "AttendanceCorrectionRequests_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendanceCorrectionRequests"
    ADD CONSTRAINT "AttendanceCorrectionRequests_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
