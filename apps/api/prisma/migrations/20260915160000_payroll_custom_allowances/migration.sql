-- Custom org payroll allowance types + JSON amounts on profiles
CREATE TABLE IF NOT EXISTS "PayrollAllowanceTypes" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollAllowanceTypes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PayrollAllowanceTypes_organizationId_isActive_sortOrder_idx"
  ON "PayrollAllowanceTypes"("organizationId", "isActive", "sortOrder");

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollAllowanceTypes_organizationId_name_key"
  ON "PayrollAllowanceTypes"("organizationId", "name");

DO $$ BEGIN
  ALTER TABLE "PayrollAllowanceTypes"
    ADD CONSTRAINT "PayrollAllowanceTypes_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "EmployeeSalaryProfiles"
  ADD COLUMN IF NOT EXISTS "allowancesJson" JSONB;
