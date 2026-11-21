-- Late consideration: waive salary cut for a late day without changing punch times.
CREATE TABLE IF NOT EXISTS "AttendanceLateConsiderations" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "remark" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceLateConsiderations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceLateConsiderations_organizationId_employeeId_date_key"
  ON "AttendanceLateConsiderations"("organizationId", "employeeId", "date");

CREATE INDEX IF NOT EXISTS "AttendanceLateConsiderations_organizationId_date_idx"
  ON "AttendanceLateConsiderations"("organizationId", "date");

CREATE INDEX IF NOT EXISTS "AttendanceLateConsiderations_organizationId_employeeId_date_idx"
  ON "AttendanceLateConsiderations"("organizationId", "employeeId", "date");

ALTER TABLE "AttendanceLateConsiderations"
  ADD CONSTRAINT "AttendanceLateConsiderations_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AttendanceLateConsiderations"
  ADD CONSTRAINT "AttendanceLateConsiderations_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
