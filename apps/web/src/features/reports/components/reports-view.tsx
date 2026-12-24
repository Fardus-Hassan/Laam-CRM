'use client';

import { useSearchParams } from 'next/navigation';

import { CancelledOrdersReportPage } from '@/features/reports/components/cancelled-orders-report-page';
import { OnHoldOrdersReportPage } from '@/features/reports/components/on-hold-orders-report-page';
import { UnreachableOrdersReportPage } from '@/features/reports/components/unreachable-orders-report-page';
import { CourierReportPage } from '@/features/reports/components/courier-report-page';
import { AttendanceReportPage } from '@/features/reports/components/attendance-report-page';

export function ReportsView() {
  const view = useSearchParams().get('view');
  if (view === 'on-hold-orders') return <OnHoldOrdersReportPage />;
  if (view === 'unreachable-orders') return <UnreachableOrdersReportPage />;
  if (view === 'courier') return <CourierReportPage />;
  if (view === 'attendance') return <AttendanceReportPage />;
  return <CancelledOrdersReportPage />;
}
