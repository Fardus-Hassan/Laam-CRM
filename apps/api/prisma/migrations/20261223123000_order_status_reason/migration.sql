-- Persist the Cancelled / On Hold reason chosen on status change.
ALTER TABLE "Order"
ADD COLUMN IF NOT EXISTS "statusReason" TEXT,
ADD COLUMN IF NOT EXISTS "statusReasonLabel" TEXT;
