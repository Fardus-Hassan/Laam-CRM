-- HR employee profile fields on AttendanceEmployees
ALTER TABLE "AttendanceEmployees"
  ADD COLUMN IF NOT EXISTS "designation" TEXT,
  ADD COLUMN IF NOT EXISTS "joiningDate" TEXT,
  ADD COLUMN IF NOT EXISTS "employmentType" TEXT,
  ADD COLUMN IF NOT EXISTS "dateOfBirth" TEXT,
  ADD COLUMN IF NOT EXISTS "gender" TEXT,
  ADD COLUMN IF NOT EXISTS "nid" TEXT,
  ADD COLUMN IF NOT EXISTS "address" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyContactName" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyContactPhone" TEXT;

CREATE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_department_idx"
  ON "AttendanceEmployees"("organizationId", "department");

CREATE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_designation_idx"
  ON "AttendanceEmployees"("organizationId", "designation");
