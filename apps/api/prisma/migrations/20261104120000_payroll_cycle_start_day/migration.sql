-- Pay period start day. 1 keeps the calendar month, so existing orgs do not change.
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "payCycleStartDay" INTEGER NOT NULL DEFAULT 1;

-- Dates each payroll run covered, so a changed start day never counts a paid day twice.
ALTER TABLE "PayrollPeriods" ADD COLUMN IF NOT EXISTS "periodFrom" TEXT;
ALTER TABLE "PayrollPeriods" ADD COLUMN IF NOT EXISTS "periodTo" TEXT;
