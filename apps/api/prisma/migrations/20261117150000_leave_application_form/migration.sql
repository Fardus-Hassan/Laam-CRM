-- Full leave application form fields (digital — no signatures)
ALTER TABLE "LeaveRequests"
  ADD COLUMN IF NOT EXISTS "reasonKind" TEXT NOT NULL DEFAULT 'planned',
  ADD COLUMN IF NOT EXISTS "lastLeaveTakenDate" TEXT,
  ADD COLUMN IF NOT EXISTS "handoverName" TEXT,
  ADD COLUMN IF NOT EXISTS "handoverDesignation" TEXT,
  ADD COLUMN IF NOT EXISTS "handoverMobile" TEXT,
  ADD COLUMN IF NOT EXISTS "leaveAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyName" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyRelation" TEXT,
  ADD COLUMN IF NOT EXISTS "emergencyMobile" TEXT,
  ADD COLUMN IF NOT EXISTS "withoutPayDays" DOUBLE PRECISION;
