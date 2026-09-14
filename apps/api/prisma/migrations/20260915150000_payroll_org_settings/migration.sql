-- Org-wide payroll deduction settings
CREATE TABLE IF NOT EXISTS "PayrollOrgSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "deductionBase" TEXT NOT NULL DEFAULT 'basic',
    "workingDaysMode" TEXT NOT NULL DEFAULT 'fixed',
    "fixedWorkingDays" INTEGER NOT NULL DEFAULT 26,
    "lateEveryDays" INTEGER NOT NULL DEFAULT 3,
    "lateDeductDays" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollOrgSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollOrgSettings_organizationId_key"
  ON "PayrollOrgSettings"("organizationId");

DO $$ BEGIN
  ALTER TABLE "PayrollOrgSettings"
    ADD CONSTRAINT "PayrollOrgSettings_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
