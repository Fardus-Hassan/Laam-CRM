-- Manager → HR leave approval chain
ALTER TABLE "AttendanceEmployees" ADD COLUMN IF NOT EXISTS "managerUserId" TEXT;
CREATE INDEX IF NOT EXISTS "AttendanceEmployees_managerUserId_idx" ON "AttendanceEmployees"("managerUserId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AttendanceEmployees_managerUserId_fkey'
  ) THEN
    ALTER TABLE "AttendanceEmployees"
      ADD CONSTRAINT "AttendanceEmployees_managerUserId_fkey"
      FOREIGN KEY ("managerUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
