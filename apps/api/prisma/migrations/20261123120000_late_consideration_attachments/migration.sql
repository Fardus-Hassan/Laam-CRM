-- Optional proof files on late-consider requests (employee apply / HR review)
ALTER TABLE "AttendanceLateConsiderations"
  ADD COLUMN IF NOT EXISTS "attachmentNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "attachmentUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
