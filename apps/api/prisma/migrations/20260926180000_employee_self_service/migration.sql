-- Employee profile self-service: HR settings + change requests (audit + approval)
CREATE TABLE IF NOT EXISTS "EmployeeSelfServiceSettings" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "openFrom" TEXT,
  "openUntil" TEXT,
  "fieldModes" JSONB NOT NULL DEFAULT '{}',
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeSelfServiceSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeSelfServiceSettings_organizationId_key"
  ON "EmployeeSelfServiceSettings"("organizationId");

DO $$ BEGIN
  ALTER TABLE "EmployeeSelfServiceSettings"
    ADD CONSTRAINT "EmployeeSelfServiceSettings_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "EmployeeProfileChangeRequests" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "requestedByUserId" TEXT NOT NULL,
  "changes" JSONB NOT NULL,
  "photoUrl" TEXT,
  "photoKey" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "reviewNote" TEXT,
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeProfileChangeRequests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "EmployeeProfileChangeRequests_organizationId_status_createdAt_idx"
  ON "EmployeeProfileChangeRequests"("organizationId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "EmployeeProfileChangeRequests_organizationId_employeeId_createdAt_idx"
  ON "EmployeeProfileChangeRequests"("organizationId", "employeeId", "createdAt");

-- At most one pending request per employee (race-safe; not expressible in Prisma schema)
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeProfileChangeRequests_one_pending_per_employee"
  ON "EmployeeProfileChangeRequests"("employeeId") WHERE "status" = 'pending';

DO $$ BEGIN
  ALTER TABLE "EmployeeProfileChangeRequests"
    ADD CONSTRAINT "EmployeeProfileChangeRequests_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "EmployeeProfileChangeRequests"
    ADD CONSTRAINT "EmployeeProfileChangeRequests_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
