-- Person-wise leave entitlement override (type sync skips these rows)
ALTER TABLE "LeaveBalances" ADD COLUMN IF NOT EXISTS "entitlementOverride" BOOLEAN NOT NULL DEFAULT false;

-- Optional per-employee shift override (HH:mm); null = inherit org AttendancePolicy
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "workStartTime" TEXT;
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "workEndTime" TEXT;
