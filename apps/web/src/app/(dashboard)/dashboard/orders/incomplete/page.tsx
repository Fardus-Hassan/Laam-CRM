import { Suspense } from 'react';

import { IncompleteDashboard } from '@/features/orders/components/incomplete-dashboard';
import { Skeleton } from '@/components/ui/skeleton';

export default function IncompleteDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
        </div>
      }
    >
      <IncompleteDashboard />
    </Suspense>
  );
}
