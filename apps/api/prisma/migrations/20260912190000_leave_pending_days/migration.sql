-- Reserve balance for pending leave requests
ALTER TABLE "LeaveBalances" ADD COLUMN IF NOT EXISTS "pendingDays" INTEGER NOT NULL DEFAULT 0;
