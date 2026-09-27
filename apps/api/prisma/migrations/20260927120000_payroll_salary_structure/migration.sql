-- Org-wide salary structure (basic % + allowance split derived from gross)
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "salaryStructureJson" JSONB;
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "salaryStructureUpdatedAt" TIMESTAMP(3);
ALTER TABLE "PayrollOrgSettings" ADD COLUMN IF NOT EXISTS "salaryStructureUpdatedByUserId" TEXT;
