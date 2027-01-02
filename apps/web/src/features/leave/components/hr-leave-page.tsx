'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  LeaveActivity,
  LeaveBalance,
  LeaveCalendarItem,
  LeaveDayOption,
  LeaveRequest,
  LeaveType,
} from '@laam/types';
import {
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  Download,
  IdCard,
  Leaf,
  MapPin,
  Pencil,
  Phone,
  RefreshCw,
  RotateCcw,
  Tag,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { BulkStopError, useBulkProgress } from '@/components/bulk-progress/bulk-progress-provider';
import { AttachmentPreviewList } from '@/components/attachments/attachment-preview';
import { Can } from '@/components/auth/can';
import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  CrmDataTablePagination,
} from '@/components/data-table';
import { ExportMenu } from '@/components/export-menu';
import { PageShell } from '@/components/layout/page-shell';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthContext } from '@/features/auth/providers/auth-provider';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  AttendanceMonthPicker,
  currentYearMonth,
  monthRange,
} from '@/features/attendance/components/attendance-shared';
import { leaveApi } from '@/features/leave/api/leave-api';
import {
  datesInSpan,
  LeavePickCalendar,
} from '@/features/leave/components/leave-application-form';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { selfServiceApi } from '@/features/self-service/api/self-service-api';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { leaveChargeSuffix } from '@/features/leave/lib/leave-charge';
import { LEAVE_INFO } from '@/features/leave/lib/leave-info-copy';
import { downloadCsvText, type TableExportFormat } from '@/lib/export-csv';
import { InfoHint } from '@/components/ui/info-hint';
import {
  LeaveBalanceTable,
  LeaveFact,
  LeaveLwpNotice,
  LeaveDigitalSignature,
  LeaveEmptyState,
  LeaveKpiStrip,
  LeaveMonthCalendar,
  LeavePersonAvatar,
  LeaveReasonText,
  LeaveRecencyMeta,
  LeaveSegmentedControl,
  LeaveStatusBadge,
  formatLeaveDatesDisplay,
} from '@/features/leave/components/leave-ui';
import {
  LeaveAllocationEditor,
  allocationPayloadFromDrafts,
  draftsFromRequest,
  sumAllocationDraft,
  type LeaveAllocationDraftRow,
} from '@/features/leave/components/leave-allocation-editor';
import { HrLateConsiderationPanel } from '@/features/attendance/components/hr-late-consideration-panel';
import { HrLeaveTrackerPanel } from '@/features/leave/components/hr-leave-tracker-panel';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import { useLeavePrintOrg } from '@/features/leave/hooks/use-leave-print-org';
import { printLeaveApplication } from '@/features/leave/lib/leave-application-print';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { formatDateTime } from '@/lib/format';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

type HrTab = 'inbox' | 'tracker' | 'late' | 'calendar' | 'balances' | 'audit';

/** Leave request and balance lists accept at most 200 rows per page. */
const LEAVE_PAGE_SIZE_OPTIONS = CRM_PAGE_SIZE_OPTIONS.filter((size) => size <= 200);
/** Leave activity list accepts at most 100 rows per page. */
const LEAVE_AUDIT_PAGE_SIZE_OPTIONS = CRM_PAGE_SIZE_OPTIONS.filter(
  (size) => size <= 100,
);

export function HrLeavePage() {
  const searchParams = useSearchParams();
  const { user } = useAuthContext();
  const { can } = usePermissions();
  const { run } = useBulkProgress();
  const leaveBrand = useReportBrand('Leave requests');
  const printOrg = useLeavePrintOrg();
  const canManageLeave = can('leave.manage');
  const canLateConsider =
    can('attendance.view') ||
    can('attendance.manage') ||
    can('settings.manage');
  const todayYmd = React.useMemo(
    () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
        new Date(),
      ),
    [],
  );
  const [actorEmployeeCode, setActorEmployeeCode] = React.useState<string | null>(
    null,
  );
  const [yearMonth, setYearMonth] = React.useState(
    queryParam(searchParams, 'month', currentYearMonth()),
  );
  const [tab, setTab] = React.useState<HrTab>(
    (queryParam(searchParams, 'tab', 'inbox') as HrTab) || 'inbox',
  );
  const [pendingRequests, setPendingRequests] = React.useState<LeaveRequest[]>([]);
  const [approvedRequests, setApprovedRequests] = React.useState<LeaveRequest[]>([]);
  const [pendingTotal, setPendingTotal] = React.useState(0);
  const [approvedTotal, setApprovedTotal] = React.useState(0);
  const [pendingManagerTotal, setPendingManagerTotal] = React.useState(0);
  const [pendingHrTotal, setPendingHrTotal] = React.useState(0);
  /** Card UI is tall (charge table + LWP) — keep pages small. */
  const [pendingPageSize, setPendingPageSize] = React.useState(10);
  const [approvedPageSize, setApprovedPageSize] = React.useState(10);
  const [pendingPage, setPendingPage] = React.useState(1);
  const [approvedPage, setApprovedPage] = React.useState(1);
  const [inboxQuery, setInboxQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debouncedInboxQuery, setDebouncedInboxQuery] = React.useState(
    queryParam(searchParams, 'q'),
  );
  const [inboxSortMode, setInboxSortMode] = React.useState<
    'name:asc' | 'name:desc' | 'id:asc' | 'id:desc'
  >('name:asc');
  usePersistQuery(
    [
      { key: 'month', value: yearMonth, omit: currentYearMonth() },
      { key: 'tab', value: tab, omit: 'inbox' },
      { key: 'q', value: debouncedInboxQuery },
    ],
    (next) => {
      setYearMonth(next.month || currentYearMonth());
      setTab((next.tab || 'inbox') as HrTab);
      setInboxQuery(next.q || '');
      setDebouncedInboxQuery(next.q || '');
    },
  );
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [balancesTotal, setBalancesTotal] = React.useState(0);
  const [balancePage, setBalancePage] = React.useState(1);
  const [balancePageSize, setBalancePageSize] = React.useState(25);
  const [calendar, setCalendar] = React.useState<LeaveCalendarItem[]>([]);
  const [activities, setActivities] = React.useState<LeaveActivity[]>([]);
  const [activitiesTotal, setActivitiesTotal] = React.useState(0);
  const [auditPage, setAuditPage] = React.useState(1);
  const [auditPageSize, setAuditPageSize] = React.useState(25);
  const [types, setTypes] = React.useState<LeaveType[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [showCreate, setShowCreate] = React.useState(false);
  const [editingRequestId, setEditingRequestId] = React.useState<string | null>(
    null,
  );
  const [employeeId, setEmployeeId] = React.useState('');
  const [leaveTypeId, setLeaveTypeId] = React.useState('');
  const [pickedDates, setPickedDates] = React.useState<string[]>([]);
  const [pickMonth, setPickMonth] = React.useState(() => currentYearMonth());
  const [restWeekdays, setRestWeekdays] = React.useState<number[]>([5, 6]);
  const [dayOptions, setDayOptions] = React.useState<LeaveDayOption[] | null>(
    null,
  );
  const [reason, setReason] = React.useState('');
  const [handoverName, setHandoverName] = React.useState('');
  const [handoverDesignation, setHandoverDesignation] = React.useState('');
  const [handoverMobile, setHandoverMobile] = React.useState('');
  const [leaveAddress, setLeaveAddress] = React.useState('');
  const [emergencyName, setEmergencyName] = React.useState('');
  const [emergencyRelation, setEmergencyRelation] = React.useState('');
  const [emergencyMobile, setEmergencyMobile] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [balanceQuery, setBalanceQuery] = React.useState('');
  const [debouncedBalanceQuery, setDebouncedBalanceQuery] = React.useState('');
  const [remainingTotal, setRemainingTotal] = React.useState(0);
  const [reviewNote, setReviewNote] = React.useState('');
  const [reportingRole, setReportingRole] = React.useState<
    'senior' | 'manager' | 'head' | ''
  >('');
  const [recommendedDays, setRecommendedDays] = React.useState('');
  const [withoutPayDays, setWithoutPayDays] = React.useState('');
  const [allocationDraft, setAllocationDraft] = React.useState<
    LeaveAllocationDraftRow[]
  >([]);
  const [allocationEmployeeId, setAllocationEmployeeId] = React.useState<
    string | null
  >(null);
  const [allocationCutBdt, setAllocationCutBdt] = React.useState<number | null>(
    null,
  );
  const [adjustLwpTargetId, setAdjustLwpTargetId] = React.useState<
    string | null
  >(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [dayPart, setDayPart] = React.useState<'full' | 'am' | 'pm'>('full');
  const [calendarTypeId, setCalendarTypeId] = React.useState('');
  const [reviewTarget, setReviewTarget] = React.useState<{
    id: string;
    decision: 'approve' | 'reject';
  } | null>(null);

  const lwpTypeId = React.useMemo(
    () => types.find((t) => t.code === 'lwp')?.id ?? null,
    [types],
  );

  function beginAllocationEdit(r: LeaveRequest) {
    setAllocationEmployeeId(r.employeeId);
    setAllocationDraft(
      draftsFromRequest({
        totalDays: r.days,
        leaveTypeId: r.leaveTypeId,
        withoutPayDays: r.withoutPayDays,
        allocations: r.allocations,
        lwpTypeId,
      }),
    );
    setAllocationCutBdt(null);
  }

  React.useEffect(() => {
    if (!allocationEmployeeId || allocationDraft.length === 0) {
      setAllocationCutBdt(null);
      return;
    }
    const unpaid = allocationDraft.reduce((acc, row) => {
      const t = types.find((x) => x.id === row.leaveTypeId);
      const unpaidType = t && (!t.isPaid || t.code === 'lwp');
      if (!unpaidType) return acc;
      const n = Number(row.days);
      return acc + (Number.isFinite(n) ? n : 0);
    }, 0);
    if (unpaid <= 0) {
      setAllocationCutBdt(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void leaveApi
        .estimateLwpCut(allocationEmployeeId, unpaid)
        .then((est) => {
          if (!cancelled) setAllocationCutBdt(est.estimatedCutBdt);
        })
        .catch(() => {
          if (!cancelled) setAllocationCutBdt(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allocationDraft, allocationEmployeeId, types]);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedInboxQuery(inboxQuery.trim()), 300);
    return () => window.clearTimeout(t);
  }, [inboxQuery]);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedBalanceQuery(balanceQuery.trim()), 300);
    return () => window.clearTimeout(t);
  }, [balanceQuery]);

  React.useEffect(() => {
    let cancelled = false;
    void leaveApi
      .applicationContext()
      .then((ctx) => {
        if (cancelled) return;
        setActorEmployeeCode(ctx.employee?.employeeCode?.trim() || null);
      })
      .catch(() => {
        if (!cancelled) setActorEmployeeCode(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    setPendingPage(1);
    setApprovedPage(1);
  }, [yearMonth, debouncedInboxQuery]);

  React.useEffect(() => {
    setBalancePage(1);
  }, [debouncedBalanceQuery]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    const { from, to } = monthRange(yearMonth);
    const rangeOpts = {
      q: debouncedInboxQuery || undefined,
      from,
      to,
    };
    try {
      const [
        pendingManager,
        pendingHr,
        approved,
        bals,
        cal,
        acts,
        t,
        summary,
      ] = await Promise.all([
        // Pending merges two statuses — load a wide window then page client-side.
        leaveApi.listRequestsPaged({
          ...rangeOpts,
          status: 'pending_manager',
          page: 1,
          pageSize: 200,
        }),
        leaveApi.listRequestsPaged({
          ...rangeOpts,
          status: 'pending',
          page: 1,
          pageSize: 200,
        }),
        leaveApi.listRequestsPaged({
          ...rangeOpts,
          status: 'approved',
          page: approvedPage,
          pageSize: approvedPageSize,
        }),
        leaveApi.listBalancesPaged({
          q: debouncedBalanceQuery || undefined,
          page: balancePage,
          pageSize: balancePageSize,
        }),
        leaveApi.calendar(from, to, {
          leaveTypeId: calendarTypeId || undefined,
        }),
        leaveApi.listActivitiesPaged({
          page: auditPage,
          pageSize: auditPageSize,
        }),
        leaveApi.listTypes(),
        leaveApi.balancesSummary(),
      ]);
      const [sortField, sortDir] = inboxSortMode.split(':') as [
        'name' | 'id',
        'asc' | 'desc',
      ];
      const sortSign = sortDir === 'asc' ? 1 : -1;
      const pendingMerged = [
        ...pendingManager.items,
        ...pendingHr.items,
      ].sort((a, b) => {
        if (sortField === 'id') {
          const aId = (a.employeeCode || a.devicePin || a.employeeId).trim();
          const bId = (b.employeeCode || b.devicePin || b.employeeId).trim();
          return (
            sortSign *
            aId.localeCompare(bId, undefined, { numeric: true })
          );
        }
        const byName =
          sortSign *
          a.employeeName.localeCompare(b.employeeName, undefined, {
            sensitivity: 'base',
            numeric: true,
          });
        if (byName !== 0) return byName;
        return b.createdAt.localeCompare(a.createdAt);
      });
      setPendingTotal(pendingManager.total + pendingHr.total);
      setPendingManagerTotal(pendingManager.total);
      setPendingHrTotal(pendingHr.total);
      const maxPendingPage = Math.max(
        1,
        Math.ceil(Math.max(pendingMerged.length, 1) / pendingPageSize),
      );
      const safePendingPage = Math.min(Math.max(1, pendingPage), maxPendingPage);
      const pStart = (safePendingPage - 1) * pendingPageSize;
      setPendingRequests(
        pendingMerged.slice(pStart, pStart + pendingPageSize),
      );
      setApprovedRequests(approved.items);
      setApprovedTotal(approved.total);
      setBalances(bals.items);
      setBalancesTotal(bals.total);
      setCalendar(cal);
      setActivities(acts.items);
      setActivitiesTotal(acts.total);
      const activeTypes = t.filter((x) => x.isActive);
      setTypes(activeTypes);
      setLeaveTypeId((prev) => prev || activeTypes[0]?.id || '');
      setRemainingTotal(summary.remainingTotal);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load leave');
    } finally {
      setLoading(false);
    }
  }, [
    yearMonth,
    calendarTypeId,
    debouncedInboxQuery,
    inboxSortMode,
    pendingPage,
    approvedPage,
    pendingPageSize,
    approvedPageSize,
    debouncedBalanceQuery,
    balancePage,
    balancePageSize,
    auditPage,
    auditPageSize,
  ]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  async function review(
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
    lineManager?: boolean,
  ) {
    setBusyId(id);
    try {
      const row = pendingRequests.find((r) => r.id === id);
      let payload: {
        reviewNote?: string;
        allocations?: Array<{ leaveTypeId: string; days: number }>;
        reportingRole?: 'senior' | 'manager' | 'head';
        recommendedDays?: number;
        withoutPayDays?: number;
        leaveTypeId?: string;
      } = {
        ...(note?.trim() ? { reviewNote: note.trim() } : {}),
      };
      if (decision === 'reject' && !note?.trim()) {
        toast.error('Write why you do not recommend this leave');
        return;
      }
      if (lineManager && row && !reportingRole) {
        toast.error('Choose Senior, Manager, or Head');
        return;
      }
      if (lineManager && row && reportingRole) {
        payload = { ...payload, reportingRole };
      }
      if (decision === 'approve' && lineManager && row) {
        if (!reportingRole) {
          toast.error('Choose Senior, Manager, or Head');
          return;
        }
        const days = Number(recommendedDays);
        if (!Number.isFinite(days) || days <= 0 || days > row.days) {
          toast.error(`Recommended days must be between 0.5 and ${row.days}`);
          return;
        }
        payload = {
          ...payload,
          reportingRole,
          recommendedDays: days,
          leaveTypeId: row.leaveTypeId,
        };
      } else if (decision === 'approve') {
        const allocations = allocationPayloadFromDrafts(allocationDraft);
        if (!row || allocations.length === 0) {
          toast.error('Add at least one leave type split');
          return;
        }
        if (sumAllocationDraft(allocationDraft) !== row.days) {
          toast.error(`Split days must add up to ${row.days}`);
          return;
        }
        payload = { ...payload, allocations };
      }
      const result =
        decision === 'approve'
          ? await leaveApi.approve(id, payload)
          : await leaveApi.reject(id, payload);
      if (decision === 'reject') {
        toast.success('Leave rejected');
      } else if (result.status === 'approved') {
        toast.success('Leave approved');
      } else if (result.status === 'pending') {
        toast.success('Recommended — sent to HR for final approval');
      } else {
        toast.success('Leave updated');
      }
      setReviewTarget(null);
      setReviewNote('');
      setWithoutPayDays('');
      setAllocationDraft([]);
      setAllocationCutBdt(null);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(id: string) {
    setBusyId(id);
    try {
      await leaveApi.revoke(id, { reviewNote: 'Revoked by HR' });
      toast.success('Leave revoked — balance restored');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Revoke failed');
    } finally {
      setBusyId(null);
    }
  }

  function resetCreateForm() {
    setEditingRequestId(null);
    setReason('');
    setHandoverName('');
    setHandoverDesignation('');
    setHandoverMobile('');
    setLeaveAddress('');
    setEmergencyName('');
    setEmergencyRelation('');
    setEmergencyMobile('');
    setPickedDates([]);
    setRestWeekdays([5, 6]);
    setDayPart('full');
    setShowCreate(false);
  }

  React.useEffect(() => {
    if (!employeeId) {
      setRestWeekdays([5, 6]);
      return;
    }
    let cancelled = false;
    void selfServiceApi
      .employeeRoster(employeeId)
      .then((roster) => {
        if (cancelled) return;
        const pref = roster.upcoming ?? roster.current;
        setRestWeekdays(
          pref?.offDays?.length
            ? [...pref.offDays].sort()
            : roster.officeWeekendDays?.length
              ? [...roster.officeWeekendDays]
              : [5, 6],
        );
      })
      .catch(() => {
        if (!cancelled) setRestWeekdays([5, 6]);
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  React.useEffect(() => {
    if (!employeeId) {
      setDayOptions(null);
      return;
    }
    const range = monthRange(pickMonth);
    let cancelled = false;
    void leaveApi
      .dayOptions(range.from, range.to, employeeId)
      .then((result) => {
        if (!cancelled) setDayOptions(result.days);
      })
      .catch(() => {
        if (!cancelled) setDayOptions(null);
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId, pickMonth]);

  function startEdit(r: LeaveRequest) {
    setEditingRequestId(r.id);
    setEmployeeId(r.employeeId);
    setLeaveTypeId(r.leaveTypeId);
    const dates =
      (r.selectedDates?.length ?? 0) > 0
        ? [...r.selectedDates!].sort()
        : datesInSpan(r.fromDate, r.toDate);
    setPickedDates(dates);
    setPickMonth((dates[0] ?? r.fromDate).slice(0, 7));
    setDayPart(r.dayPart === 'am' || r.dayPart === 'pm' ? r.dayPart : 'full');
    setReason(r.reason);
    setHandoverName(r.handoverName ?? '');
    setHandoverDesignation(r.handoverDesignation ?? '');
    setHandoverMobile(r.handoverMobile ?? '');
    setLeaveAddress(r.leaveAddress ?? '');
    setEmergencyName(r.emergencyName ?? '');
    setEmergencyRelation(r.emergencyRelation ?? '');
    setEmergencyMobile(r.emergencyMobile ?? '');
    setShowCreate(true);
  }

  async function downloadLeaveReport(request: LeaveRequest) {
    try {
      // Don't rely on the Balances tab page — fetch this employee’s rows for the print.
      const year = Number(request.fromDate.slice(0, 4)) || undefined;
      const result = await leaveApi.listBalancesPaged({
        employeeId: request.employeeId,
        year,
        page: 1,
        pageSize: 100,
      });
      const snapshot =
        result.items.length > 0
          ? result.items
          : balances.filter((b) => b.employeeId === request.employeeId);
      printLeaveApplication(request, printOrg, snapshot);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : 'Could not open report',
      );
    }
  }

  async function createOnBehalf() {
    setSubmitting(true);
    try {
      const sortedPicked = [...pickedDates].sort();
      const payload = {
        leaveTypeId,
        fromDate: sortedPicked[0]!,
        toDate:
          dayPart === 'full'
            ? sortedPicked[sortedPicked.length - 1]!
            : sortedPicked[0]!,
        dayPart: sortedPicked.length > 1 ? 'full' : dayPart,
        selectedDates: sortedPicked,
        reason: reason.trim(),
        handoverName: handoverName.trim(),
        handoverDesignation: handoverDesignation.trim(),
        handoverMobile: handoverMobile.trim(),
        leaveAddress: leaveAddress.trim(),
        emergencyName: emergencyName.trim(),
        emergencyRelation: emergencyRelation.trim(),
        emergencyMobile: emergencyMobile.trim(),
      };
      if (editingRequestId) {
        await leaveApi.updateForEmployee(editingRequestId, payload);
        toast.success('Leave request updated');
      } else {
        await leaveApi.createForEmployee({
          employeeId,
          ...payload,
        });
        toast.success('Leave request created');
      }
      resetCreateForm();
      setTab('inbox');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Create failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function bulkReview(decision: 'approved' | 'rejected') {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    setBusyId('bulk');
    try {
      const unpaidRaw =
        withoutPayDays.trim() === '' ? undefined : Number(withoutPayDays);
      const reviewPayload = {
        decision,
        reviewNote: reviewNote.trim() || undefined,
        ...(decision === 'approved' &&
        unpaidRaw != null &&
        Number.isFinite(unpaidRaw) &&
        unpaidRaw >= 0
          ? { withoutPayDays: unpaidRaw }
          : {}),
      };
      if (ids.length > 1) {
        await run({
          title: decision === 'approved' ? 'Approving leave' : 'Rejecting leave',
          items: ids,
          work: async (id) => {
            let result: Awaited<ReturnType<typeof leaveApi.bulkReview>>;
            try {
              result = await leaveApi.bulkReview({ ...reviewPayload, ids: [id] });
            } catch (error) {
              throw new BulkStopError(error instanceof Error ? error.message : 'Stopped');
            }
            if (result.failed.length > 0) {
              throw new Error(result.failed[0]?.error || 'Failed');
            }
          },
        });
      } else {
        const result = await leaveApi.bulkReview({ ...reviewPayload, ids });
        toast.success(
          `${decision === 'approved' ? 'Approved' : 'Rejected'} ${result.ok}` +
            (result.failed.length ? `, ${result.failed.length} failed` : ''),
        );
      }
      setSelectedIds(new Set());
      setReviewNote('');
      setWithoutPayDays('');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Bulk failed');
    } finally {
      setBusyId(null);
    }
  }

  async function adjustApprovedLwp(id: string) {
    const row = approvedRequests.find((r) => r.id === id);
    const allocations = allocationPayloadFromDrafts(allocationDraft);
    if (!row || allocations.length === 0) {
      toast.error('Add at least one leave type split');
      return;
    }
    if (sumAllocationDraft(allocationDraft) !== row.days) {
      toast.error(`Split days must add up to ${row.days}`);
      return;
    }
    setBusyId(id);
    try {
      await leaveApi.adjustLwp(id, { allocations });
      toast.success('Leave split updated — balance rechecked');
      setWithoutPayDays('');
      setAllocationDraft([]);
      setAdjustLwpTargetId(null);
      setAllocationCutBdt(null);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExport(format: TableExportFormat) {
    const toastId = toast.loading('Preparing leave export…');
    try {
      const { from, to } = monthRange(yearMonth);
      const result = await leaveApi.exportRequestsCsv({ from, to });
      downloadCsvText(
        `leave-requests-${from}_${to}`,
        result.csv,
        format,
        leaveBrand,
      );
      toast.success(
        result.truncated
          ? `Exported ${result.count} of ${result.total} (narrow the month if needed)`
          : format === 'pdf'
            ? `PDF ready · ${result.count} request(s)`
            : `${format.toUpperCase()} · ${result.count} request(s)`,
        { id: toastId },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed', {
        id: toastId,
      });
    }
  }

  return (
    <PageShell
      title="Leave & late"
      description="Leave requests plus late consideration (waive salary cut, keep real check-in)."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Leave & late' },
      ]}
    >
      <div className={cn(ORDER_PAGE_GAP)}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Month">
              <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
            </FormField>
            <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
              <ExportMenu
                filename={`leave-requests-${yearMonth}`}
                title="Leave requests"
                subtitle={`Month ${yearMonth}`}
                headers={[]}
                rows={[[]]}
                onExport={(format) => void handleExport(format)}
              />
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/dashboard/hr/my-leave">My leave</Link>
              </Button>
            <Can permission="leave.manage">
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/dashboard/settings/leave">Setup</Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showCreate ? 'secondary' : 'default'}
                onClick={() => {
                  if (showCreate) {
                    resetCreateForm();
                    return;
                  }
                  setShowCreate(true);
                }}
              >
                {showCreate ? 'Close form' : 'Create for employee'}
              </Button>
            </Can>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <LeaveKpiStrip
              pending={pendingTotal}
              onLeave={approvedTotal}
              remainingTotal={remainingTotal}
            />

            <Can permission="leave.manage">
              {showCreate ? (
                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <CardTitle className="text-sm">
                      {editingRequestId
                        ? 'Edit pending leave'
                        : 'Create leave for employee'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                      <FormField label="Employee">
                        <EmployeePicker
                          value={employeeId}
                          onChange={setEmployeeId}
                          placeholder="Select employee"
                          disabled={Boolean(editingRequestId)}
                        />
                      </FormField>
                      <FormField label="Type">
                        <FormSelect
                          value={leaveTypeId}
                          onChange={setLeaveTypeId}
                          options={types.map((t) => ({
                            value: t.id,
                            label: t.name,
                          }))}
                          placeholder="Select type"
                        />
                      </FormField>
                      <div className="sm:col-span-2 lg:col-span-5">
                        <LeavePickCalendar
                          month={pickMonth}
                          dates={pickedDates}
                          restWeekdays={restWeekdays}
                          dayOptions={dayOptions}
                          onMonth={setPickMonth}
                          onToggle={(date) => {
                            setPickedDates((current) => {
                              const next = current.includes(date)
                                ? current.filter((item) => item !== date)
                                : [...current, date].sort();
                              if (next.length !== 1) setDayPart('full');
                              return next;
                            });
                          }}
                        />
                      </div>
                      <FormField label="Day">
                        <FormSelect
                          value={dayPart}
                          disabled={pickedDates.length !== 1}
                          onChange={(v) => {
                            setDayPart(v as 'full' | 'am' | 'pm');
                          }}
                          options={[
                            { value: 'full', label: 'Full day(s)' },
                            { value: 'am', label: 'Half — AM' },
                            { value: 'pm', label: 'Half — PM' },
                          ]}
                        />
                      </FormField>
                      <FormField label="Reason">
                        <Input
                          value={reason}
                          maxLength={250}
                          onChange={(e) => setReason(e.target.value.slice(0, 300))}
                          placeholder="Sick / family…"
                        />
                      </FormField>
                      <FormField label="Colleague in charge" required>
                        <Input value={handoverName} onChange={(e) => setHandoverName(e.target.value)} />
                      </FormField>
                      <FormField label="Colleague designation" required>
                        <Input value={handoverDesignation} onChange={(e) => setHandoverDesignation(e.target.value)} />
                      </FormField>
                      <FormField label="Colleague mobile" required>
                        <Input value={handoverMobile} onChange={(e) => setHandoverMobile(e.target.value)} />
                      </FormField>
                      <FormField label="Address during leave" required>
                        <Input value={leaveAddress} onChange={(e) => setLeaveAddress(e.target.value)} />
                      </FormField>
                      <FormField label="Emergency contact" required>
                        <Input value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} />
                      </FormField>
                      <FormField label="Relationship" required>
                        <Input value={emergencyRelation} onChange={(e) => setEmergencyRelation(e.target.value)} />
                      </FormField>
                      <FormField label="Emergency mobile" required>
                        <Input value={emergencyMobile} onChange={(e) => setEmergencyMobile(e.target.value)} />
                      </FormField>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          submitting ||
                          !employeeId ||
                          !leaveTypeId ||
                          pickedDates.length === 0 ||
                          reason.trim().length < 3 ||
                          reason.trim().length > 250 ||
                          !handoverName.trim() ||
                          !handoverDesignation.trim() ||
                          !handoverMobile.trim() ||
                          !leaveAddress.trim() ||
                          !emergencyName.trim() ||
                          !emergencyRelation.trim() ||
                          !emergencyMobile.trim()
                        }
                        onClick={() => void createOnBehalf()}
                      >
                        {submitting
                          ? 'Saving…'
                          : editingRequestId
                            ? 'Save changes'
                            : 'Submit request'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </Can>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <LeaveSegmentedControl
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'inbox', label: 'Leave inbox', count: pendingTotal },
                  { value: 'tracker', label: 'Leave tracker' },
                  ...(canLateConsider
                    ? [{ value: 'late' as const, label: 'Late consider' }]
                    : []),
                  { value: 'calendar', label: 'Calendar' },
                  { value: 'balances', label: 'Balances', count: balancesTotal },
                  { value: 'audit', label: 'Audit' },
                ]}
              />
              {tab === 'inbox' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="h-8 max-w-xs"
                    value={inboxQuery}
                    onChange={(e) => setInboxQuery(e.target.value)}
                    placeholder="Search employee or type…"
                  />
                  <FormField label="Sort" className="w-[140px]">
                    <FormSelect
                      value={inboxSortMode}
                      onChange={(v) => {
                        setInboxSortMode(
                          v as 'name:asc' | 'name:desc' | 'id:asc' | 'id:desc',
                        );
                        setPendingPage(1);
                      }}
                      searchable={false}
                      options={[
                        { value: 'name:asc', label: 'Name · A–Z' },
                        { value: 'name:desc', label: 'Name · Z–A' },
                        { value: 'id:asc', label: 'ID · A–Z' },
                        { value: 'id:desc', label: 'ID · Z–A' },
                      ]}
                      portal
                    />
                  </FormField>
                  <p className="text-xs text-muted-foreground">
                    {approvedTotal} approved · {pendingTotal + approvedTotal} in range
                  </p>
                </div>
              ) : null}
            </div>

            {tab === 'inbox' ? (
              <div className="grid gap-4 xl:grid-cols-2">
                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
                        Pending ({pendingTotal})
                      {pendingManagerTotal > 0
                        ? ` · ${pendingManagerTotal} manager`
                        : ''}
                      {pendingHrTotal > 0 ? ` · ${pendingHrTotal} HR` : ''}
                      </CardTitle>
                      <Can permission="leave.manage">
                        {selectedIds.size > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                              <Input
                                className="h-8 w-24"
                                type="number"
                                min={0}
                                step="0.5"
                                value={withoutPayDays}
                                onChange={(e) =>
                                  setWithoutPayDays(e.target.value)
                                }
                                placeholder="LWP"
                                aria-label="Bulk LWP days"
                              />
                              <InfoHint
                                label="Bulk LWP help"
                                content={LEAVE_INFO.bulkLwp}
                              />
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === 'bulk'}
                              onClick={() => void bulkReview('approved')}
                            >
                              Approve {selectedIds.size}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === 'bulk'}
                              onClick={() => void bulkReview('rejected')}
                            >
                              Reject {selectedIds.size}
                            </Button>
                          </div>
                        ) : null}
                      </Can>
                    </div>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                    {pendingTotal === 0 ? (
                      <LeaveEmptyState
                        title="Inbox clear"
                        description="No leave waiting for review."
                      />
                    ) : (
                      pendingRequests.map((r) => {
                        const isRowLineManager =
                          Boolean(user?.id) &&
                          r.managerUserId != null &&
                          r.managerUserId === user?.id;
                        // HR only acts after LM (or when there is no active manager).
                        const canActOnRow =
                          r.status === 'pending_manager'
                            ? isRowLineManager ||
                              (canManageLeave && !r.managerUserId)
                            : canManageLeave;
                        const approveLabel =
                          r.status === 'pending_manager'
                            ? isRowLineManager
                              ? 'Approve → HR'
                              : 'Approve (final)'
                            : 'Approve';
                        return (
                        <div
                          key={r.id}
                          className="@container rounded-xl border bg-card px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            {canManageLeave ? (
                              <input
                                type="checkbox"
                                className="size-4"
                                aria-label={`Select ${r.employeeName}`}
                                checked={selectedIds.has(r.id)}
                                onChange={(e) => {
                                  setSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    if (e.target.checked) next.add(r.id);
                                    else next.delete(r.id);
                                    return next;
                                  });
                                }}
                              />
                            ) : null}
                            <LeavePersonAvatar
                              name={r.employeeName}
                              imageUrl={r.employeeImageUrl}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <EmployeeNameLink
                                    employeeId={r.employeeId}
                                    name={r.employeeName}
                                    className="text-sm font-semibold"
                                  />
                                  <p className="truncate text-xs text-muted-foreground">
                                    {r.leaveTypeName}
                                  </p>
                                </div>
                                <LeaveStatusBadge status={r.status} />
                              </div>
                            </div>
                          </div>
                          <div className="mt-2">
                              <div className="grid grid-cols-2 gap-x-3 gap-y-2 @min-[32rem]:grid-cols-4">
                                <LeaveFact
                                  icon={Tag}
                                  label="Leave type"
                                  value={r.leaveTypeName}
                                />
                                <LeaveFact
                                  icon={CalendarDays}
                                  label="Leave dates"
                                  value={formatLeaveDatesDisplay(
                                    r.fromDate,
                                    r.toDate,
                                    r.selectedDates,
                                  )}
                                />
                                <LeaveFact
                                  icon={Clock3}
                                  label="Leave days"
                                  value={`${r.days}d${
                                    r.dayPart && r.dayPart !== 'full'
                                      ? ` · ${r.dayPart.toUpperCase()}`
                                      : ''
                                  }${leaveChargeSuffix(r.days, r.withoutPayDays)}`}
                                />
                                <LeaveFact
                                  icon={Leaf}
                                  label="Nature of leave"
                                  value={
                                    r.reasonKind === 'unplanned'
                                      ? 'Unplanned / emergency'
                                      : 'Planned'
                                  }
                                />
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                                {r.recommendedDays != null ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <UserRound className="size-3.5 shrink-0" aria-hidden />
                                    Manager recommended:{' '}
                                    <span className="font-medium text-foreground/80">
                                      {r.recommendedDays}d
                                    </span>
                                  </span>
                                ) : null}
                                <LeaveRecencyMeta
                                  lastLeaveTakenDate={r.lastLeaveTakenDate}
                                  appliedAt={r.createdAt}
                                  todayYmd={todayYmd}
                                  showIcons
                                />
                              </div>
                              {r.withoutPayDays != null &&
                              r.withoutPayDays > 0 ? (
                                <LeaveLwpNotice
                                  className="mt-2"
                                  withoutPayDays={r.withoutPayDays}
                                />
                              ) : null}
                              <LeaveReasonText className="mt-2" text={r.reason} />
                              {r.attachmentUrls?.length ? (
                                <div className="mt-2">
                                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                    Attachments
                                  </p>
                                  <AttachmentPreviewList
                                    items={r.attachmentUrls.map(
                                      (url, index) => ({
                                        url,
                                        name:
                                          r.attachmentNames?.[index] ??
                                          `File ${index + 1}`,
                                      }),
                                    )}
                                  />
                                </div>
                              ) : null}
                              <div className="mt-2 flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void downloadLeaveReport(r)}
                                >
                                  <Download />
                                  Download
                                </Button>
                                {canManageLeave ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={busyId === r.id}
                                    onClick={() => startEdit(r)}
                                  >
                                    <Pencil />
                                    Edit
                                  </Button>
                                ) : null}
                                {canActOnRow ? (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={busyId === r.id}
                                      onClick={() => {
                                        setReviewTarget({
                                          id: r.id,
                                          decision: 'approve',
                                        });
                                        setReviewNote('');
                                        setReportingRole('');
                                        setRecommendedDays(String(r.days));
                                        beginAllocationEdit(r);
                                      }}
                                    >
                                      <Check />
                                      {approveLabel}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={busyId === r.id}
                                      onClick={() => {
                                        setReviewTarget({
                                          id: r.id,
                                          decision: 'reject',
                                        });
                                        setReviewNote('');
                                        setAllocationDraft([]);
                                        setAllocationEmployeeId(null);
                                      }}
                                    >
                                      <X />
                                      Reject
                                    </Button>
                                  </>
                                ) : null}
                              </div>
                              {r.status === 'pending_manager' ? (
                                <p className="mt-2 text-xs text-muted-foreground">
                                  {isRowLineManager
                                    ? 'Stage: your approval sends this to HR for final approval.'
                                    : 'Stage: awaiting line manager — HR sees this after they recommend or reject.'}
                                </p>
                              ) : r.status === 'pending' ? (
                                <p className="mt-2 text-xs text-muted-foreground">
                                  {r.managerName
                                    ? 'Stage: manager approved — awaiting HR final approval.'
                                    : 'Stage: awaiting HR final approval (no line manager).'}
                                </p>
                              ) : null}
                              <div className="mt-2 grid gap-x-3 gap-y-2 border-t pt-2 sm:grid-cols-2 lg:grid-cols-3">
                                <LeaveFact
                                  icon={Building2}
                                  label="Department"
                                  value={r.department}
                                />
                                <LeaveFact
                                  icon={Briefcase}
                                  label="Designation"
                                  value={r.designation}
                                />
                                <LeaveFact
                                  icon={IdCard}
                                  label="Employee ID"
                                  value={r.employeeCode || r.devicePin}
                                />
                                <LeaveFact
                                  icon={UserRound}
                                  label="Reporting senior / manager"
                                  value={r.managerName}
                                />
                                <LeaveFact
                                  icon={Users}
                                  label="Colleague in charge"
                                  value={
                                    r.handoverName
                                      ? `${r.handoverName}${
                                          r.handoverDesignation
                                            ? ` · ${r.handoverDesignation}`
                                            : ''
                                        }${
                                          r.handoverMobile
                                            ? ` · ${r.handoverMobile}`
                                            : ''
                                        }`
                                      : null
                                  }
                                />
                                <LeaveFact
                                  icon={Phone}
                                  label="Emergency contact"
                                  value={
                                    r.emergencyName || r.emergencyMobile
                                      ? `${r.emergencyName || '—'}${
                                          r.emergencyRelation
                                            ? ` (${r.emergencyRelation})`
                                            : ''
                                        }${
                                          r.emergencyMobile
                                            ? ` · ${r.emergencyMobile}`
                                            : ''
                                        }`
                                      : null
                                  }
                                />
                                <LeaveFact
                                  icon={MapPin}
                                  label="Address during leave"
                                  value={r.leaveAddress}
                                  className="sm:col-span-2 lg:col-span-3"
                                />
                              </div>
                          </div>
                          {r.reviewedByUserId || r.managerReviewerName ? (
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              {r.managerReviewerName ? (
                                <LeaveDigitalSignature
                                  label="Manager"
                                  name={r.managerReviewerName}
                                  employeeId={
                                    [
                                      r.managerReviewerCode,
                                      r.managerReviewerDesignation,
                                    ]
                                      .filter((part) => part?.trim())
                                      .join(' · ') || null
                                  }
                                />
                              ) : null}
                              {r.reviewedByUserId &&
                              r.status !== 'pending' ? (
                                <LeaveDigitalSignature
                                  label="HR / reviewer"
                                  name={r.reviewedByName || 'Reviewer'}
                                  employeeId={r.reviewedByEmployeeCode}
                                />
                              ) : null}
                            </div>
                          ) : null}
                          {canActOnRow && reviewTarget?.id === r.id ? (
                            <div className="mt-2 space-y-2 rounded-md border bg-muted/30 p-2">
                              {isRowLineManager && r.status === 'pending_manager' ? (
                                <div className="grid gap-2 sm:grid-cols-2">
                                  <FormField label="Your role" required>
                                    <FormSelect
                                      value={reportingRole}
                                      onChange={(value) =>
                                        setReportingRole(
                                          value === 'senior' ||
                                            value === 'manager' ||
                                            value === 'head'
                                            ? value
                                            : '',
                                        )
                                      }
                                      options={[
                                        { value: 'senior', label: 'Senior' },
                                        { value: 'manager', label: 'Manager' },
                                        {
                                          value: 'head',
                                          label: 'Department head',
                                        },
                                      ]}
                                      placeholder="Select Senior / Manager / Head"
                                    />
                                  </FormField>
                                  {reviewTarget.decision === 'approve' ? (
                                    <FormField
                                      label="Days you recommend"
                                      required
                                    >
                                      <Input
                                        type="number"
                                        min={0.5}
                                        max={r.days}
                                        step={0.5}
                                        value={recommendedDays}
                                        onChange={(e) =>
                                          setRecommendedDays(e.target.value)
                                        }
                                        placeholder={`Up to ${r.days}`}
                                        aria-label="Days you recommend"
                                      />
                                    </FormField>
                                  ) : null}
                                  <p className="sm:col-span-2 text-[11px] text-muted-foreground">
                                    HR sets any leave-without-pay after your
                                    recommendation.
                                  </p>
                                </div>
                              ) : null}
                              <FormField
                                label={
                                  reviewTarget.decision === 'reject'
                                    ? 'Rejection reason'
                                    : 'Note for employee'
                                }
                                required={reviewTarget.decision === 'reject'}
                              >
                                <Input
                                  value={reviewNote}
                                  onChange={(e) =>
                                    setReviewNote(e.target.value)
                                  }
                                  placeholder={
                                    reviewTarget.decision === 'reject'
                                      ? 'Why you do not recommend this leave'
                                      : 'Optional note for the employee'
                                  }
                                />
                              </FormField>
                              {reviewTarget.decision === 'approve' &&
                              !(
                                isRowLineManager &&
                                r.status === 'pending_manager'
                              ) ? (
                                <div className="space-y-2">
                                  <LeaveAllocationEditor
                                    totalDays={r.days}
                                    types={types}
                                    value={allocationDraft}
                                    onChange={setAllocationDraft}
                                    estimatedCutBdt={allocationCutBdt}
                                  />
                                  <p className="inline-flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                    Split days across types (e.g. 3 Sick + 2
                                    LWP). Unpaid types cut salary in payroll.
                                    <InfoHint
                                      label="Approve split help"
                                      content={LEAVE_INFO.approveLwp}
                                    />
                                  </p>
                                </div>
                              ) : null}
                              <LeaveDigitalSignature
                                label={
                                  reviewTarget.decision === 'approve'
                                    ? 'Your signature (approve)'
                                    : 'Your signature (reject)'
                                }
                                name={user?.name}
                                employeeId={actorEmployeeCode}
                              />
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={busyId === r.id}
                                  onClick={() =>
                                    void review(
                                      r.id,
                                      reviewTarget.decision,
                                      reviewNote,
                                      isRowLineManager &&
                                        r.status === 'pending_manager',
                                    )
                                  }
                                >
                                  Confirm{' '}
                                  {reviewTarget.decision === 'approve'
                                    ? isRowLineManager &&
                                      r.status === 'pending_manager'
                                      ? '→ HR'
                                      : 'approve'
                                    : 'reject'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setReviewTarget(null);
                                    setReviewNote('');
                                    setWithoutPayDays('');
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                        );
                      })
                    )}
                    {pendingTotal > 0 ? (
                      <CrmDataTablePagination
                        page={pendingPage}
                        pageSize={pendingPageSize}
                        total={pendingTotal}
                        pageSizeOptions={LEAVE_PAGE_SIZE_OPTIONS}
                        onPageChange={setPendingPage}
                        onPageSizeChange={(size) => {
                          setPendingPageSize(Math.min(200, clampCrmPageSize(size, 10)));
                          setPendingPage(1);
                        }}
                        className="-mx-3 -mb-3 mt-1"
                      />
                    ) : null}
                  </CardContent>
                </Card>

                <Card className={ORDER_CARD_CLASS}>
                  <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
                      Approved ({approvedTotal})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                    {approvedTotal === 0 ? (
                      <LeaveEmptyState title="No approved leave yet" />
                    ) : (
                      approvedRequests.map((r) => (
                        <div
                          key={r.id}
                          className="@container rounded-xl border bg-card px-3 py-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <LeavePersonAvatar
                                name={r.employeeName}
                                imageUrl={r.employeeImageUrl}
                              />
                              <div className="min-w-0">
                                <EmployeeNameLink
                                  employeeId={r.employeeId}
                                  name={r.employeeName}
                                  className="text-sm font-semibold"
                                />
                                <p className="truncate text-xs text-muted-foreground">
                                  {r.leaveTypeName}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void downloadLeaveReport(r)}
                              >
                                <Download />
                                Download
                              </Button>
                              <Can permission="leave.manage">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === r.id}
                                  onClick={() => void revoke(r.id)}
                                >
                                  <RotateCcw />
                                  Revoke
                                </Button>
                              </Can>
                            </div>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 @min-[28rem]:grid-cols-3">
                            <LeaveFact
                              icon={Tag}
                              label="Leave type"
                              value={r.leaveTypeName}
                            />
                            <LeaveFact
                              icon={CalendarDays}
                              label="Leave dates"
                              value={formatLeaveDatesDisplay(
                                r.fromDate,
                                r.toDate,
                                r.selectedDates,
                              )}
                            />
                            <LeaveFact
                              icon={Clock3}
                              label="Leave days"
                              value={
                                r.allocations && r.allocations.length > 1
                                  ? `${r.days}d · ${r.allocations
                                      .map(
                                        (a) =>
                                          `${a.days}d ${a.leaveTypeName}`,
                                      )
                                      .join(' + ')}`
                                  : `${r.days}d${leaveChargeSuffix(r.days, r.withoutPayDays)}`
                              }
                            />
                          </div>
                          <LeaveRecencyMeta
                            className="mt-2"
                            lastLeaveTakenDate={r.lastLeaveTakenDate}
                            appliedAt={r.createdAt}
                            todayYmd={todayYmd}
                            showIcons
                          />
                          <LeaveLwpNotice
                            className="mt-2 max-w-md"
                            withoutPayDays={r.withoutPayDays}
                          />
                          <Can permission="leave.manage">
                            {adjustLwpTargetId === r.id ? (
                              <div className="mt-2 max-w-lg space-y-2">
                                <LeaveAllocationEditor
                                  totalDays={r.days}
                                  types={types}
                                  value={allocationDraft}
                                  onChange={setAllocationDraft}
                                  estimatedCutBdt={allocationCutBdt}
                                />
                                <div className="flex flex-wrap gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={busyId === r.id}
                                    onClick={() => void adjustApprovedLwp(r.id)}
                                  >
                                    Save split
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setAdjustLwpTargetId(null);
                                      setAllocationDraft([]);
                                      setAllocationEmployeeId(null);
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setAdjustLwpTargetId(r.id);
                                    beginAllocationEdit(r);
                                  }}
                                >
                                  <Pencil />
                                  Edit types / LWP
                                </Button>
                              </div>
                            )}
                          </Can>
                        </div>
                      ))
                    )}
                    {approvedTotal > 0 ? (
                      <CrmDataTablePagination
                        page={approvedPage}
                        pageSize={approvedPageSize}
                        total={approvedTotal}
                        pageSizeOptions={LEAVE_PAGE_SIZE_OPTIONS}
                        onPageChange={setApprovedPage}
                        onPageSizeChange={(size) => {
                          setApprovedPageSize(Math.min(200, clampCrmPageSize(size, 10)));
                          setApprovedPage(1);
                        }}
                        className="-mx-3 -mb-3 mt-1"
                      />
                    ) : null}
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {tab === 'tracker' ? (
              <HrLeaveTrackerPanel types={types} syncYearMonth={yearMonth} />
            ) : null}

            {tab === 'late' ? <HrLateConsiderationPanel /> : null}

            {tab === 'calendar' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">Team leave calendar</CardTitle>
                    <FormSelect
                      value={calendarTypeId || '__all__'}
                      onChange={(v) =>
                        setCalendarTypeId(v === '__all__' ? '' : v)
                      }
                      options={[
                        { value: '__all__', label: 'All types' },
                        ...types.map((t) => ({ value: t.id, label: t.name })),
                      ]}
                    />
                  </div>
                </CardHeader>
                <CardContent className={ORDER_SECTION_BODY_CLASS}>
                  <LeaveMonthCalendar yearMonth={yearMonth} items={calendar} />
                </CardContent>
              </Card>
            ) : null}

            {tab === 'balances' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm">
                      Team balances ({balancesTotal})
                    </CardTitle>
                    <Input
                      className="h-8 max-w-xs"
                      value={balanceQuery}
                      onChange={(e) => setBalanceQuery(e.target.value)}
                      placeholder="Search employee or type…"
                    />
                  </div>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
                  {balancesTotal === 0 ? (
                    <LeaveEmptyState
                      title="No balances"
                      description="Employees get balances when leave types are active."
                    />
                  ) : balances.length === 0 ? (
                    <LeaveEmptyState
                      title="No matches"
                      description="Try another employee or leave type name."
                    />
                  ) : (
                    <LeaveBalanceTable
                      balances={balances}
                      editable={canManageLeave}
                      onSaveEntitled={async (id, entitledDays) => {
                        try {
                          await leaveApi.updateBalanceEntitlement(id, {
                            entitledDays,
                          });
                          toast.success('Entitlement updated');
                          await refresh();
                        } catch (error) {
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : 'Update failed',
                          );
                          throw error;
                        }
                      }}
                    />
                  )}
                  {balancesTotal > 0 ? (
                    <CrmDataTablePagination
                      page={balancePage}
                      pageSize={balancePageSize}
                      total={balancesTotal}
                      pageSizeOptions={LEAVE_PAGE_SIZE_OPTIONS}
                      onPageChange={setBalancePage}
                      onPageSizeChange={(size) => {
                        setBalancePageSize(Math.min(200, clampCrmPageSize(size, 25)));
                        setBalancePage(1);
                      }}
                      className="-mx-3 -mb-3 mt-1"
                    />
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            {tab === 'audit' ? (
              <Card className={ORDER_CARD_CLASS}>
                <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
                  <CardTitle className="text-sm">
                    Audit trail ({activitiesTotal})
                  </CardTitle>
                </CardHeader>
                <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-2')}>
                  {activitiesTotal === 0 ? (
                    <LeaveEmptyState title="No activity logged yet" />
                  ) : (
                    <div className="relative space-y-0">
                      {activities.map((a) => (
                        <div
                          key={a.id}
                          className="relative flex gap-3 border-l border-border pl-4 pb-4 last:pb-0"
                        >
                          <span className="absolute -left-1 top-1.5 size-2 rounded-full bg-[var(--brand-primary,#127a3b)]" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium">{a.label}</p>
                              <span className="text-[11px] tabular-nums text-muted-foreground">
                                {formatDateTime(a.createdAt)}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {a.description || a.action}
                              {a.actorName ? ` · ${a.actorName}` : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {activitiesTotal > 0 ? (
                    <CrmDataTablePagination
                      page={auditPage}
                      pageSize={auditPageSize}
                      total={activitiesTotal}
                      pageSizeOptions={LEAVE_AUDIT_PAGE_SIZE_OPTIONS}
                      onPageChange={setAuditPage}
                      onPageSizeChange={(size) => {
                        setAuditPageSize(Math.min(100, clampCrmPageSize(size, 25)));
                        setAuditPage(1);
                      }}
                      className="-mx-3 -mb-3 mt-1"
                    />
                  ) : null}
                </CardContent>
              </Card>
            ) : null}
          </>
        )}
      </div>
    </PageShell>
  );
}
