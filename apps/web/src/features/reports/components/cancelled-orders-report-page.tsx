'use client';

import { ReasonOrdersReportPage } from '@/features/reports/components/reason-orders-report-page';
import {
  buildCancelledOrdersPdf,
  cancelledOrdersPdfName,
  cancelledOrdersShareText,
} from '@/features/reports/lib/cancelled-orders-pdf';

export function CancelledOrdersReportPage() {
  return (
    <ReasonOrdersReportPage
      config={{
        view: 'cancelled-orders',
        title: 'Cancelled Orders Report',
        description: 'Cancelled orders grouped by reason.',
        endpoint: '/crm/reports/cancelled-orders',
        emptyMessage: 'No cancelled orders in this period.',
        totalLabel: 'Total cancelled',
        buildPdf: buildCancelledOrdersPdf,
        pdfName: cancelledOrdersPdfName,
        shareText: cancelledOrdersShareText,
      }}
    />
  );
}
