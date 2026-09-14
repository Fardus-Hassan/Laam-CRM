-- Link PayrollLines.organizationId to Organization
DO $$ BEGIN
  ALTER TABLE "PayrollLines"
    ADD CONSTRAINT "PayrollLines_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
