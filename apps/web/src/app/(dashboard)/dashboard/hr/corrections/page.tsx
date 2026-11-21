import { Suspense } from 'react';

import { HrCorrectionsPage } from '@/features/attendance/components/hr-corrections-page';

export default function HrCorrectionsRoutePage() {
  return (
    <Suspense
      fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}
    >
      <HrCorrectionsPage />
    </Suspense>
  );
}
