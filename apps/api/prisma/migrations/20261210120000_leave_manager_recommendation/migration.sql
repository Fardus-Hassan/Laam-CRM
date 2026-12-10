-- Reporting senior recommendation, kept after HR's final decision
ALTER TABLE "LeaveRequests"
  ADD COLUMN IF NOT EXISTS "reportingRole" TEXT,
  ADD COLUMN IF NOT EXISTS "recommendedDays" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "managerReviewerName" TEXT,
  ADD COLUMN IF NOT EXISTS "managerReviewerCode" TEXT;
