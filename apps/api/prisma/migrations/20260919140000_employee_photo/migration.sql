-- Employee profile photo
ALTER TABLE "AttendanceEmployees"
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "imageKey" TEXT;
