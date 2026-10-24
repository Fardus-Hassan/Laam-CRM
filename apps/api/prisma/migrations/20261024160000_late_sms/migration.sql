-- Late-day SMS. The taka amount is the payroll late rule, not a second deduction.
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "lateSmsEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "lateSmsMessage" TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "AttendanceLateSms" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "workDate" TEXT NOT NULL,
    "lateCount" INTEGER NOT NULL,
    "deductedBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceLateSms_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "attendance_late_sms_once"
  ON "AttendanceLateSms"("organizationId", "employeeId", "workDate");
CREATE INDEX IF NOT EXISTS "AttendanceLateSms_organizationId_workDate_idx"
  ON "AttendanceLateSms"("organizationId", "workDate");

ALTER TABLE "AttendanceLateSms" DROP CONSTRAINT IF EXISTS "AttendanceLateSms_organizationId_fkey";
ALTER TABLE "AttendanceLateSms"
  ADD CONSTRAINT "AttendanceLateSms_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AttendanceLateSms" DROP CONSTRAINT IF EXISTS "AttendanceLateSms_employeeId_fkey";
ALTER TABLE "AttendanceLateSms"
  ADD CONSTRAINT "AttendanceLateSms_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
