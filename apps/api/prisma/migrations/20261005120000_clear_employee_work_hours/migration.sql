-- Per-employee Shift Start / End is retired; schedules come from roster,
-- shift preference, or the org attendance policy.
UPDATE "AttendanceEmployees"
SET "workStartTime" = NULL, "workEndTime" = NULL
WHERE "workStartTime" IS NOT NULL OR "workEndTime" IS NOT NULL;
