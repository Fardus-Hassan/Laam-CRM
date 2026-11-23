-- Correction-request notifications used to deep-link to Attendance; send them to Corrections.
UPDATE "Notification"
SET "href" = '/dashboard/hr/corrections'
WHERE "href" = '/dashboard/hr/attendance'
  AND "title" LIKE 'Correction request%';
