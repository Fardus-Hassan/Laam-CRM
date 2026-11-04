-- Profile working days become an optional override; empty follows the org rule.
ALTER TABLE "EmployeeSalaryProfiles" ALTER COLUMN "expectedWorkingDays" DROP NOT NULL;
ALTER TABLE "EmployeeSalaryProfiles" ALTER COLUMN "expectedWorkingDays" DROP DEFAULT;

-- 26 was the column default, so it was never a deliberate per-employee choice.
UPDATE "EmployeeSalaryProfiles" SET "expectedWorkingDays" = NULL WHERE "expectedWorkingDays" = 26;
