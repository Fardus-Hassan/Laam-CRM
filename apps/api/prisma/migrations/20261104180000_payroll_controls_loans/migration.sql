-- Payroll controls: audit trail, two-person approval, loans, structured salary account

ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT;
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "bankName" TEXT;
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "bankBranch" TEXT;
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "bankRoutingNumber" TEXT;

ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "payrollRequireSeparateApprover" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "PayrollPeriods" ADD COLUMN IF NOT EXISTS "generatedByUserId" TEXT;
ALTER TABLE "PayrollPeriods" ADD COLUMN IF NOT EXISTS "generatedByName" TEXT;

CREATE TABLE IF NOT EXISTS "PayrollActivities" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "yearMonth" TEXT,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "actorUserId" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollActivities_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PayrollActivities_organizationId_createdAt_idx"
  ON "PayrollActivities"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "PayrollActivities_organizationId_entityType_entityId_createdAt_idx"
  ON "PayrollActivities"("organizationId", "entityType", "entityId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "PayrollActivities"
    ADD CONSTRAINT "PayrollActivities_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "EmployeeLoans" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'loan',
    "principalBdt" DOUBLE PRECISION NOT NULL,
    "instalmentBdt" DOUBLE PRECISION NOT NULL,
    "startYearMonth" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "note" TEXT,
    "createdByUserId" TEXT,
    "createdByName" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeLoans_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "EmployeeLoans_organizationId_status_idx"
  ON "EmployeeLoans"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "EmployeeLoans_organizationId_employeeId_idx"
  ON "EmployeeLoans"("organizationId", "employeeId");
DO $$ BEGIN
  ALTER TABLE "EmployeeLoans"
    ADD CONSTRAINT "EmployeeLoans_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "EmployeeLoans"
    ADD CONSTRAINT "EmployeeLoans_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "EmployeeLoanRepayments" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "amountBdt" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'payroll',
    "periodId" TEXT,
    "note" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeLoanRepayments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "EmployeeLoanRepayments_organizationId_loanId_idx"
  ON "EmployeeLoanRepayments"("organizationId", "loanId");
CREATE INDEX IF NOT EXISTS "EmployeeLoanRepayments_loanId_yearMonth_idx"
  ON "EmployeeLoanRepayments"("loanId", "yearMonth");
DO $$ BEGIN
  ALTER TABLE "EmployeeLoanRepayments"
    ADD CONSTRAINT "EmployeeLoanRepayments_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "EmployeeLoanRepayments"
    ADD CONSTRAINT "EmployeeLoanRepayments_loanId_fkey"
    FOREIGN KEY ("loanId") REFERENCES "EmployeeLoans"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
