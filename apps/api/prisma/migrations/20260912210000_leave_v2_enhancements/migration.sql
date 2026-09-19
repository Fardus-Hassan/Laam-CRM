-- Leave v2: half-day, carry-forward, attachments, float balances
ALTER TABLE "LeaveTypes" ADD COLUMN IF NOT EXISTS "maxCarryForwardDays" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "LeaveRequests" ADD COLUMN IF NOT EXISTS "dayPart" TEXT NOT NULL DEFAULT 'full';
ALTER TABLE "LeaveRequests" ADD COLUMN IF NOT EXISTS "attachmentNames" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "LeaveRequests" ADD COLUMN IF NOT EXISTS "attachmentUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "LeaveBalances" ALTER COLUMN "entitledDays" TYPE DOUBLE PRECISION USING "entitledDays"::double precision;
ALTER TABLE "LeaveBalances" ALTER COLUMN "usedDays" TYPE DOUBLE PRECISION USING "usedDays"::double precision;
ALTER TABLE "LeaveBalances" ALTER COLUMN "pendingDays" TYPE DOUBLE PRECISION USING "pendingDays"::double precision;
