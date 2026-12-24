'use client';

import * as React from 'react';
import type { AttendanceReport } from '@laam/types';
import { Download } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';

import { CrmDataTablePagination } from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AttendanceReportSheet } from '@/features/attendance/components/attendance-report-sheet';
import { buildAttendanceReportPdf } from '@/features/attendance/lib/attendance-report-pdf';
import { attendanceReportExcelSheet } from '@/features/attendance/lib/attendance-report-sheet';
import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import { downloadPdfBlob } from '@/features/reports/lib/cancelled-orders-pdf';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { downloadStyledExcel } from '@/lib/export-csv';

const REPORT_PAGE_SIZE = 20;

export function AttendanceReportPanel({
  from,
  to,
  onRangeChange,
  departments: selectedDepartments,
  onDepartmentsChange,
  teamIds,
  onTeamIdsChange,
  search,
  onSearchChange,
  refreshKey = 0,
}: {
  from: string;
  to: string;
  onRangeChange: (from: string, to: string) => void;
  departments: string[];
  onDepartmentsChange: (value: string[]) => void;
  teamIds: string[];
  onTeamIdsChange: (value: string[]) => void;
  search: string;
  onSearchChange: (value: string) => void;
  refreshKey?: number;
}) {
  const brand = useBrand();
  const departmentKey = selectedDepartments.join('\u0000');
  const teamKey = teamIds.join('\u0000');
  const [debouncedSearch, setDebouncedSearch] = React.useState(search.trim());
  const [report, setReport] = React.useState<AttendanceReport | null>(null);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [departments, setDepartments] = React.useState<string[]>([]);
  const [teams, setTeams] = React.useState<Array<{ id: string; name: string }>>([]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    void attendanceApi
      .getReportFilters()
      .then((filters) => {
        setDepartments(filters.departments);
        setTeams(filters.teams);
      })
      .catch(() => {
        setDepartments([]);
        setTeams([]);
      });
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void attendanceApi
      .getReport({
        from,
        to,
        departments: departmentKey ? departmentKey.split('\u0000') : undefined,
        teamIds: teamKey ? teamKey.split('\u0000') : undefined,
        q: debouncedSearch || undefined,
      })
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .catch((error) => {
        if (!cancelled) {
          setReport(null);
          toast.error(
            error instanceof Error ? error.message : 'Failed to load attendance report',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [from, to, departmentKey, teamKey, debouncedSearch, refreshKey]);

  React.useEffect(() => {
    setPage(1);
  }, [from, to, departmentKey, teamKey, debouncedSearch]);

  const totalEmployees = report?.employees.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalEmployees / REPORT_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visibleReport = report
    ? {
        ...report,
        employees: report.employees.slice(
          (safePage - 1) * REPORT_PAGE_SIZE,
          safePage * REPORT_PAGE_SIZE,
        ),
      }
    : null;

  const range = rangeFromISO(from, to);
  const teamNames = teamIds
    .map((id) => teams.find((team) => team.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const filterLabel = [
    selectedDepartments.length ? selectedDepartments.join(', ') : 'All departments',
    teamNames.length ? teamNames.join(', ') : 'All teams',
  ].join(' · ');
  const periodLabel = `${from} – ${to}`;

  function applyRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    onRangeChange(iso.from, iso.to);
  }

  async function exportSheet(format: 'pdf' | 'excel') {
    if (!report) return;
    setExporting(true);
    const toastId = toast.loading(
      format === 'pdf' ? 'Preparing PDF…' : 'Preparing Excel…',
    );
    try {
      if (format === 'excel') {
        const sheet = attendanceReportExcelSheet(report);
        downloadStyledExcel(
          `attendance-report-${from}_${to}`,
          sheet.headers,
          sheet.rows,
          sheet.columnWidths,
        );
      } else {
        const blob = await buildAttendanceReportPdf({
          report,
          brandName: brand.name,
          logoUrl: lightModeLogoUrl(brand.logos.light),
          generatedAt: new Date(),
          periodLabel,
          filterLabel,
        });
        downloadPdfBlob(blob, `attendance-report-${from}_${to}.pdf`);
      }
      toast.success(format === 'pdf' ? 'PDF ready' : 'Excel ready', { id: toastId });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to download attendance report',
        { id: toastId },
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.1fr)_minmax(160px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)_auto]">
        <FormField label="Date range" className="min-w-0">
          <DateRangePicker
            value={range}
            onChange={applyRange}
            allowAllTime={false}
            placeholder="Select range"
            align="start"
          />
        </FormField>
        <FormField label="Department" className="min-w-0">
          <FormMultiSelect
            value={selectedDepartments}
            onChange={onDepartmentsChange}
            placeholder="All"
            searchPlaceholder="Search departments…"
            options={departments.map((label) => ({ value: label, label }))}
            portal
          />
        </FormField>
        <FormField label="Team" className="min-w-0">
          <FormMultiSelect
            value={teamIds}
            onChange={onTeamIdsChange}
            placeholder="All"
            searchPlaceholder="Search teams…"
            options={teams.map((team) => ({ value: team.id, label: team.name }))}
            portal
          />
        </FormField>
        <FormField label="Search" className="min-w-0">
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Name or ID"
          />
        </FormField>
        <div className="flex gap-2 pb-0.5 sm:col-span-2 xl:col-span-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!report || exporting || loading}
            onClick={() => void exportSheet('pdf')}
          >
            <Download className="size-3.5" />
            PDF
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!report || exporting || loading}
            onClick={() => void exportSheet('excel')}
          >
            <Download className="size-3.5" />
            Excel
          </Button>
        </div>
      </div>
      <AttendanceReportSheet report={visibleReport} loading={loading} />
      {!loading && totalEmployees > 0 ? (
        <CrmDataTablePagination
          page={safePage}
          pageSize={REPORT_PAGE_SIZE}
          total={totalEmployees}
          onPageChange={setPage}
          className="rounded-md border border-border/70"
        />
      ) : null}
    </div>
  );
}
