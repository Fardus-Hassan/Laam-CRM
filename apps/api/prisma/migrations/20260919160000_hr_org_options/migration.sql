-- Org-managed HR department / designation options
CREATE TABLE IF NOT EXISTS "HrOrgOptions" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HrOrgOptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HrOrgOptions_organizationId_kind_slug_key"
  ON "HrOrgOptions"("organizationId", "kind", "slug");

CREATE INDEX IF NOT EXISTS "HrOrgOptions_organizationId_kind_isActive_idx"
  ON "HrOrgOptions"("organizationId", "kind", "isActive");

DO $$ BEGIN
  ALTER TABLE "HrOrgOptions"
    ADD CONSTRAINT "HrOrgOptions_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Backfill from existing employee free-text values
INSERT INTO "HrOrgOptions" ("id", "organizationId", "kind", "label", "slug", "sortOrder", "isActive", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  e."organizationId",
  'department',
  trim(e."department"),
  lower(regexp_replace(trim(e."department"), '[^a-zA-Z0-9]+', '_', 'g')),
  0,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT "organizationId", "department"
  FROM "AttendanceEmployees"
  WHERE "department" IS NOT NULL AND trim("department") <> ''
) e
ON CONFLICT ("organizationId", "kind", "slug") DO NOTHING;

INSERT INTO "HrOrgOptions" ("id", "organizationId", "kind", "label", "slug", "sortOrder", "isActive", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  e."organizationId",
  'designation',
  trim(e."designation"),
  lower(regexp_replace(trim(e."designation"), '[^a-zA-Z0-9]+', '_', 'g')),
  0,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT "organizationId", "designation"
  FROM "AttendanceEmployees"
  WHERE "designation" IS NOT NULL AND trim("designation") <> ''
) e
ON CONFLICT ("organizationId", "kind", "slug") DO NOTHING;
