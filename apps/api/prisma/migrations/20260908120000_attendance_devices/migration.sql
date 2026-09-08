-- ZKTeco / ADMS attendance devices, employees, and punches
CREATE TABLE IF NOT EXISTS "AttendanceDevices" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "serialNumber" TEXT NOT NULL,
    "brandName" TEXT NOT NULL DEFAULT 'ZKTeco',
    "deviceModel" TEXT,
    "locationName" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceDevices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AttendanceEmployees" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "devicePin" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "employeeCode" TEXT,
    "phone" TEXT,
    "department" TEXT,
    "userId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceEmployees_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AttendancePunches" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "deviceId" TEXT,
    "serialNumber" TEXT NOT NULL,
    "devicePin" TEXT NOT NULL,
    "employeeId" TEXT,
    "punchedAt" TIMESTAMP(3) NOT NULL,
    "statusCode" INTEGER,
    "verifyType" INTEGER,
    "rawLine" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendancePunches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceDevices_serialNumber_key" ON "AttendanceDevices"("serialNumber");
CREATE INDEX IF NOT EXISTS "AttendanceDevices_organizationId_enabled_idx" ON "AttendanceDevices"("organizationId", "enabled");

CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_devicePin_key" ON "AttendanceEmployees"("organizationId", "devicePin");
CREATE UNIQUE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_userId_key" ON "AttendanceEmployees"("organizationId", "userId");
CREATE INDEX IF NOT EXISTS "AttendanceEmployees_organizationId_isActive_idx" ON "AttendanceEmployees"("organizationId", "isActive");
CREATE INDEX IF NOT EXISTS "AttendanceEmployees_userId_idx" ON "AttendanceEmployees"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "AttendancePunches_organizationId_serialNumber_devicePin_punchedAt_key" ON "AttendancePunches"("organizationId", "serialNumber", "devicePin", "punchedAt");
CREATE INDEX IF NOT EXISTS "AttendancePunches_organizationId_punchedAt_idx" ON "AttendancePunches"("organizationId", "punchedAt");
CREATE INDEX IF NOT EXISTS "AttendancePunches_organizationId_devicePin_punchedAt_idx" ON "AttendancePunches"("organizationId", "devicePin", "punchedAt");
CREATE INDEX IF NOT EXISTS "AttendancePunches_deviceId_punchedAt_idx" ON "AttendancePunches"("deviceId", "punchedAt");

DO $$ BEGIN
  ALTER TABLE "AttendanceDevices" ADD CONSTRAINT "AttendanceDevices_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendanceEmployees" ADD CONSTRAINT "AttendanceEmployees_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendanceEmployees" ADD CONSTRAINT "AttendanceEmployees_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendancePunches" ADD CONSTRAINT "AttendancePunches_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendancePunches" ADD CONSTRAINT "AttendancePunches_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "AttendanceDevices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AttendancePunches" ADD CONSTRAINT "AttendancePunches_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
