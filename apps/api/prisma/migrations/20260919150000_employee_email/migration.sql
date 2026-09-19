-- Employee contact email
ALTER TABLE "AttendanceEmployees"
  ADD COLUMN IF NOT EXISTS "email" TEXT;
