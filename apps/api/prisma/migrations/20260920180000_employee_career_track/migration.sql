-- Employee career track (probation/intern/trainee → permanent) + promotion reviews
ALTER TABLE "AttendanceEmployees"
  ADD COLUMN IF NOT EXISTS "careerTrack" TEXT,
  ADD COLUMN IF NOT EXISTS "careerTrackEndsOn" TEXT,
  ADD COLUMN IF NOT EXISTS "careerRemindDaysBefore" INTEGER,
  ADD COLUMN IF NOT EXISTS "nextPromotionOn" TEXT,
  ADD COLUMN IF NOT EXISTS "promotionRemindDaysBefore" INTEGER;

CREATE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_careerTrackEndsOn_idx"
  ON "AttendanceEmployees"("organizationId", "careerTrackEndsOn");

CREATE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_nextPromotionOn_idx"
  ON "AttendanceEmployees"("organizationId", "nextPromotionOn");

CREATE TABLE IF NOT EXISTS "EmployeeCareerEvents" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "effectiveDate" TEXT NOT NULL,
  "previousTrack" TEXT,
  "nextTrack" TEXT,
  "previousDate" TEXT,
  "nextDate" TEXT,
  "previousDesignation" TEXT,
  "nextDesignation" TEXT,
  "notes" TEXT,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeCareerEvents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "EmployeeCareerEvents_organizationId_employeeId_createdAt_idx"
  ON "EmployeeCareerEvents"("organizationId", "employeeId", "createdAt");

CREATE INDEX IF NOT EXISTS "EmployeeCareerEvents_organizationId_kind_effectiveDate_idx"
  ON "EmployeeCareerEvents"("organizationId", "kind", "effectiveDate");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeCareerEvents_organizationId_fkey'
  ) THEN
    ALTER TABLE "EmployeeCareerEvents"
      ADD CONSTRAINT "EmployeeCareerEvents_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeCareerEvents_employeeId_fkey'
  ) THEN
    ALTER TABLE "EmployeeCareerEvents"
      ADD CONSTRAINT "EmployeeCareerEvents_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
