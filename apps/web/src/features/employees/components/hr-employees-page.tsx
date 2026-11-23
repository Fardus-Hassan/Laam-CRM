'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  AttendanceEmployee,
  AttendanceEmployeeCounts,
  HrOrgOption,
  HrOrgOptionKind,
  ListAttendanceEmployeesQuery,
  TenantUser,
} from '@laam/types';
import { Plus, RefreshCw, UserMinus, UsersRound } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  buildVisibleExport,
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  ReportColumnsMenu,
  type CrmSortState,
} from '@/components/data-table';
import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { ExportMenu } from '@/components/export-menu';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { PageShell } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { EmployeeDataTable } from '@/features/employees/components/employee-data-table';
import {
  EMPLOYEE_COLUMN_CHOICES,
  EMPLOYEE_EXPORT_COLUMNS,
} from '@/features/employees/components/employee-table-columns';
import { EmployeeFormDialog } from '@/features/employees/components/employee-form-dialog';
import { HrOrgOptionsDialog } from '@/features/employees/components/hr-org-options-panel';
import { LeaveEmptyState } from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { rbacApi } from '@/features/rbac/api/rbac-api';
import { HrProfileRequestsCard } from '@/features/self-service/components/hr-profile-requests-card';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { usePersistedHiddenColumns } from '@/hooks/use-persisted-hidden-columns';
import { rangeFromISO, toISODateRange } from '@/lib/date-range';
import { downloadTable, type TableExportFormat } from '@/lib/export-csv';
import { useReportBrand } from '@/features/brand/hooks/use-report-brand';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'active' | 'inactive';
type CrmAccessFilter = NonNullable<ListAttendanceEmployeesQuery['crmAccess']>;

const SORT_IDS = new Set([
  'employeeId',
  'name',
  'joiningDate',
  'tenure',
  'status',
  'department',
  'designation',
  'employee',
]);

function toApiSortBy(
  sort: CrmSortState | null,
): ListAttendanceEmployeesQuery['sortBy'] {
  if (!sort) return 'employeeId';
  if (sort.id === 'employee') return 'name';
  if (sort.id === 'status') return 'status';
  if (SORT_IDS.has(sort.id)) {
    return sort.id as NonNullable<ListAttendanceEmployeesQuery['sortBy']>;
  }
  return 'employeeId';
}

export function HrEmployeesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canManage = can('attendance.manage') || can('settings.manage');
  const { confirm, confirmDialog } = useConfirmDialog();

  const [employees, setEmployees] = React.useState<AttendanceEmployee[]>([]);
  const [listTotal, setListTotal] = React.useState(0);
  const [counts, setCounts] = React.useState<AttendanceEmployeeCounts>({
    total: 0,
    active: 0,
    inactive: 0,
  });
  const [departments, setDepartments] = React.useState<HrOrgOption[]>([]);
  const [designations, setDesignations] = React.useState<HrOrgOption[]>([]);
  const [users, setUsers] = React.useState<TenantUser[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debouncedQuery, setDebouncedQuery] = React.useState(queryParam(searchParams, 'q'));
  const [status, setStatus] = React.useState<StatusFilter>(
    (queryParam(searchParams, 'status', 'active') as StatusFilter) || 'active',
  );
  const [crmAccess, setCrmAccess] = React.useState<CrmAccessFilter>(
    (queryParam(searchParams, 'crm', 'all') as CrmAccessFilter) || 'all',
  );
  const [department, setDepartment] = React.useState(queryParam(searchParams, 'department', 'all'));
  const [designation, setDesignation] = React.useState(
    queryParam(searchParams, 'designation', 'all'),
  );
  const [joinedFrom, setJoinedFrom] = React.useState(
    queryParam(searchParams, 'joinedFrom'),
  );
  const [joinedTo, setJoinedTo] = React.useState(
    queryParam(searchParams, 'joinedTo'),
  );
  const [hiddenColumns, setHiddenColumns] = usePersistedHiddenColumns(
    'hr.employees.hiddenColumns',
    ['email', 'manager'],
  );
  const employeesBrand = useReportBrand('Employees');
  const joinedRange = React.useMemo(
    () =>
      joinedFrom && joinedTo ? rangeFromISO(joinedFrom, joinedTo) : undefined,
    [joinedFrom, joinedTo],
  );
  const [page, setPage] = React.useState(Number(queryParam(searchParams, 'page', '1')) || 1);
  const [pageSize, setPageSize] = React.useState(
    clampCrmPageSize(Number(queryParam(searchParams, 'pageSize', '25')) || 25),
  );
  const [sort, setSort] = React.useState<CrmSortState | null>({
    id: queryParam(searchParams, 'sort', 'employeeId') || 'employeeId',
    desc: searchParams.get('dir') === 'desc',
  });
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = React.useState(false);
  const [orgDialogKind, setOrgDialogKind] =
    React.useState<HrOrgOptionKind | null>(null);
  const [editing, setEditing] = React.useState<AttendanceEmployee | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const pageReady = React.useRef(false);
  React.useEffect(() => {
    if (!pageReady.current) {
      pageReady.current = true;
      return;
    }
    setPage(1);
    setSelectedIds(new Set());
  }, [debouncedQuery, status, crmAccess, department, designation, joinedFrom, joinedTo]);

  usePersistQuery(
    [
      { key: 'q', value: debouncedQuery },
      { key: 'status', value: status, omit: 'active' },
      { key: 'crm', value: crmAccess, omit: 'all' },
      { key: 'department', value: department, omit: 'all' },
      { key: 'designation', value: designation, omit: 'all' },
      { key: 'joinedFrom', value: joinedFrom },
      { key: 'joinedTo', value: joinedTo },
      { key: 'page', value: String(page), omit: '1' },
      { key: 'pageSize', value: String(pageSize), omit: '25' },
      { key: 'sort', value: sort?.id ?? 'employeeId', omit: 'employeeId' },
      { key: 'dir', value: sort?.desc ? 'desc' : 'asc', omit: 'asc' },
    ],
    (next) => {
      setQuery(next.q || '');
      setDebouncedQuery(next.q || '');
      setStatus((next.status || 'active') as StatusFilter);
      setCrmAccess((next.crm || 'all') as CrmAccessFilter);
      setDepartment(next.department || 'all');
      setDesignation(next.designation || 'all');
      setJoinedFrom(next.joinedFrom || '');
      setJoinedTo(next.joinedTo || '');
      setPage(Number(next.page) || 1);
      setPageSize(clampCrmPageSize(Number(next.pageSize) || 25));
      setSort({
        id: next.sort || 'employeeId',
        desc: next.dir === 'desc',
      });
    },
  );

  const refreshOptions = React.useCallback(async () => {
    const [deptList, desigList] = await Promise.all([
      attendanceApi.listHrOptions('department'),
      attendanceApi.listHrOptions('designation'),
    ]);
    setDepartments(deptList);
    setDesignations(desigList);
  }, []);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [paged, countData, userList] = await Promise.all([
        attendanceApi.listEmployeesPaged({
          q: debouncedQuery || undefined,
          status,
          crmAccess: crmAccess === 'all' ? undefined : crmAccess,
          department: department === 'all' ? undefined : department,
          designation: designation === 'all' ? undefined : designation,
          joinedFrom: joinedFrom || undefined,
          joinedTo: joinedTo || undefined,
          page,
          pageSize,
          sortBy: toApiSortBy(sort),
          sortDir: sort?.desc ? 'desc' : 'asc',
        }),
        attendanceApi.employeeCounts(),
        rbacApi.listUsers('').catch(() => [] as TenantUser[]),
        refreshOptions(),
      ]);
      setEmployees(paged.items);
      setListTotal(paged.total);
      setCounts(countData);
      setUsers(userList);
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const visible = new Set(paged.items.map((e) => e.id));
        return new Set([...prev].filter((id) => visible.has(id)));
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQuery,
    status,
    crmAccess,
    department,
    designation,
    joinedFrom,
    joinedTo,
    page,
    pageSize,
    sort,
    refreshOptions,
  ]);

  const syncedRef = React.useRef(false);
  React.useEffect(() => {
    if (!canManage || syncedRef.current) return;
    syncedRef.current = true;
    void (async () => {
      try {
        const result = await attendanceApi.syncEmployeesFromUsers();
        const added = result.created + (result.linkedByEmail ?? 0);
        if (added > 0) {
          toast.success(
            `Repaired ${added} people link${added === 1 ? '' : 's'} from CRM users`,
          );
          await refresh();
        }
      } catch {
        // Non-blocking
      }
    })();
  }, [canManage, refresh]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(row: AttendanceEmployee) {
    setEditing(row);
    setFormOpen(true);
  }

  function openView(row: AttendanceEmployee) {
    router.push(`/dashboard/hr/employees/${row.id}`);
  }

  async function handleDeactivate(row: AttendanceEmployee) {
    const ok = await confirm({
      title: `Deactivate ${row.name}?`,
      description:
        'They stay in HR history for attendance and payroll. If they have an active CRM login, it will be suspended.',
      confirmLabel: 'Deactivate',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await attendanceApi.deleteEmployee(row.id);
      toast.success('Employee deactivated');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Deactivate failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row: AttendanceEmployee) {
    const ok = await confirm({
      title: `Permanently delete ${row.name}?`,
      description:
        'Only works for a duplicate or empty record with no attendance, leave, payroll, roster, or assets. If they have history, we’ll show what is blocking — use Deactivate if they left.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await attendanceApi.purgeEmployee(row.id);
      toast.success('Employee deleted');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleReactivate(row: AttendanceEmployee) {
    const ok = await confirm({
      title: `Reactivate ${row.name}?`,
      description:
        'They become active in the directory again. A suspended CRM login will be reactivated.',
      confirmLabel: 'Reactivate',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await attendanceApi.updateEmployee(row.id, { isActive: true });
      toast.success('Employee reactivated');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reactivate failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDeactivate() {
    const targets = employees.filter(
      (e) => selectedIds.has(e.id) && e.isActive,
    );
    if (targets.length === 0) {
      toast.error('Select active employees to deactivate');
      return;
    }
    const ok = await confirm({
      title: `Deactivate ${targets.length} employee${targets.length === 1 ? '' : 's'}?`,
      description:
        'Active CRM logins linked to these people will be suspended. HR history stays.',
      confirmLabel: 'Deactivate selected',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      let done = 0;
      for (const row of targets) {
        await attendanceApi.deleteEmployee(row.id);
        done += 1;
      }
      toast.success(`Deactivated ${done} employee${done === 1 ? '' : 's'}`);
      setSelectedIds(new Set());
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Bulk deactivate failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncFromUsers() {
    setBusy(true);
    try {
      const result = await attendanceApi.syncEmployeesFromUsers();
      const added = result.created + (result.linkedByEmail ?? 0);
      if (added > 0) {
        toast.success(
          `Repaired ${added} profile${added === 1 ? '' : 's'} (${result.created} new, ${result.linkedByEmail ?? 0} linked by email)`,
        );
      } else {
        toast.success('Everyone is already linked — nothing to repair');
      }
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Repair failed');
    } finally {
      setBusy(false);
    }
  }

  const listFilters = React.useMemo(
    () => ({
      q: debouncedQuery || undefined,
      status,
      crmAccess: crmAccess === 'all' ? undefined : crmAccess,
      department: department === 'all' ? undefined : department,
      designation: designation === 'all' ? undefined : designation,
      joinedFrom: joinedFrom || undefined,
      joinedTo: joinedTo || undefined,
      sortBy: toApiSortBy(sort),
      sortDir: (sort?.desc ? 'desc' : 'asc') as 'asc' | 'desc',
    }),
    [
      debouncedQuery,
      status,
      crmAccess,
      department,
      designation,
      joinedFrom,
      joinedTo,
      sort,
    ],
  );

  async function handleExport(
    format: TableExportFormat,
    brand = employeesBrand,
  ) {
    const toastId = toast.loading('Preparing employees export…');
    try {
      const items: AttendanceEmployee[] = [];
      let p = 1;
      let total = Number.POSITIVE_INFINITY;
      while (items.length < total) {
        const paged = await attendanceApi.listEmployeesPaged({
          ...listFilters,
          page: p,
          pageSize: 200,
        });
        total = paged.total;
        items.push(...paged.items);
        if (!paged.items.length) break;
        p += 1;
        if (p > 250) break;
      }
      if (!items.length) {
        toast.error('Nothing to export for current filters', { id: toastId });
        return;
      }
      const truncated = items.length < total;
      const bundle = buildVisibleExport(
        EMPLOYEE_EXPORT_COLUMNS,
        hiddenColumns,
        items,
      );
      downloadTable(
        'employees',
        bundle.headers,
        bundle.rows,
        format,
        brand,
      );
      toast.success(
        truncated
          ? `Exported ${items.length} of ${total} (narrow filters if needed)`
          : format === 'pdf'
            ? `PDF ready · ${items.length} row(s)`
            : `${format.toUpperCase()} · ${items.length} row(s)`,
        { id: toastId },
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed', {
        id: toastId,
      });
    }
  }

  function applyJoinedRange(next: DateRange | undefined) {
    const iso = toISODateRange(next);
    if (!iso) {
      setJoinedFrom('');
      setJoinedTo('');
      return;
    }
    setJoinedFrom(iso.from);
    setJoinedTo(iso.to);
  }

  return (
    <PageShell
      title="Employees"
      description="Master people directory — add staff once here for HR and CRM."
    >
      <div className={cn('flex flex-col', ORDER_PAGE_GAP)}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Primary place to hire. Invite CRM login from the profile, or manage roles later under Users.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ReportColumnsMenu
              columns={[...EMPLOYEE_COLUMN_CHOICES]}
              hidden={hiddenColumns}
              onHiddenChange={setHiddenColumns}
            />
            <ExportMenu
              filename="employees"
              title="Employees"
              headers={[]}
              rows={[[]]}
              disabled={loading || listTotal === 0}
              disabledHint={
                loading
                  ? 'Loading…'
                  : 'No employees match the current filters'
              }
              onExport={(format, brand) => void handleExport(format, brand)}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={loading || busy}
              onClick={() => void refresh()}
            >
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Can permission={['attendance.manage', 'settings.manage']}>
              <Button
                variant="outline"
                size="sm"
                disabled={loading || busy}
                onClick={() => void handleSyncFromUsers()}
                title="Admin repair: create/link missing employee rows for CRM users"
              >
                <UsersRound className="size-4" />
                Repair links
              </Button>
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" />
                Add employee
              </Button>
            </Can>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['Total', counts.total],
            ['Active', counts.active],
            ['Inactive', counts.inactive],
          ].map(([label, value]) => (
            <Card key={String(label)} className={ORDER_CARD_CLASS}>
              <CardContent className="py-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-2xl font-semibold tabular-nums">{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="text-sm">Filters</CardTitle>
          </CardHeader>
          <CardContent
            className={cn(
              ORDER_SECTION_BODY_CLASS,
              'grid gap-3 sm:grid-cols-2 lg:grid-cols-5',
            )}
          >
            <FormField label="Search" className="sm:col-span-2 lg:col-span-1">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, email, phone, PIN…"
              />
            </FormField>
            <FormField label="Joined (range)" className="sm:col-span-2">
              <DateRangePicker
                value={joinedRange}
                onChange={applyJoinedRange}
                allowAllTime
                disableFuture
                placeholder="Any joining date"
                align="start"
              />
            </FormField>
            <FormField label="Status">
              <FormSelect
                value={status}
                onChange={(v) => setStatus(v as StatusFilter)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'active', label: 'Active' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
                placeholder="Status"
              />
            </FormField>
            <FormField label="CRM access">
              <FormSelect
                value={crmAccess}
                onChange={(v) => setCrmAccess(v as CrmAccessFilter)}
                options={[
                  { value: 'all', label: 'All CRM states' },
                  { value: 'hr_only', label: 'HR only (no login)' },
                  { value: 'linked', label: 'Has CRM login' },
                  { value: 'invited', label: 'CRM invited' },
                  { value: 'active', label: 'CRM active' },
                  { value: 'suspended', label: 'CRM suspended' },
                ]}
                placeholder="CRM access"
              />
            </FormField>
            <FormField
              label="Department"
              labelAction={
                canManage ? (
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline"
                    onClick={() => setOrgDialogKind('department')}
                  >
                    Manage
                  </button>
                ) : undefined
              }
            >
              <FormSelect
                value={department}
                onChange={setDepartment}
                options={[
                  { value: 'all', label: 'All departments' },
                  ...departments.map((d) => ({
                    value: d.label,
                    label: d.label,
                  })),
                ]}
                placeholder="Department"
              />
            </FormField>
            <FormField
              label="Designation"
              labelAction={
                canManage ? (
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline"
                    onClick={() => setOrgDialogKind('designation')}
                  >
                    Manage
                  </button>
                ) : undefined
              }
            >
              <FormSelect
                value={designation}
                onChange={setDesignation}
                options={[
                  { value: 'all', label: 'All designations' },
                  ...designations.map((d) => ({
                    value: d.label,
                    label: d.label,
                  })),
                ]}
                placeholder="Designation"
              />
            </FormField>
          </CardContent>
        </Card>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader
            className={cn(
              ORDER_SECTION_HEADER_CLASS,
              'flex-row items-center justify-between gap-2',
            )}
          >
            <CardTitle className="text-sm">
              Directory ({listTotal}
              {listTotal !== counts.total
                ? ` filtered · ${counts.total} total`
                : ''}
              )
            </CardTitle>
            {canManage && selectedIds.size > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void handleBulkDeactivate()}
              >
                <UserMinus className="size-4" />
                Deactivate ({selectedIds.size})
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {!loading && counts.total === 0 ? (
              <div className="space-y-3 text-center">
                <LeaveEmptyState
                  title="No employees yet"
                  description={
                    canManage
                      ? 'Add people here once — with optional CRM invite. Attendance, leave, roster, and payroll all use this directory.'
                      : 'Ask an HR admin to add employees.'
                  }
                />
                {canManage ? (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="size-4" />
                    Add employee
                  </Button>
                ) : null}
              </div>
            ) : !loading && listTotal === 0 ? (
              <LeaveEmptyState
                title="No matches"
                description="Try clearing search or filters."
              />
            ) : (
              <EmployeeDataTable
                rows={employees}
                selectedIds={selectedIds}
                onSelectionChange={setSelectedIds}
                isLoading={loading}
                page={page}
                pageSize={pageSize}
                total={listTotal}
                pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(clampCrmPageSize(size, 25));
                  setPage(1);
                }}
                showPagination={listTotal > 0}
                sort={sort}
                onSortChange={(next) => {
                  setSort(next);
                  setPage(1);
                }}
                hiddenColumns={hiddenColumns}
                canManage={canManage}
                busy={busy}
                onView={openView}
                onEdit={openEdit}
                onDeactivate={(row) => void handleDeactivate(row)}
                onReactivate={(row) => void handleReactivate(row)}
                onDelete={(row) => void handleDelete(row)}
              />
            )}
          </CardContent>
        </Card>

        <HrProfileRequestsCard onReviewed={refresh} />
      </div>

      <HrOrgOptionsDialog
        open={orgDialogKind != null}
        initialKind={orgDialogKind ?? 'department'}
        departments={departments}
        designations={designations}
        onOpenChange={(next) => {
          if (!next) setOrgDialogKind(null);
        }}
        onChanged={() => void refreshOptions()}
        onRenamed={(kind, from, to) => {
          if (kind === 'department' && department === from) setDepartment(to);
          if (kind === 'designation' && designation === from) setDesignation(to);
        }}
        onHidden={(kind, label) => {
          if (kind === 'department' && department === label) setDepartment('all');
          if (kind === 'designation' && designation === label) setDesignation('all');
        }}
      />

      <EmployeeFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => void refresh()}
        initial={editing}
        users={users}
        departments={departments}
        designations={designations}
        onOptionsChanged={() => void refreshOptions()}
      />

      {confirmDialog}
    </PageShell>
  );
}
