-- Self-service profile editing is open by default; HR closes it explicitly.
ALTER TABLE "EmployeeSelfServiceSettings" ALTER COLUMN "enabled" SET DEFAULT true;
