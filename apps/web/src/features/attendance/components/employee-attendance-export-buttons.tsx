'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendancePeriodSummary,
} from '@laam/types';
import { Download } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  buildEmployeeAttendancePdf,
  downloadEmployeeAttendanceExcel,
  employeeAttendanceFilename,
} from '@/features/attendance/lib/employee-attendance-export';
import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import { downloadPdfBlob } from '@/features/reports/lib/cancelled-orders-pdf';

export function EmployeeAttendanceExportButtons({
  disabled,
  employeeName,
  employeeCode,
  department,
  designation,
  from,
  to,
  rows,
  loadRows,
  summary,
}: {
  disabled?: boolean;
  employeeName: string;
  employeeCode: string;
  department?: string | null;
  designation?: string | null;
  from: string;
  to: string;
  rows?: AttendanceDailyRow[];
  /** Fetch the full filtered range only when the user exports. */
  loadRows?: () => Promise<AttendanceDailyRow[]>;
  summary?: AttendancePeriodSummary | null;
}) {
  const brand = useBrand();
  const [exporting, setExporting] = React.useState(false);

  async function exportFile(format: 'pdf' | 'excel') {
    setExporting(true);
    const toastId = toast.loading(
      format === 'pdf' ? 'Preparing PDF…' : 'Preparing Excel…',
    );
    try {
      const exportRows = loadRows ? await loadRows() : (rows ?? []);
      if (!exportRows.length) {
        toast.error('No attendance rows to export', { id: toastId });
        return;
      }
      const input = {
        employeeName,
        employeeCode,
        department,
        designation,
        from,
        to,
        rows: exportRows,
        summary,
        brandName: brand.name,
        logoUrl: lightModeLogoUrl(brand.logos.light),
      };
      if (format === 'excel') {
        downloadEmployeeAttendanceExcel(input);
      } else {
        const blob = await buildEmployeeAttendancePdf(input);
        downloadPdfBlob(
          blob,
          `${employeeAttendanceFilename({ employeeCode, from, to })}.pdf`,
        );
      }
      toast.success(format === 'pdf' ? 'PDF ready' : 'Excel ready', {
        id: toastId,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to export attendance',
        { id: toastId },
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || exporting || (!loadRows && (rows?.length ?? 0) === 0)}
        onClick={() => void exportFile('pdf')}
      >
        <Download className="size-3.5" />
        PDF
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || exporting || (!loadRows && (rows?.length ?? 0) === 0)}
        onClick={() => void exportFile('excel')}
      >
        <Download className="size-3.5" />
        Excel
      </Button>
    </div>
  );
}
