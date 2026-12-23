'use client';

import { ReasonOrdersReportPage } from '@/features/reports/components/reason-orders-report-page';
import {
  buildOnHoldOrdersPdf,
  onHoldOrdersPdfName,
  onHoldOrdersShareText,
} from '@/features/reports/lib/cancelled-orders-pdf';

export function OnHoldOrdersReportPage() {
  return (
    <ReasonOrdersReportPage
      config={{
        view: 'on-hold-orders',
        title: 'On Hold Orders Report',
        description: 'On hold orders grouped by reason.',
        endpoint: '/crm/reports/on-hold-orders',
        emptyMessage: 'No on hold orders in this period.',
        totalLabel: 'Total on hold',
        buildPdf: buildOnHoldOrdersPdf,
        pdfName: onHoldOrdersPdfName,
        shareText: onHoldOrdersShareText,
      }}
    />
  );
}
