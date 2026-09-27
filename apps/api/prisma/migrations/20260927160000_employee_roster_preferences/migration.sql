-- AlterTable
ALTER TABLE "EmployeeSelfServiceSettings" ADD COLUMN "maxOffDaysPerWeek" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "EmployeeSelfServiceSettings" ADD COLUMN "maxOffPerDay" INTEGER;

-- CreateTable
CREATE TABLE "EmployeeRosterPreferences" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "effectiveFrom" TEXT NOT NULL,
    "shiftTemplateId" TEXT,
    "offDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeRosterPreferences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeRosterPreferences_organizationId_employeeId_effectiveFrom_key" ON "EmployeeRosterPreferences"("organizationId", "employeeId", "effectiveFrom");
CREATE INDEX "EmployeeRosterPreferences_organizationId_effectiveFrom_idx" ON "EmployeeRosterPreferences"("organizationId", "effectiveFrom");
CREATE INDEX "EmployeeRosterPreferences_shiftTemplateId_idx" ON "EmployeeRosterPreferences"("shiftTemplateId");

-- AddForeignKey
ALTER TABLE "EmployeeRosterPreferences" ADD CONSTRAINT "EmployeeRosterPreferences_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeRosterPreferences" ADD CONSTRAINT "EmployeeRosterPreferences_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "AttendanceEmployees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeRosterPreferences" ADD CONSTRAINT "EmployeeRosterPreferences_shiftTemplateId_fkey" FOREIGN KEY ("shiftTemplateId") REFERENCES "ShiftTemplates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
