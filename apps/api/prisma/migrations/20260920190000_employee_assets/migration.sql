CREATE TABLE IF NOT EXISTS "EmployeeAssets" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'other',
  "serialNumber" TEXT,
  "assignedOn" TEXT NOT NULL,
  "returnedOn" TEXT,
  "status" TEXT NOT NULL DEFAULT 'assigned',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeAssets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "EmployeeAssets_organizationId_employeeId_status_idx"
  ON "EmployeeAssets"("organizationId", "employeeId", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeAssets_organizationId_fkey'
  ) THEN
    ALTER TABLE "EmployeeAssets"
      ADD CONSTRAINT "EmployeeAssets_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeAssets_employeeId_fkey'
  ) THEN
    ALTER TABLE "EmployeeAssets"
      ADD CONSTRAINT "EmployeeAssets_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
