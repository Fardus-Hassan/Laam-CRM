-- Leave types, balances, requests, and org holidays
CREATE TABLE IF NOT EXISTS "LeaveTypes" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "daysPerYear" INTEGER NOT NULL DEFAULT 0,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveTypes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeaveBalances" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "entitledDays" INTEGER NOT NULL DEFAULT 0,
    "usedDays" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveBalances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeaveRequests" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "requestedByUserId" TEXT NOT NULL,
    "fromDate" TEXT NOT NULL,
    "toDate" TEXT NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveRequests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "OrgHolidays" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrgHolidays_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeaveTypes_organizationId_code_key" ON "LeaveTypes"("organizationId", "code");
CREATE INDEX IF NOT EXISTS "LeaveTypes_organizationId_isActive_idx" ON "LeaveTypes"("organizationId", "isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "LeaveBalances_organizationId_employeeId_leaveTypeId_year_key"
  ON "LeaveBalances"("organizationId", "employeeId", "leaveTypeId", "year");
CREATE INDEX IF NOT EXISTS "LeaveBalances_organizationId_year_idx" ON "LeaveBalances"("organizationId", "year");

CREATE INDEX IF NOT EXISTS "LeaveRequests_organizationId_status_createdAt_idx"
  ON "LeaveRequests"("organizationId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "LeaveRequests_organizationId_employeeId_fromDate_toDate_idx"
  ON "LeaveRequests"("organizationId", "employeeId", "fromDate", "toDate");

CREATE UNIQUE INDEX IF NOT EXISTS "OrgHolidays_organizationId_date_key" ON "OrgHolidays"("organizationId", "date");
CREATE INDEX IF NOT EXISTS "OrgHolidays_organizationId_date_idx" ON "OrgHolidays"("organizationId", "date");

ALTER TABLE "LeaveTypes"
  ADD CONSTRAINT "LeaveTypes_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LeaveBalances"
  ADD CONSTRAINT "LeaveBalances_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveBalances"
  ADD CONSTRAINT "LeaveBalances_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveBalances"
  ADD CONSTRAINT "LeaveBalances_leaveTypeId_fkey"
  FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveTypes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LeaveRequests"
  ADD CONSTRAINT "LeaveRequests_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveRequests"
  ADD CONSTRAINT "LeaveRequests_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveRequests"
  ADD CONSTRAINT "LeaveRequests_leaveTypeId_fkey"
  FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveTypes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OrgHolidays"
  ADD CONSTRAINT "OrgHolidays_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
