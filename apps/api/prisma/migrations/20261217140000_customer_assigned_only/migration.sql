-- Role-level "only customers assigned to me" (default off — backward compatible)
ALTER TABLE "CustomRole" ADD COLUMN "customerAssignedOnly" BOOLEAN NOT NULL DEFAULT false;

-- Stable customer assignee for ACL matching
ALTER TABLE "Customer" ADD COLUMN "assignedUserId" TEXT;

CREATE INDEX "Customer_organizationId_assignedUserId_idx" ON "Customer"("organizationId", "assignedUserId");
