'use client';

import * as React from 'react';
import type {
  AttendanceDailyRow,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendanceReport,
} from '@laam/types';
import { ATTENDANCE_MAX_RANGE_DAYS } from '@laam/types';
import { Download } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';

import { clampCrmPageSize, CrmDataTablePagination } from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AttendanceDailyTable,
  AttendanceSummaryCards,
  ATTENDANCE_TIMEZONE,
  attendanceRangeDayCount,
  filterAttendanceRows,
  todayInTimeZone,
  type AttendanceStatusFilter,
  toApiAttendanceDailyStatus,
} from '@/features/attendance/components/attendance-shared';
import { AttendanceReportSheet } from '@/features/attendance/components/attendance-report-sheet';
import { EmployeeAttendanceExportButtons } from '@/features/attendance/components/employee-attendance-export-buttons';
import { fetchAllDailyRows } from '@/features/attendance/lib/attendance-daily-pages';
import { buildAttendanceReportPdf } from '@/features/attendance/lib/attendance-report-pdf';
import { attendanceReportExcelSheet } from '@/features/attendance/lib/attendance-report-sheet';
import { lightModeLogoUrl } from '@/features/brand/lib/pdf-logo';
import { useBrand } from '@/features/brand/providers/brand-provider';
import { downloadPdfBlob } from '@/features/reports/lib/cancelled-orders-pdf';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { downloadStyledExcel } from '@/lib/export-csv';

const DEFAULT_REPORT_PAGE_SIZE = 20;

async function listReportEmployees() {
  const items: AttendanceEmployee[] = [];
  let page = 1;
  let total = 0;
  do {
    const result = await attendanceApi.listEmployeesPaged({
      page,
      pageSize: 200,
      status: 'active',
      sortBy: 'name',
      sortDir: 'asc',
    });
    items.push(...result.items);
    total = result.total;
    page += 1;
  } while (items.length < total && page <= 20);
  return items;
}

function tableTo(to: string) {
  const today = todayInTimeZone(ATTENDANCE_TIMEZONE);
  return to > today ? today : to;
}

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
  const [pageSize, setPageSize] = React.useState(DEFAULT_REPORT_PAGE_SIZE);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);
  const [departments, setDepartments] = React.useState<string[]>([]);
  const [teams, setTeams] = React.useState<Array<{ id: string; name: string }>>([]);
  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [employeeId, setEmployeeId] = React.useState('');
  const [detailRows, setDetailRows] = React.useState<AttendanceDailyRow[]>([]);
  const [detailTotal, setDetailTotal] = React.useState(0);
  const [detailPage, setDetailPage] = React.useState(1);
  const [detailPageSize, setDetailPageSize] = React.useState(31);
  const [detailStatus, setDetailStatus] = React.useState<AttendanceStatusFilter>('');
  const [detailSortDir, setDetailSortDir] = React.useState<'asc' | 'desc'>('desc');
  const [detailSummary, setDetailSummary] =
    React.useState<AttendancePeriodSummary | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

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
    void listReportEmployees()
      .then(setEmployees)
      .catch(() => setEmployees([]));
  }, []);

  const employeeOptions = React.useMemo(() => {
    const departmentSet = new Set(selectedDepartments);
    return employees
      .filter((employee) =>
        departmentSet.size
          ? departmentSet.has(employee.department?.trim() || '')
          : true,
      )
      .map((employee) => ({
        value: employee.id,
        label: employee.name,
        description: employee.employeeCode?.trim() || employee.devicePin,
      }));
  }, [employees, selectedDepartments]);

  React.useEffect(() => {
    if (!employeeId) return;
    if (employeeOptions.some((option) => option.value === employeeId)) return;
    setEmployeeId('');
  }, [employeeId, employeeOptions]);

  React.useEffect(() => {
    if (employeeId) return;
    let cancelled = false;
    setLoading(true);
    void attendanceApi
      .getReport({
        from,
        to,
        departments: departmentKey ? departmentKey.split('\u0000') : undefined,
        teamIds: teamKey ? teamKey.split('\u0000') : undefined,
        q: debouncedSearch || undefined,
        page,
        pageSize,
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
  }, [employeeId, from, to, departmentKey, teamKey, debouncedSearch, page, pageSize, refreshKey]);

  const detailTo = tableTo(to);

  React.useEffect(() => {
    if (!employeeId) {
      setDetailRows([]);
      setDetailTotal(0);
      setDetailSummary(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    void Promise.all([
      attendanceApi.summary(from, to, { employeeId }),
      detailTo < from
        ? Promise.resolve({ items: [], total: 0, page: 1, pageSize: detailPageSize })
        : attendanceApi.listDailyPaged({
            from,
            to: detailTo,
            employeeId,
            status: toApiAttendanceDailyStatus(detailStatus),
            page: detailPage,
            pageSize: detailPageSize,
            sortDir: detailSortDir,
          }),
    ])
      .then(([summary, daily]) => {
        if (cancelled) return;
        setDetailSummary(summary);
        setDetailRows(daily.items);
        setDetailTotal(daily.total);
      })
      .catch((error) => {
        if (!cancelled) {
          setDetailRows([]);
          setDetailTotal(0);
          setDetailSummary(null);
          toast.error(
            error instanceof Error
              ? error.message
              : 'Failed to load employee attendance',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    employeeId,
    from,
    to,
    detailTo,
    detailPage,
    detailPageSize,
    detailStatus,
    detailSortDir,
    refreshKey,
  ]);

  React.useEffect(() => {
    setPage(1);
    setDetailPage(1);
  }, [from, to, departmentKey, teamKey, debouncedSearch, employeeId, detailStatus, detailSortDir]);

  const selectedEmployee = employees.find((employee) => employee.id === employeeId);
  const totalEmployees = report?.total ?? 0;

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
    if (attendanceRangeDayCount(iso.from, iso.to) > ATTENDANCE_MAX_RANGE_DAYS) {
      toast.error(`Pick a range of up to ${ATTENDANCE_MAX_RANGE_DAYS} days.`);
      return;
    }
    onRangeChange(iso.from, iso.to);
  }

  async function exportSheet(format: 'pdf' | 'excel') {
    setExporting(true);
    const toastId = toast.loading(
      format === 'pdf' ? 'Preparing PDF…' : 'Preparing Excel…',
    );
    try {
      const fullReport = await attendanceApi.getReport({
        from,
        to,
        departments: departmentKey ? departmentKey.split('\u0000') : undefined,
        teamIds: teamKey ? teamKey.split('\u0000') : undefined,
        q: debouncedSearch || undefined,
      });
      if (!fullReport.employees.length) {
        toast.error('No attendance rows to export', { id: toastId });
        return;
      }
      if (format === 'excel') {
        const sheet = attendanceReportExcelSheet(fullReport);
        downloadStyledExcel(
          `attendance-report-${from}_${to}`,
          sheet.headers,
          sheet.rows,
          sheet.columnWidths,
        );
      } else {
        const blob = await buildAttendanceReportPdf({
          report: fullReport,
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

  async function loadDetailExportRows() {
    if (!employeeId || detailTo < from) return [];
    const rows = await fetchAllDailyRows({
      from,
      to: detailTo,
      employeeId,
      status: toApiAttendanceDailyStatus(detailStatus),
      sortDir: detailSortDir,
    });
    return filterAttendanceRows(rows, {
      today: todayInTimeZone(ATTENDANCE_TIMEZONE),
      status: detailStatus,
      search: '',
      hideFuture: true,
    });
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
        <FormField label="Employee" className="min-w-0">
          <FormSelect
            value={employeeId}
            onChange={setEmployeeId}
            placeholder="All employees"
            searchPlaceholder="Search employee…"
            options={[
              { value: '', label: 'All employees' },
              ...employeeOptions,
            ]}
            portal
          />
        </FormField>
        {employeeId ? null : (
          <FormField label="Search" className="min-w-0">
            <Input
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Name or ID"
            />
          </FormField>
        )}
        <div className="flex gap-2 pb-0.5">
          {employeeId && selectedEmployee ? (
            <EmployeeAttendanceExportButtons
              disabled={detailLoading}
              employeeName={selectedEmployee.name}
              employeeCode={
                selectedEmployee.employeeCode?.trim() || selectedEmployee.devicePin
              }
              department={selectedEmployee.department}
              designation={selectedEmployee.designation}
              from={from}
              to={to}
              loadRows={loadDetailExportRows}
              summary={detailSummary}
            />
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={exporting || loading}
                onClick={() => void exportSheet('pdf')}
              >
                <Download className="size-3.5" />
                PDF
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={exporting || loading}
                onClick={() => void exportSheet('excel')}
              >
                <Download className="size-3.5" />
                Excel
              </Button>
            </>
          )}
        </div>
      </div>
      {employeeId ? (
        <div className="space-y-3">
          <AttendanceSummaryCards
            summary={detailSummary}
            loading={detailLoading}
          />
          <AttendanceDailyTable
            mode="server"
            rows={detailRows}
            total={detailTotal}
            page={detailPage}
            pageSize={detailPageSize}
            search=""
            status={detailStatus}
            sortDir={detailSortDir}
            onSearchChange={() => undefined}
            onStatusChange={setDetailStatus}
            onPageChange={setDetailPage}
            onPageSizeChange={(size) => {
              setDetailPageSize(clampCrmPageSize(size, 31));
              setDetailPage(1);
            }}
            onSortDirChange={setDetailSortDir}
            timezone={ATTENDANCE_TIMEZONE}
            showEmployee={false}
            showSearch={false}
            enableExport={false}
            isLoading={detailLoading}
          />
        </div>
      ) : (
        <>
          <AttendanceReportSheet report={report} loading={loading} />
          {!loading && totalEmployees > 0 ? (
            <CrmDataTablePagination
              page={page}
              pageSize={pageSize}
              total={totalEmployees}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(clampCrmPageSize(size, DEFAULT_REPORT_PAGE_SIZE));
                setPage(1);
              }}
              className="rounded-md border border-border/70"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
