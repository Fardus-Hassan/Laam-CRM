-- AttendancePolicy + per-role order status ACL (idempotent for migrate deploy)
CREATE TABLE IF NOT EXISTS "AttendancePolicies" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workStartTime" TEXT NOT NULL DEFAULT '10:00',
    "workEndTime" TEXT NOT NULL DEFAULT '19:00',
    "lateGraceMinutes" INTEGER NOT NULL DEFAULT 10,
    "earlyLeaveGraceMinutes" INTEGER NOT NULL DEFAULT 10,
    "weekendDays" INTEGER[] NOT NULL DEFAULT ARRAY[5, 6]::INTEGER[],
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendancePolicies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AttendancePolicies_organizationId_key" ON "AttendancePolicies"("organizationId");

DO $$ BEGIN
  ALTER TABLE "AttendancePolicies" ADD CONSTRAINT "AttendancePolicies_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "CustomRole" ADD COLUMN IF NOT EXISTS "restrictOrderAccess" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CustomRole" ADD COLUMN IF NOT EXISTS "allowedOrderAccessSlugs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
