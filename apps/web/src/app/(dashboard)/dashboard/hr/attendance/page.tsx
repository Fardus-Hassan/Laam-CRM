import { Suspense } from 'react';

import { HrAttendancePage } from '@/features/attendance/components/hr-attendance-page';

export default function HrAttendanceRoutePage() {
  return (
    <Suspense
      fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}
    >
      <HrAttendancePage />
    </Suspense>
  );
}
