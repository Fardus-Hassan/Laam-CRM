-- Staff product purchase (PPC) + salary gross/basic% + payroll PPC deduction

ALTER TABLE "EmployeeSalaryProfiles"
  ADD COLUMN IF NOT EXISTS "grossBdt" DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE "EmployeeSalaryProfiles"
  ADD COLUMN IF NOT EXISTS "basicPercent" DOUBLE PRECISION;

ALTER TABLE "PayrollLines"
  ADD COLUMN IF NOT EXISTS "productPurchaseDeductionBdt" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "StaffProductPurchases" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "linesJson" JSONB NOT NULL,
    "subtotalBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountTotalBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffProductPurchases_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StaffProductPurchases_organizationId_yearMonth_idx"
  ON "StaffProductPurchases"("organizationId", "yearMonth");

CREATE INDEX IF NOT EXISTS "StaffProductPurchases_organizationId_employeeId_idx"
  ON "StaffProductPurchases"("organizationId", "employeeId");

CREATE INDEX IF NOT EXISTS "StaffProductPurchases_organizationId_status_idx"
  ON "StaffProductPurchases"("organizationId", "status");

DO $$ BEGIN
  ALTER TABLE "StaffProductPurchases"
    ADD CONSTRAINT "StaffProductPurchases_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "StaffProductPurchases"
    ADD CONSTRAINT "StaffProductPurchases_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
