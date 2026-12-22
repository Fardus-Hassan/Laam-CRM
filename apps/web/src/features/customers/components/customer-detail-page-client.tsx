'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { CustomerDetailView } from '@/features/customers/components/customer-detail-view';
import { useCustomerDetail } from '@/features/customers/hooks/use-customer-detail';
import {
  ORDER_DETAIL_SIDEBAR_GRID_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { cn } from '@/lib/utils';

export function CustomerDetailPageClient({ customerId }: { customerId: string }) {
  const { data, isLoading, error, refresh } = useCustomerDetail(customerId);

  if (isLoading) {
    return <CustomerDetailSkeleton />;
  }

  if (error || !data) {
    return <p className="p-4 text-sm text-destructive">{error ?? 'Customer not found.'}</p>;
  }

  return (
    <CustomerDetailView
      customer={data}
      onCustomerUpdated={() => {
        void refresh();
      }}
    />
  );
}

function CustomerDetailSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading customer">
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20" />
        ))}
      </div>

      <div className={cn('grid items-start gap-3', ORDER_DETAIL_SIDEBAR_GRID_CLASS)}>
        <div className="space-y-3">
          <Card className="gap-0 py-0 shadow-none">
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <Skeleton className="h-4 w-28" />
            </CardHeader>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid items-start gap-3 lg:grid-cols-2">
            <Card className="gap-0 py-0 shadow-none">
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <Skeleton className="h-4 w-20" />
              </CardHeader>
              <CardContent className="space-y-2 p-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-52" />
                    </div>
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card className="gap-0 py-0 shadow-none">
              <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent className="space-y-3 p-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
          <Skeleton className="h-24 w-full" />
        </div>

        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Card className="gap-0 py-0 shadow-none">
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <Skeleton className="h-4 w-32" />
            </CardHeader>
            <CardContent className="space-y-2 p-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
