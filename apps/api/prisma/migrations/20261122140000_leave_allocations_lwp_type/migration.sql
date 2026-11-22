-- Leave type: hide from employee apply (HR/manager can still select).
ALTER TABLE "LeaveTypes" ADD COLUMN IF NOT EXISTS "employeeVisible" BOOLEAN NOT NULL DEFAULT true;

-- LWP salary-cut basis (basic | gross), independent of late/absent deduction base.
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "lwpDeductionBase" TEXT NOT NULL DEFAULT 'basic';

-- Split leave request days across types (e.g. 3 Sick + 2 LWP).
CREATE TABLE IF NOT EXISTS "LeaveRequestAllocations" (
  "id" TEXT NOT NULL,
  "leaveRequestId" TEXT NOT NULL,
  "leaveTypeId" TEXT NOT NULL,
  "days" DOUBLE PRECISION NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "LeaveRequestAllocations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeaveRequestAllocations_leaveRequestId_idx"
  ON "LeaveRequestAllocations"("leaveRequestId");

CREATE INDEX IF NOT EXISTS "LeaveRequestAllocations_leaveTypeId_idx"
  ON "LeaveRequestAllocations"("leaveTypeId");

DO $$ BEGIN
  ALTER TABLE "LeaveRequestAllocations"
    ADD CONSTRAINT "LeaveRequestAllocations_leaveRequestId_fkey"
    FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequests"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LeaveRequestAllocations"
    ADD CONSTRAINT "LeaveRequestAllocations_leaveTypeId_fkey"
    FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveTypes"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Seed Leave Without Pay for every org that does not have it yet.
INSERT INTO "LeaveTypes" (
  "id",
  "organizationId",
  "name",
  "code",
  "daysPerYear",
  "maxCarryForwardDays",
  "isPaid",
  "isActive",
  "employeeVisible",
  "sortOrder",
  "createdAt",
  "updatedAt"
)
SELECT
  md5(random()::text || clock_timestamp()::text || o.id),
  o.id,
  'Leave Without Pay',
  'lwp',
  0,
  0,
  false,
  true,
  false,
  90,
  NOW(),
  NOW()
FROM "Organization" o
WHERE NOT EXISTS (
  SELECT 1 FROM "LeaveTypes" t
  WHERE t."organizationId" = o.id AND t."code" = 'lwp'
);
