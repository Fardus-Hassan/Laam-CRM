-- Freeze per-year leave day breakdown for revoke integrity
ALTER TABLE "LeaveRequests" ADD COLUMN IF NOT EXISTS "daysByYear" JSONB;
