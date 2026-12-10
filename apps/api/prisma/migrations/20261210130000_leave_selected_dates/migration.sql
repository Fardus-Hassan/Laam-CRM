-- One application can cover individually picked dates (not only a continuous block)
ALTER TABLE "LeaveRequests"
  ADD COLUMN IF NOT EXISTS "selectedDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
