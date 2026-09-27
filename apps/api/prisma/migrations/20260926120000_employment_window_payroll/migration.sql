-- Employment window (joining → last working date) + pro-rata payroll cut
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "lastWorkingDate" TEXT;

ALTER TABLE "PayrollLines" ADD COLUMN IF NOT EXISTS "notEmployedDays" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "PayrollLines" ADD COLUMN IF NOT EXISTS "notEmployedDeductionBdt" DOUBLE PRECISION NOT NULL DEFAULT 0;
