import { Suspense } from 'react';

import { ReportsView } from '@/features/reports/components/reports-view';
import { Skeleton } from '@/components/ui/skeleton';

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 p-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <ReportsView />
    </Suspense>
  );
}
