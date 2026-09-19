-- Immutable leave audit trail
CREATE TABLE IF NOT EXISTS "LeaveActivities" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "leaveRequestId" TEXT,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "actorUserId" TEXT,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveActivities_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeaveActivities_organizationId_createdAt_idx"
  ON "LeaveActivities"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "LeaveActivities_organizationId_leaveRequestId_createdAt_idx"
  ON "LeaveActivities"("organizationId", "leaveRequestId", "createdAt");
CREATE INDEX IF NOT EXISTS "LeaveActivities_organizationId_entityType_entityId_createdAt_idx"
  ON "LeaveActivities"("organizationId", "entityType", "entityId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "LeaveActivities"
    ADD CONSTRAINT "LeaveActivities_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
