-- Full roster: shift templates + per-day employee assignments
CREATE TABLE IF NOT EXISTS "ShiftTemplates" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "color" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShiftTemplates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "RosterAssignments" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "shiftTemplateId" TEXT,
    "isOff" BOOLEAN NOT NULL DEFAULT false,
    "startTime" TEXT,
    "endTime" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterAssignments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ShiftTemplates_organizationId_code_key"
  ON "ShiftTemplates"("organizationId", "code");

CREATE INDEX IF NOT EXISTS "ShiftTemplates_organizationId_isActive_idx"
  ON "ShiftTemplates"("organizationId", "isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "RosterAssignments_organizationId_employeeId_date_key"
  ON "RosterAssignments"("organizationId", "employeeId", "date");

CREATE INDEX IF NOT EXISTS "RosterAssignments_organizationId_date_idx"
  ON "RosterAssignments"("organizationId", "date");

CREATE INDEX IF NOT EXISTS "RosterAssignments_organizationId_employeeId_date_idx"
  ON "RosterAssignments"("organizationId", "employeeId", "date");

CREATE INDEX IF NOT EXISTS "RosterAssignments_shiftTemplateId_idx"
  ON "RosterAssignments"("shiftTemplateId");

DO $$ BEGIN
  ALTER TABLE "ShiftTemplates"
    ADD CONSTRAINT "ShiftTemplates_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "RosterAssignments"
    ADD CONSTRAINT "RosterAssignments_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "RosterAssignments"
    ADD CONSTRAINT "RosterAssignments_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "RosterAssignments"
    ADD CONSTRAINT "RosterAssignments_shiftTemplateId_fkey"
    FOREIGN KEY ("shiftTemplateId") REFERENCES "ShiftTemplates"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
