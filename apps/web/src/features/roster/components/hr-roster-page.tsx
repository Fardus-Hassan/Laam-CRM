'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  RosterAssignment,
  RosterBoard,
  RosterMismatchItem,
  RosterOnDutyItem,
  ShiftTemplate,
} from '@laam/types';
import {
  AlertTriangle,
  CalendarDays,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Moon,
  Paintbrush,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import type { DateRange } from 'react-day-picker';

import { Can } from '@/components/auth/can';
import {
  buildVisibleExport,
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  ReportColumnsMenu,
  type ExportColumnDef,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  formatHmAmPm,
  monthRange,
  recentDateRange,
  todayInTimeZone,
} from '@/features/attendance/components/attendance-shared';
import {
  LeaveSegmentedControl,
} from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rosterApi } from '@/features/roster/api/roster-api';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { downloadTable, type TableExportFormat } from '@/lib/export-csv';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { cn } from '@/lib/utils';

type RosterExportRow = {
  employeeName: string;
  devicePin: string;
  department: string;
  date: string;
  shift: string;
  status: string;
};

const ROSTER_EXPORT_COLUMNS: ExportColumnDef<RosterExportRow>[] = [
  {
    id: 'employee',
    label: 'Employee',
    locked: true,
    value: (r) => r.employeeName,
  },
  { id: 'pin', label: 'PIN', value: (r) => r.devicePin },
  { id: 'department', label: 'Department', value: (r) => r.department },
  { id: 'date', label: 'Date', locked: true, value: (r) => r.date },
  { id: 'shift', label: 'Shift', value: (r) => r.shift },
  { id: 'status', label: 'Status', value: (r) => r.status },
];

type Tab = 'board' | 'on_duty' | 'mismatches' | 'shifts';

/** Inclusive day cap for board + flat export (avoids year-span PDF bloat). */
const MAX_ROSTER_RANGE_DAYS = 62;

function eachYmd(from: string, to: string): string[] {
  const out: string[] = [];
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const d = new Date(t);
    out.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    );
  }
  return out;
}

function weekdayShort(ymd: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(new Date(`${ymd}T12:00:00.000Z`));
}

function dayNum(ymd: string): string {
  return ymd.slice(8);
}

function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function cellLabel(a: RosterAssignment | null | undefined): string {
  if (!a) return '—';
  if (a.isOff) return 'Off';
  if (a.shiftTemplateCode) return a.shiftTemplateCode.slice(0, 3).toUpperCase();
  if (a.effectiveStartTime && a.effectiveEndTime) {
    return `${a.effectiveStartTime}`;
  }
  return 'Duty';
}

function cellTitle(a: RosterAssignment | null | undefined): string {
  if (!a) return 'Unassigned — click to set';
  const picked = a.source === 'employee' ? "Employee's own pick · " : '';
  if (a.isOff) return picked + (a.note ? `Off — ${a.note}` : 'Rostered off');
  const hours =
    a.effectiveStartTime && a.effectiveEndTime
      ? `${formatHmAmPm(a.effectiveStartTime)} – ${formatHmAmPm(a.effectiveEndTime)}`
      : '';
  const name = a.shiftTemplateName || (a.source === 'employee' ? 'Office hours' : 'Custom hours');
  return picked + (a.note ? `${name} · ${hours} · ${a.note}` : `${name} · ${hours}`);
}

/** Compact shift text for CSV/PDF (not the board tooltip). */
function exportShiftLabel(a: RosterAssignment | null | undefined): string {
  if (!a) return '';
  if (a.isOff) return a.note ? `Off · ${a.note}` : 'Off';
  const name =
    a.shiftTemplateName ||
    a.shiftTemplateCode ||
    (a.source === 'employee' ? 'Office hours' : 'Custom hours');
  const hours =
    a.effectiveStartTime && a.effectiveEndTime
      ? `${formatHmAmPm(a.effectiveStartTime)}–${formatHmAmPm(a.effectiveEndTime)}`
      : '';
  const own = a.source === 'employee' ? 'own pick' : '';
  return [name, hours, own, a.note].filter(Boolean).join(' · ');
}

export function HrRosterPage() {
  const { can } = usePermissions();
  const canManage = can('attendance.manage') || can('settings.manage');
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth);
  const [tab, setTab] = React.useState<Tab>('board');
  const [board, setBoard] = React.useState<RosterBoard | null>(null);
  const [onDuty, setOnDuty] = React.useState<RosterOnDutyItem[]>([]);
  const [mismatches, setMismatches] = React.useState<RosterMismatchItem[]>([]);
  const [templates, setTemplates] = React.useState<ShiftTemplate[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [paintMode, setPaintMode] = React.useState<
    null | 'off' | 'clear' | string
  >(null);
  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  /** Board view filter: which shift (or off / empty) to highlight. */
  const [boardShiftFilter, setBoardShiftFilter] = React.useState<string>('all');
  const [boardPage, setBoardPage] = React.useState(1);
  const [boardPageSize, setBoardPageSize] = React.useState(25);
  const [dutyDate, setDutyDate] = React.useState(todayInTimeZone());
  const [shiftForm, setShiftForm] = React.useState({
    name: '',
    code: '',
    startTime: '09:00',
    endTime: '17:00',
    bufferMinutes: '10',
    color: '#0F766E',
  });
  const [savingShift, setSavingShift] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<ShiftTemplate | null>(null);
  const [editForm, setEditForm] = React.useState({
    name: '',
    startTime: '09:00',
    endTime: '17:00',
    bufferMinutes: '10',
    color: '#0F766E',
  });
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [showHiddenShifts, setShowHiddenShifts] = React.useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();

  const monthBounds = React.useMemo(() => monthRange(yearMonth), [yearMonth]);
  /** Fast default: last 14 days (month picker still expands to full month). */
  const [rangeFrom, setRangeFrom] = React.useState(
    () => recentDateRange(14).from,
  );
  const [rangeTo, setRangeTo] = React.useState(() => recentDateRange(14).to);
  const [exportIncludeEmpty, setExportIncludeEmpty] = React.useState(false);
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.roster.hiddenColumns',
    ['department'],
  );
  const rosterBrand = useReportBrand('Roster');
  const dateRange = React.useMemo(
    () => rangeFromISO(rangeFrom, rangeTo),
    [rangeFrom, rangeTo],
  );
  const dates = React.useMemo(
    () => eachYmd(rangeFrom, rangeTo),
    [rangeFrom, rangeTo],
  );
  const today = todayInTimeZone();

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    setBoardPage(1);
  }, [rangeFrom, rangeTo, debouncedQuery]);

  function applyMonth(ym: string) {
    setYearMonth(ym);
    const bounds = monthRange(ym);
    setRangeFrom(bounds.from);
    setRangeTo(bounds.to);
  }

  function applyBoardRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) return;
    const dayCount = eachYmd(iso.from, iso.to).length;
    if (dayCount > MAX_ROSTER_RANGE_DAYS) {
      toast.error(
        `Date range max ${MAX_ROSTER_RANGE_DAYS} days — pick a shorter range`,
      );
      return;
    }
    setRangeFrom(iso.from);
    setRangeTo(iso.to);
    setYearMonth(iso.from.slice(0, 7));
  }

  const refreshBoard = React.useCallback(async () => {
    setLoading(true);
    try {
      const b = await rosterApi.getBoard(rangeFrom, rangeTo, {
        q: debouncedQuery || undefined,
        page: boardPage,
        pageSize: boardPageSize,
      });
      setBoard(b);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load roster');
    } finally {
      setLoading(false);
    }
  }, [rangeFrom, rangeTo, debouncedQuery, boardPage, boardPageSize]);

  const refreshSidePanels = React.useCallback(async () => {
    try {
      const [duty, miss, t] = await Promise.all([
        rosterApi.onDuty(dutyDate),
        rosterApi.mismatches(dutyDate),
        rosterApi.listTemplates(),
      ]);
      setOnDuty(duty);
      setMismatches(miss);
      setTemplates(t);
    } catch {
      // Side panels are best-effort; board still usable.
    }
  }, [dutyDate]);

  const refresh = React.useCallback(async () => {
    await Promise.all([refreshBoard(), refreshSidePanels()]);
  }, [refreshBoard, refreshSidePanels]);

  React.useEffect(() => {
    void refreshBoard();
  }, [refreshBoard]);

  React.useEffect(() => {
    void refreshSidePanels();
  }, [refreshSidePanels]);

  const boardEmployees = board?.employees ?? [];
  const boardTotal = board?.total ?? 0;
  const assignedCount = board?.assignmentCount ?? 0;

  async function handleRosterExport(
    format: TableExportFormat,
    brand = rosterBrand,
  ) {
    const dayList = eachYmd(rangeFrom, rangeTo);
    if (dayList.length > MAX_ROSTER_RANGE_DAYS) {
      toast.error(
        `Date range max ${MAX_ROSTER_RANGE_DAYS} days — pick a shorter range`,
      );
      return;
    }
    const toastId = toast.loading('Preparing roster export…');
    try {
      const pageSize = 100;
      const allEmps: NonNullable<RosterBoard['employees']> = [];
      let page = 1;
      let total = Number.POSITIVE_INFINITY;
      while (allEmps.length < total) {
        const b = await rosterApi.getBoard(rangeFrom, rangeTo, {
          q: debouncedQuery || undefined,
          page,
          pageSize,
        });
        total = b.total;
        allEmps.push(...b.employees);
        if (!b.employees.length) break;
        page += 1;
        if (page > 100) break;
      }
      const truncated = allEmps.length < total;
      const rows: RosterExportRow[] = [];
      for (const emp of allEmps) {
        for (const d of dayList) {
          const a = emp.days[d];
          if (boardShiftFilter !== 'all' && !cellMatchesBoardFilter(a)) {
            continue;
          }
          const status = a ? (a.isOff ? 'off' : 'shift') : 'empty';
          // Board "empty" highlight implies those cells must export.
          if (
            !exportIncludeEmpty &&
            status === 'empty' &&
            boardShiftFilter !== 'empty'
          ) {
            continue;
          }
          rows.push({
            employeeName: emp.employeeName,
            devicePin: emp.devicePin,
            department: emp.department ?? '',
            date: d,
            shift: exportShiftLabel(a),
            status,
          });
        }
      }
      if (!rows.length) {
        toast.error(
          boardShiftFilter !== 'all'
            ? 'No cells match the board filter — clear highlight or enable “Include empty”'
            : exportIncludeEmpty
              ? 'Nothing to export'
              : 'No assigned/off cells — enable “Include empty” or assign shifts',
          { id: toastId },
        );
        return;
      }
      const bundle = buildVisibleExport(
        ROSTER_EXPORT_COLUMNS,
        hiddenColumns,
        rows,
      );
      downloadTable(
        `roster-${rangeFrom}_${rangeTo}`,
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        truncated
          ? `Exported ${rows.length} cell(s) from ${allEmps.length} of ${total} employees (narrow search if needed)`
          : format === 'pdf'
            ? `PDF ready · ${rows.length} cell(s)`
            : `${format.toUpperCase()} · ${rows.length} cell(s)`,
        { id: toastId },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed', {
        id: toastId,
      });
    }
  }

  async function applyCell(
    employeeId: string,
    date: string,
    current: RosterAssignment | null | undefined,
  ) {
    if (!canManage) return;
    if (!paintMode) {
      toast.message('Pick a paint tool (shift / off / clear) first');
      return;
    }
    if (
      paintMode === 'clear' &&
      current?.source === 'employee' &&
      current.id.startsWith('pref:')
    ) {
      toast.message(
        "This is the employee's own pick from My profile. Paint a shift or Off to override this day.",
      );
      return;
    }
    const key = `${employeeId}:${date}`;
    setBusyKey(key);
    try {
      if (paintMode === 'clear') {
        await rosterApi.deleteAssignment(employeeId, date);
      } else if (paintMode === 'off') {
        await rosterApi.upsertAssignment({
          employeeId,
          date,
          isOff: true,
        });
      } else {
        await rosterApi.upsertAssignment({
          employeeId,
          date,
          shiftTemplateId: paintMode,
          isOff: false,
        });
      }
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update cell');
    } finally {
      setBusyKey(null);
    }
  }

  async function copyPreviousWeek() {
    if (!canManage) return;
    const sourceFrom = addDays(rangeFrom, -7);
    const sourceTo = addDays(rangeFrom, -1);
    try {
      const res = await rosterApi.copyRange({
        sourceFrom,
        sourceTo,
        targetFrom: rangeFrom,
      });
      toast.success(
        res.copied
          ? `Copied ${res.copied} assignment${res.copied === 1 ? '' : 's'} from prior week`
          : 'Nothing to copy from the prior week',
      );
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Copy failed');
    }
  }

  async function createShift(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    const buffer = Number(shiftForm.bufferMinutes);
    if (!Number.isFinite(buffer) || buffer < 0 || buffer > 180) {
      toast.error('Buffer time must be 0–180 minutes');
      return;
    }
    setSavingShift(true);
    try {
      await rosterApi.createTemplate({
        name: shiftForm.name.trim(),
        code: shiftForm.code.trim().toLowerCase(),
        startTime: shiftForm.startTime,
        endTime: shiftForm.endTime,
        bufferMinutes: Math.round(buffer),
        color: shiftForm.color,
      });
      toast.success('Shift template created');
      setShiftForm({
        name: '',
        code: '',
        startTime: '09:00',
        endTime: '17:00',
        bufferMinutes: '10',
        color: '#0F766E',
      });
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create shift');
    } finally {
      setSavingShift(false);
    }
  }

  async function toggleTemplateActive(t: ShiftTemplate) {
    if (!canManage) return;
    try {
      if (t.isActive) {
        const saved = await rosterApi.deactivateTemplate(t.id);
        const kept = saved.pickedByEmployees ?? 0;
        toast.success(
          kept > 0
            ? `${t.name} hidden — already-used days stay; ${kept} employee pick${kept === 1 ? '' : 's'} keep it until they change`
            : `${t.name} hidden — won’t appear for new assignments`,
        );
      } else {
        await rosterApi.updateTemplate(t.id, { isActive: true });
        toast.success(`${t.name} unhidden`);
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  }

  function openEdit(t: ShiftTemplate) {
    setEditTarget(t);
    setEditForm({
      name: t.name,
      startTime: t.startTime,
      endTime: t.endTime,
      bufferMinutes: String(t.bufferMinutes ?? 10),
      color: t.color || '#64748b',
    });
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !editTarget) return;
    if (!editTarget.usedOnPastDays && editForm.startTime === editForm.endTime) {
      toast.error('Start and end time must differ');
      return;
    }
    const buffer = Number(editForm.bufferMinutes);
    if (!Number.isFinite(buffer) || buffer < 0 || buffer > 180) {
      toast.error('Buffer time must be 0–180 minutes');
      return;
    }
    setSavingEdit(true);
    try {
      await rosterApi.updateTemplate(editTarget.id, {
        name: editForm.name.trim(),
        color: editForm.color,
        bufferMinutes: Math.round(buffer),
        ...(editTarget.usedOnPastDays
          ? {}
          : { startTime: editForm.startTime, endTime: editForm.endTime }),
      });
      toast.success('Shift updated');
      setEditTarget(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update shift');
    } finally {
      setSavingEdit(false);
    }
  }

  async function deleteShift(t: ShiftTemplate) {
    if (!canManage) return;
    const rosterDays = t.usedInRosterDays ?? 0;
    const prefs = t.usedInEmployeePrefs ?? 0;
    const uses = rosterDays + prefs;
    const ok = await confirm({
      title: `Delete ${t.name}?`,
      description:
        uses > 0
          ? [
              `This shift is used in ${rosterDays} roster day(s) and ${prefs} employee pick(s).`,
              '',
              'Risks if you delete:',
              '• Those days lose this shift and fall back to default office hours',
              '• Late / absent for those days may change when attendance is recalculated',
              '• Employee “My roster” picks using this shift are cleared',
              '• This cannot be undone',
              '',
              'Prefer Hide if you only want to stop new use.',
            ].join('\n')
          : 'This shift is not used anywhere. It will be removed permanently.',
      confirmLabel: 'Delete permanently',
      destructive: true,
      confirmText: 'delete',
    });
    if (!ok) return;
    setDeletingId(t.id);
    try {
      const result = await rosterApi.deleteTemplate(t.id);
      const cleared =
        (result.clearedRosterDays ?? 0) + (result.clearedEmployeePrefs ?? 0);
      toast.success(
        cleared > 0
          ? `${t.name} deleted — ${cleared} linked day/pick(s) now use default hours`
          : `${t.name} deleted`,
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete shift');
      await refresh();
    } finally {
      setDeletingId(null);
    }
  }

  const activeTemplates = templates.filter((t) => t.isActive);
  const hiddenTemplates = templates.filter((t) => !t.isActive);

  function cellMatchesBoardFilter(a: RosterAssignment | null | undefined) {
    if (boardShiftFilter === 'all') return true;
    if (boardShiftFilter === 'empty') return !a;
    if (boardShiftFilter === 'off') return Boolean(a?.isOff);
    return a?.shiftTemplateId === boardShiftFilter;
  }

  const boardFilterMatchCount = React.useMemo(() => {
    if (boardShiftFilter === 'all' || !board) return 0;
    let n = 0;
    for (const emp of board.employees) {
      for (const d of dates) {
        if (cellMatchesBoardFilter(emp.days[d])) n += 1;
      }
    }
    return n;
    // cellMatchesBoardFilter closes over boardShiftFilter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, dates, boardShiftFilter]);
  const visibleTemplates = showHiddenShifts ? templates : activeTemplates;

  return (
    <PageShell
      title="Roster"
      description="Assign daily shifts, see who is on duty, and catch attendance mismatches before payroll."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Roster' },
      ]}
    >
      <div className={ORDER_PAGE_GAP}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Month">
              <AttendanceMonthPicker value={yearMonth} onChange={applyMonth} />
            </FormField>
            <FormField label="Date range" className="w-auto min-w-[220px]">
              <DateRangePicker
                value={dateRange}
                onChange={applyBoardRange}
                allowAllTime={false}
                disableFuture={false}
                placeholder="Board range"
                align="start"
              />
            </FormField>
            {rangeFrom !== monthBounds.from || rangeTo !== monthBounds.to ? (
              <Badge variant="outline" className="mb-2 font-normal">
                Custom dates · up to {MAX_ROSTER_RANGE_DAYS} days
              </Badge>
            ) : (
              <p className="pb-2 text-[11px] text-muted-foreground">
                Month picks the full month · max {MAX_ROSTER_RANGE_DAYS} days
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ReportColumnsMenu
              label="Columns"
              menuTitle="Show / hide"
              menuHint="PIN & Department also appear on the board. Other fields affect export."
              columns={[
                { id: 'employee', label: 'Employee', locked: true },
                { id: 'pin', label: 'PIN' },
                { id: 'department', label: 'Department' },
                { id: 'date', label: 'Date', locked: true },
                { id: 'shift', label: 'Shift' },
                { id: 'status', label: 'Status' },
              ]}
              hidden={hiddenColumns}
              onHiddenChange={setHiddenColumns}
            />
            <ExportMenu
              filename={`roster-${rangeFrom}_${rangeTo}`}
              title="Roster"
              subtitle={`${rangeFrom} → ${rangeTo}${
                boardShiftFilter === 'all'
                  ? ''
                  : boardShiftFilter === 'empty'
                    ? ' · empty cells'
                    : boardShiftFilter === 'off'
                      ? ' · off days'
                      : ` · ${
                          templates.find((t) => t.id === boardShiftFilter)
                            ?.name ?? 'shift filter'
                        }`
              }`}
              headers={[]}
              rows={[[]]}
              disabled={boardTotal === 0}
              disabledHint={
                boardTotal === 0
                  ? 'No people on the board to export'
                  : undefined
              }
              menuExtra={
                <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                  <Checkbox
                    checked={exportIncludeEmpty}
                    onCheckedChange={(v) => setExportIncludeEmpty(v === true)}
                  />
                  Include empty cells
                </label>
              }
              onExport={(format, brand) =>
                void handleRosterExport(format, brand)
              }
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  More
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/hr/my-roster">My roster</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/hr/attendance">Attendance</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              id: 'people',
              label: 'People',
              value: String(boardTotal || '—'),
              hint: debouncedQuery
                ? 'Matching active employees'
                : 'Active attendance employees',
              icon: Users,
              tone: 'bg-sky-500/10 text-sky-800 dark:text-sky-300',
            },
            {
              id: 'assigned',
              label: 'Cells set',
              value: String(assignedCount),
              hint: 'Assignments this month (matched people)',
              icon: CalendarDays,
              tone: 'bg-[color-mix(in_oklab,var(--brand-primary,#127a3b)_12%,transparent)] text-[var(--brand-primary-dark,#0b4d2a)]',
            },
            {
              id: 'duty',
              label: 'On duty',
              value: String(onDuty.length),
              hint: dutyDate === today ? 'Today' : dutyDate,
              icon: Moon,
              tone: 'bg-indigo-500/10 text-indigo-800 dark:text-indigo-300',
            },
            {
              id: 'mismatch',
              label: 'Mismatches',
              value: String(mismatches.length),
              hint: dutyDate === today ? 'Today' : dutyDate,
              icon: AlertTriangle,
              tone: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
            },
          ].map((item) => (
            <div
              key={item.id}
              className={cn(
                'flex min-h-[108px] flex-col justify-between rounded-xl p-4',
                item.tone,
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium opacity-80">{item.label}</p>
                <item.icon className="size-4 opacity-70" />
              </div>
              <div>
                <p className="text-3xl font-semibold tracking-tight tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1 text-xs opacity-70">{item.hint}</p>
              </div>
            </div>
          ))}
        </div>

        <LeaveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'board', label: 'Board' },
            { value: 'on_duty', label: 'On duty', count: onDuty.length },
            {
              value: 'mismatches',
              label: 'Mismatches',
              count: mismatches.length,
            },
            { value: 'shifts', label: 'Shifts', count: activeTemplates.length },
          ]}
        />

        {tab === 'board' ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Month board</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select a paint tool, then click cells. Roster hours override
                    static employee shift for that day.
                  </p>
                </div>
                <Can permission={['attendance.manage', 'settings.manage']}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => void copyPreviousWeek()}
                  >
                    <Copy className="size-3.5" />
                    Copy prior week into month start
                  </Button>
                </Can>
              </div>
            </CardHeader>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
              <div className="flex flex-wrap items-end gap-2">
                <FormField label="Find people" className="min-w-[180px] flex-1">
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Name, PIN, department"
                  />
                </FormField>
                <FormField
                  label="Shift filter"
                  hint="Highlight only days that use the selected shift (or Off / Empty). Makes it easy to see Morning vs Evening across the month."
                  className="min-w-[180px]"
                >
                  <FormSelect
                    value={boardShiftFilter}
                    onChange={setBoardShiftFilter}
                    options={[
                      { value: 'all', label: 'All shifts' },
                      { value: 'off', label: 'Off days only' },
                      { value: 'empty', label: 'Empty cells only' },
                      ...templates.map((t) => ({
                        value: t.id,
                        label: `${t.name}${t.isActive ? '' : ' (hidden)'}`,
                      })),
                    ]}
                  />
                </FormField>
                {boardShiftFilter !== 'all' ? (
                  <Badge variant="secondary" className="mb-0.5 text-[10px]">
                    {boardFilterMatchCount} matching day
                    {boardFilterMatchCount === 1 ? '' : 's'}
                  </Badge>
                ) : null}
                <Can permission={['attendance.manage', 'settings.manage']}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-muted-foreground">
                      Paint
                    </span>
                    {activeTemplates.map((t) => (
                      <Button
                        key={t.id}
                        type="button"
                        size="sm"
                        variant={paintMode === t.id ? 'default' : 'outline'}
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => setPaintMode(t.id)}
                        title={`${t.name} ${formatHmAmPm(t.startTime)}–${formatHmAmPm(t.endTime)} · buffer ${t.bufferMinutes ?? 10}m`}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: t.color || '#64748b' }}
                        />
                        {t.name}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant={paintMode === 'off' ? 'default' : 'outline'}
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => setPaintMode('off')}
                    >
                      <Moon className="size-3.5" />
                      Off
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={paintMode === 'clear' ? 'default' : 'outline'}
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => setPaintMode('clear')}
                    >
                      <Eraser className="size-3.5" />
                      Clear
                    </Button>
                    <Badge variant="secondary" className="gap-1 text-[10px]">
                      <Paintbrush className="size-3" />
                      {paintMode === 'clear'
                        ? 'Clearing'
                        : paintMode === 'off'
                          ? 'Marking off'
                          : paintMode
                            ? activeTemplates.find((t) => t.id === paintMode)
                                ?.name || 'Painting'
                            : 'Pick a tool'}
                    </Badge>
                  </div>
                </Can>
              </div>

              {!canManage ? (
                <p className="text-xs text-muted-foreground">
                  View only — managers with attendance manage can paint the
                  board.
                </p>
              ) : null}
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-2 rounded-full bg-sky-500" />
                Dashed cell with a blue dot = the employee picked this shift / off day in My
                profile. Painting a cell overrides it for that day.
              </p>

              <div className="overflow-auto rounded-lg border">
                <table className="min-w-max border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted/50">
                      <th className="sticky left-0 z-20 border-b border-r bg-muted/90 px-3 py-2 text-left font-medium backdrop-blur">
                        Employee
                      </th>
                      {dates.map((d) => {
                        const weekend = (board?.weekendDays ?? [5, 6]).includes(
                          new Date(`${d}T12:00:00.000Z`).getUTCDay(),
                        );
                        const holiday = board?.holidays.includes(d);
                        return (
                          <th
                            key={d}
                            className={cn(
                              'border-b px-1 py-2 text-center font-medium',
                              d === today && 'bg-primary/10',
                              weekend && 'text-muted-foreground',
                              holiday && 'text-amber-700 dark:text-amber-400',
                            )}
                            title={d}
                          >
                            <div>{weekdayShort(d)}</div>
                            <div className="tabular-nums">{dayNum(d)}</div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !board ? (
                      <tr>
                        <td
                          colSpan={dates.length + 1}
                          className="px-3 py-8 text-center text-muted-foreground"
                        >
                          Loading roster…
                        </td>
                      </tr>
                    ) : boardEmployees.length === 0 ? (
                      <tr>
                        <td
                          colSpan={dates.length + 1}
                          className="px-3 py-8 text-center text-muted-foreground"
                        >
                          No active attendance employees. Add people under
                          Attendance devices first.
                        </td>
                      </tr>
                    ) : (
                      boardEmployees.map((emp) => (
                        <tr key={emp.employeeId} className="hover:bg-muted/20">
                          <td className="sticky left-0 z-10 border-b border-r bg-background px-3 py-1.5">
                            <div className="max-w-[160px] truncate font-medium">
                              <EmployeeNameLink
                                employeeId={emp.employeeId}
                                name={emp.employeeName}
                              />
                            </div>
                            {!hiddenColumns.has('pin') ||
                            !hiddenColumns.has('department') ? (
                              <div className="text-[10px] text-muted-foreground">
                                {[
                                  !hiddenColumns.has('pin')
                                    ? `PIN ${emp.devicePin}`
                                    : null,
                                  !hiddenColumns.has('department') &&
                                  emp.department
                                    ? emp.department
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            ) : null}
                          </td>
                          {dates.map((d) => {
                            const a = emp.days[d];
                            const weekend = (
                              board?.weekendDays ?? [5, 6]
                            ).includes(
                              new Date(`${d}T12:00:00.000Z`).getUTCDay(),
                            );
                            const holiday = board?.holidays.includes(d);
                            const key = `${emp.employeeId}:${d}`;
                            const filterDim =
                              boardShiftFilter !== 'all' &&
                              !cellMatchesBoardFilter(a);
                            return (
                              <td
                                key={d}
                                className={cn(
                                  'border-b p-0.5 text-center',
                                  weekend && 'bg-muted/30',
                                  holiday && 'bg-amber-500/5',
                                  d === today && 'bg-primary/5',
                                )}
                              >
                                <button
                                  type="button"
                                  disabled={!canManage || busyKey === key}
                                  title={cellTitle(a)}
                                  onClick={() =>
                                    void applyCell(emp.employeeId, d, a)
                                  }
                                  className={cn(
                                    'relative flex h-9 w-11 items-center justify-center rounded-md border text-[10px] font-semibold uppercase tracking-wide transition',
                                    filterDim && 'opacity-20 saturate-0',
                                    !filterDim &&
                                      boardShiftFilter !== 'all' &&
                                      'ring-2 ring-primary/40',
                                    a?.source === 'employee' &&
                                      'border-dashed',
                                    a?.source === 'employee' &&
                                      !filterDim &&
                                      'opacity-80',
                                    !a &&
                                      'border-dashed border-border/70 text-muted-foreground hover:border-foreground/30',
                                    a?.isOff &&
                                      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200',
                                    a &&
                                      !a.isOff &&
                                      'border-transparent text-white shadow-sm',
                                    canManage && 'cursor-pointer',
                                    !canManage && 'cursor-default',
                                    busyKey === key && 'opacity-50',
                                  )}
                                  style={
                                    a && !a.isOff
                                      ? {
                                          backgroundColor:
                                            a.shiftColor || '#0F766E',
                                        }
                                      : undefined
                                  }
                                >
                                  {cellLabel(a)}
                                  {a?.source === 'employee' ? (
                                    <span
                                      aria-hidden
                                      className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-sky-500 ring-1 ring-background"
                                    />
                                  ) : null}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {boardTotal > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                  <span>
                    Showing {(boardPage - 1) * boardPageSize + 1}–
                    {Math.min(boardPage * boardPageSize, boardTotal)} of{' '}
                    {boardTotal} people
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <FormSelect
                      value={String(boardPageSize)}
                      onChange={(v) => {
                        setBoardPageSize(clampCrmPageSize(Number(v), 25));
                        setBoardPage(1);
                      }}
                      options={CRM_PAGE_SIZE_OPTIONS.map((n) => ({
                        value: String(n),
                        label: `${n} / page`,
                      }))}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={boardPage <= 1 || loading}
                      onClick={() => setBoardPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <span className="tabular-nums">
                      Page {boardPage} /{' '}
                      {Math.max(1, Math.ceil(boardTotal / boardPageSize))}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        loading || boardPage * boardPageSize >= boardTotal
                      }
                      onClick={() => setBoardPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {tab === 'on_duty' ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <CardTitle className="text-base">Who is on duty</CardTitle>
            </CardHeader>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
              <FormField label="Date" className="max-w-[200px]">
                <Input
                  type="date"
                  value={dutyDate}
                  onChange={(e) => setDutyDate(e.target.value)}
                />
              </FormField>
              {onDuty.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nobody rostered on duty for this date. Paint shifts on the
                  board first.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {onDuty.map((row) => (
                    <div
                      key={`${row.employeeId}-${row.date}`}
                      className="rounded-lg border p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium">
                            <EmployeeNameLink
                              employeeId={row.employeeId}
                              name={row.employeeName}
                            />
                          </div>
                          <div className="text-xs text-muted-foreground">
                            PIN {row.devicePin}
                            {row.department ? ` · ${row.department}` : ''}
                          </div>
                        </div>
                        <span
                          className="mt-1 size-2.5 rounded-full"
                          style={{
                            backgroundColor: row.shiftColor || '#64748b',
                          }}
                        />
                      </div>
                      <div className="mt-2 text-sm">
                        {row.shiftLabel}
                        {row.isOvernight ? (
                          <Badge variant="secondary" className="ml-2 text-[10px]">
                            Overnight
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {formatHmAmPm(row.startTime)} –{' '}
                        {formatHmAmPm(row.endTime)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}

        {tab === 'mismatches' ? (
          <Card className={ORDER_CARD_CLASS}>
            <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
              <CardTitle className="text-base">
                Roster vs attendance mismatches
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Catch people who worked on an off day, missed a duty day, or are
                missing a roster cell once scheduling has started.
              </p>
            </CardHeader>
            <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
              <FormField label="Date" className="max-w-[200px]">
                <Input
                  type="date"
                  value={dutyDate}
                  onChange={(e) => setDutyDate(e.target.value)}
                />
              </FormField>
              {mismatches.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No mismatches for this date.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {mismatches.map((m) => (
                    <li
                      key={`${m.kind}-${m.employeeId}-${m.date}`}
                      className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5"
                    >
                      <div>
                        <div className="font-medium">
                          <EmployeeNameLink
                            employeeId={m.employeeId}
                            name={m.employeeName}
                          />
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {m.message}
                          {m.rosterLabel ? ` · Roster: ${m.rosterLabel}` : ''}
                          {m.attendanceStatus
                            ? ` · Attendance: ${m.attendanceStatus}`
                            : ''}
                        </div>
                      </div>
                      <Badge
                        variant={
                          m.kind === 'worked_on_off'
                            ? 'destructive'
                            : 'secondary'
                        }
                        className="text-[10px]"
                      >
                        {m.kind.replaceAll('_', ' ')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        {tab === 'shifts' ? (
          <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
            <Card className={ORDER_CARD_CLASS}>
              <CardHeader
                className={cn(
                  ORDER_SECTION_HEADER_CLASS,
                  'flex flex-row flex-wrap items-center justify-between gap-2 space-y-0',
                )}
              >
                <div>
                  <CardTitle className="text-base">Shift templates</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Hide = stop new use; past roster days keep the shift.
                  </p>
                </div>
                {hiddenTemplates.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => setShowHiddenShifts((v) => !v)}
                  >
                    {showHiddenShifts ? (
                      <EyeOff className="size-3.5" />
                    ) : (
                      <Eye className="size-3.5" />
                    )}
                    {showHiddenShifts
                      ? 'Hide hidden'
                      : `Show hidden (${hiddenTemplates.length})`}
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className={ORDER_SECTION_BODY_CLASS}>
                {visibleTemplates.length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                    {hiddenTemplates.length > 0
                      ? 'All shifts are hidden. Click “Show hidden” to unhide one.'
                      : 'No shift templates yet.'}
                  </p>
                ) : (
                <ul className="divide-y rounded-lg border">
                  {visibleTemplates.map((t) => (
                    <li
                      key={t.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-2 px-3 py-2.5',
                        !t.isActive && 'opacity-70',
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: t.color || '#64748b' }}
                        />
                        <div>
                          <div className="font-medium">
                            {t.name}{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({t.code})
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {formatHmAmPm(t.startTime)} –{' '}
                            {formatHmAmPm(t.endTime)}
                            {` · buffer ${t.bufferMinutes ?? 10}m`}
                            {t.isOvernight ? ' · overnight' : ''}
                            {!t.isActive ? ' · hidden' : ''}
                            {(t.usedInRosterDays ?? 0) + (t.usedInEmployeePrefs ?? 0) > 0
                              ? ` · in use`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <Can permission={['attendance.manage', 'settings.manage']}>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            onClick={() => openEdit(t)}
                          >
                            <Pencil className="size-3.5" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1"
                            onClick={() => void toggleTemplateActive(t)}
                          >
                            {t.isActive ? (
                              <>
                                <EyeOff className="size-3.5" />
                                Hide
                              </>
                            ) : (
                              <>
                                <Eye className="size-3.5" />
                                Unhide
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1 text-destructive hover:text-destructive"
                            disabled={deletingId === t.id}
                            onClick={() => void deleteShift(t)}
                          >
                            <Trash2 className="size-3.5" />
                            Delete
                          </Button>
                        </div>
                      </Can>
                    </li>
                  ))}
                </ul>
                )}
              </CardContent>
            </Card>

            <Can permission={['attendance.manage', 'settings.manage']}>
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-base">Add shift</CardTitle>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <form className="space-y-3" onSubmit={(e) => void createShift(e)}>
                    <FormField label="Name">
                      <Input
                        required
                        value={shiftForm.name}
                        onChange={(e) =>
                          setShiftForm((s) => ({ ...s, name: e.target.value }))
                        }
                        placeholder="Morning"
                      />
                    </FormField>
                    <FormField label="Code">
                      <Input
                        required
                        value={shiftForm.code}
                        onChange={(e) =>
                          setShiftForm((s) => ({ ...s, code: e.target.value }))
                        }
                        placeholder="morning"
                      />
                    </FormField>
                    <div className="grid grid-cols-2 gap-2">
                      <FormField label="Start">
                        <Input
                          type="time"
                          required
                          value={shiftForm.startTime}
                          onChange={(e) =>
                            setShiftForm((s) => ({
                              ...s,
                              startTime: e.target.value,
                            }))
                          }
                        />
                      </FormField>
                      <FormField label="End">
                        <Input
                          type="time"
                          required
                          value={shiftForm.endTime}
                          onChange={(e) =>
                            setShiftForm((s) => ({
                              ...s,
                              endTime: e.target.value,
                            }))
                          }
                        />
                      </FormField>
                    </div>
                    <FormField
                      label="Buffer time (minutes)"
                      hint="Late grace after shift start. Example: start 09:00 + buffer 10 → late after 09:10. Each shift can differ (5, 10, …)."
                    >
                      <Input
                        type="number"
                        min={0}
                        max={180}
                        step={1}
                        required
                        value={shiftForm.bufferMinutes}
                        onChange={(e) =>
                          setShiftForm((s) => ({
                            ...s,
                            bufferMinutes: e.target.value,
                          }))
                        }
                      />
                    </FormField>
                    <FormField label="Color">
                      <Input
                        type="color"
                        value={shiftForm.color}
                        onChange={(e) =>
                          setShiftForm((s) => ({ ...s, color: e.target.value }))
                        }
                      />
                    </FormField>
                    <FormField label="Quick preset">
                      <FormSelect
                        value=""
                        onChange={(v) => {
                          if (v === 'morning')
                            setShiftForm({
                              name: 'Morning',
                              code: 'morning2',
                              startTime: '09:00',
                              endTime: '17:00',
                              bufferMinutes: '10',
                              color: '#0F766E',
                            });
                          if (v === 'evening')
                            setShiftForm({
                              name: 'Evening',
                              code: 'evening2',
                              startTime: '14:00',
                              endTime: '22:00',
                              bufferMinutes: '10',
                              color: '#B45309',
                            });
                          if (v === 'night')
                            setShiftForm({
                              name: 'Night',
                              code: 'night2',
                              startTime: '22:00',
                              endTime: '06:00',
                              bufferMinutes: '10',
                              color: '#4338CA',
                            });
                        }}
                        options={[
                          { value: 'morning', label: 'Fill morning hours' },
                          { value: 'evening', label: 'Fill evening hours' },
                          { value: 'night', label: 'Fill night hours' },
                        ]}
                        placeholder="Optional fill"
                      />
                    </FormField>
                    <Button type="submit" disabled={savingShift} className="w-full">
                      {savingShift ? 'Saving…' : 'Create shift'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </Can>
          </div>
        ) : null}
      </div>

      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditTarget(null);
        }}
      >
        <DialogContent>
          <form className="space-y-3" onSubmit={(e) => void saveEdit(e)}>
            <DialogHeader>
              <DialogTitle>Edit shift</DialogTitle>
              <DialogDescription>
                Code: {editTarget?.code}
              </DialogDescription>
            </DialogHeader>
            <FormField label="Name">
              <Input
                required
                value={editForm.name}
                onChange={(e) =>
                  setEditForm((s) => ({ ...s, name: e.target.value }))
                }
              />
            </FormField>
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Start">
                <Input
                  type="time"
                  required
                  disabled={editTarget?.usedOnPastDays}
                  value={editForm.startTime}
                  onChange={(e) =>
                    setEditForm((s) => ({ ...s, startTime: e.target.value }))
                  }
                />
              </FormField>
              <FormField label="End">
                <Input
                  type="time"
                  required
                  disabled={editTarget?.usedOnPastDays}
                  value={editForm.endTime}
                  onChange={(e) =>
                    setEditForm((s) => ({ ...s, endTime: e.target.value }))
                  }
                />
              </FormField>
            </div>
            <FormField
              label="Buffer time (minutes)"
              hint="Late grace after this shift’s start. Overrides the org-wide attendance grace when the day uses this shift."
            >
              <Input
                type="number"
                min={0}
                max={180}
                step={1}
                required
                value={editForm.bufferMinutes}
                onChange={(e) =>
                  setEditForm((s) => ({
                    ...s,
                    bufferMinutes: e.target.value,
                  }))
                }
              />
            </FormField>
            {editTarget?.usedOnPastDays ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                This shift is already used on past days, so its hours are locked
                (changing them would recalculate past attendance). Buffer can
                still be updated. For new hours, create a new shift.
              </p>
            ) : (editTarget?.usedInRosterDays ?? 0) +
                (editTarget?.usedInEmployeePrefs ?? 0) >
              0 ? (
              <p className="text-xs text-muted-foreground">
                New hours / buffer apply to every day that uses this shift when
                attendance is calculated.
              </p>
            ) : null}
            <FormField label="Color">
              <Input
                type="color"
                value={editForm.color}
                onChange={(e) =>
                  setEditForm((s) => ({ ...s, color: e.target.value }))
                }
              />
            </FormField>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </PageShell>
  );
}
