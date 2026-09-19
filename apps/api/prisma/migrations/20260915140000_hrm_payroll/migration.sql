-- HR Payroll: salary profiles + monthly periods/lines
CREATE TABLE IF NOT EXISTS "EmployeeSalaryProfiles" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "basicBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "houseRentBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "medicalBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conveyanceBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lunchBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "otherAllowanceBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expectedWorkingDays" INTEGER NOT NULL DEFAULT 26,
    "latePenaltyBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "effectiveFrom" TEXT NOT NULL,
    "effectiveTo" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeSalaryProfiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PayrollPeriods" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "yearMonth" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "totalGrossBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalDeductionsBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalIncentiveBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalNetBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineCount" INTEGER NOT NULL DEFAULT 0,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "approvedByUserId" TEXT,
    "approvedByName" TEXT,
    "paidAt" TIMESTAMP(3),
    "paidByUserId" TEXT,
    "paidByName" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollPeriods_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PayrollLines" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "userId" TEXT,
    "employeeName" TEXT NOT NULL,
    "employeeCode" TEXT,
    "department" TEXT,
    "basicBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "allowancesBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "incentiveBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "attendanceBonusBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "specialBonusBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "absentDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unpaidLeaveDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lateCount" INTEGER NOT NULL DEFAULT 0,
    "earlyLeaveCount" INTEGER NOT NULL DEFAULT 0,
    "expectedWorkingDays" INTEGER NOT NULL DEFAULT 26,
    "absentDeductionBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unpaidLeaveDeductionBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "latePenaltyBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grossBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deductionsBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netBdt" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "breakdown" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollLines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeSalaryProfiles_organizationId_employeeId_effectiveFrom_key"
  ON "EmployeeSalaryProfiles"("organizationId", "employeeId", "effectiveFrom");
CREATE INDEX IF NOT EXISTS "EmployeeSalaryProfiles_organizationId_employeeId_idx"
  ON "EmployeeSalaryProfiles"("organizationId", "employeeId");

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollPeriods_organizationId_yearMonth_key"
  ON "PayrollPeriods"("organizationId", "yearMonth");
CREATE INDEX IF NOT EXISTS "PayrollPeriods_organizationId_status_idx"
  ON "PayrollPeriods"("organizationId", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "PayrollLines_periodId_employeeId_key"
  ON "PayrollLines"("periodId", "employeeId");
CREATE INDEX IF NOT EXISTS "PayrollLines_organizationId_periodId_idx"
  ON "PayrollLines"("organizationId", "periodId");
CREATE INDEX IF NOT EXISTS "PayrollLines_employeeId_idx"
  ON "PayrollLines"("employeeId");

DO $$ BEGIN
  ALTER TABLE "EmployeeSalaryProfiles"
    ADD CONSTRAINT "EmployeeSalaryProfiles_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "EmployeeSalaryProfiles"
    ADD CONSTRAINT "EmployeeSalaryProfiles_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PayrollPeriods"
    ADD CONSTRAINT "PayrollPeriods_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PayrollLines"
    ADD CONSTRAINT "PayrollLines_periodId_fkey"
    FOREIGN KEY ("periodId") REFERENCES "PayrollPeriods"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PayrollLines"
    ADD CONSTRAINT "PayrollLines_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
