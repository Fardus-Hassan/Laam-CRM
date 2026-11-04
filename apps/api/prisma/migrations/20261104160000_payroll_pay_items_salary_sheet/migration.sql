-- Org pay items (extra earnings / deductions) + monthly amounts, salary sheet extras
CREATE TABLE IF NOT EXISTS "PayrollPayItemTypes" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "calcMode" TEXT NOT NULL DEFAULT 'manual',
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "minEarningsBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "code" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollPayItemTypes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollPayItemTypes_organizationId_name_key"
  ON "PayrollPayItemTypes"("organizationId", "name");
CREATE INDEX IF NOT EXISTS "PayrollPayItemTypes_organizationId_isActive_sortOrder_idx"
  ON "PayrollPayItemTypes"("organizationId", "isActive", "sortOrder");

DO $$ BEGIN
  ALTER TABLE "PayrollPayItemTypes"
    ADD CONSTRAINT "PayrollPayItemTypes_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PayrollPayItemEntries" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "amountBdt" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollPayItemEntries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollPayItemEntries_organizationId_employeeId_yearMonth_typeId_key"
  ON "PayrollPayItemEntries"("organizationId", "employeeId", "yearMonth", "typeId");
CREATE INDEX IF NOT EXISTS "PayrollPayItemEntries_organizationId_yearMonth_idx"
  ON "PayrollPayItemEntries"("organizationId", "yearMonth");

DO $$ BEGIN
  ALTER TABLE "PayrollPayItemEntries"
    ADD CONSTRAINT "PayrollPayItemEntries_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PayrollPayItemEntries"
    ADD CONSTRAINT "PayrollPayItemEntries_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PayrollPayItemEntries"
    ADD CONSTRAINT "PayrollPayItemEntries_typeId_fkey"
    FOREIGN KEY ("typeId") REFERENCES "PayrollPayItemTypes"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "PayrollLines" ADD COLUMN IF NOT EXISTS "otherEarningsBdt" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "PayrollLines" ADD COLUMN IF NOT EXISTS "otherDeductionsBdt" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "PayrollLines" ADD COLUMN IF NOT EXISTS "payItems" JSONB;

ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "salarySheetSignatures" JSONB;

ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "bankAccount" TEXT;
