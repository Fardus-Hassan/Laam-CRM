'use client';

import * as React from 'react';
import Link from 'next/link';
import type {
  AttendanceEmployee,
  EmployeeAsset,
  EmployeeAssetCategory,
  EmployeeSalaryProfile,
  LeaveBalance,
  LeaveRequest,
  PayrollLine,
  RosterAssignment,
  StaffProductPurchase,
} from '@laam/types';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import { CrmDataTablePagination } from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { currentYearMonth } from '@/features/attendance/components/attendance-shared';
import {
  DenseField,
  DensePanel,
  DenseRow,
  DenseSection,
  EmptyHint as ChromeEmptyHint,
} from '@/features/employees/components/employee-profile-chrome';
import { LeaveStatusBadge } from '@/features/leave/components/leave-ui';
import { leaveApi } from '@/features/leave/api/leave-api';
import { incentiveApi } from '@/features/incentive/api/incentive-api';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { staffPurchasesApi } from '@/features/payroll/api/staff-purchases-api';
import { rosterApi } from '@/features/roster/api/roster-api';
import { attendanceApi } from '@/features/settings/api/attendance-api';
import { MyRosterCard } from '@/features/self-service/components/my-roster-card';
import { formatDate } from '@/lib/format';

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function todayYmd() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function money(n: number) {
  return `৳${Math.round(n).toLocaleString('en-BD')}`;
}

function TabLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-[11px]">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

function EmptyHint({ children }: { children: React.ReactNode }) {
  return <ChromeEmptyHint>{children}</ChromeEmptyHint>;
}

function LoadingHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-6 text-center text-[12px] text-muted-foreground">
      {children}
    </p>
  );
}

const ASSET_CATEGORY_OPTIONS: Array<{
  value: EmployeeAssetCategory;
  label: string;
}> = [
  { value: 'laptop', label: 'Laptop' },
  { value: 'phone', label: 'Phone' },
  { value: 'sim', label: 'SIM' },
  { value: 'id_card', label: 'ID card' },
  { value: 'accessory', label: 'Accessory' },
  { value: 'other', label: 'Other' },
];

export function EmployeeLeaveTab({ employeeId }: { employeeId: string }) {
  const [balances, setBalances] = React.useState<LeaveBalance[]>([]);
  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const year = Number(currentYearMonth().slice(0, 4));
        const [b, r] = await Promise.all([
          leaveApi.listBalancesPaged({
            employeeId,
            year,
            page: 1,
            pageSize: 50,
          }),
          leaveApi.listRequestsPaged({
            employeeId,
            page: 1,
            pageSize: 25,
          }),
        ]);
        if (!cancelled) {
          setBalances(b.items);
          setRequests(r.items);
        }
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load leave');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  if (loading) return <LoadingHint>Loading leave…</LoadingHint>;

  return (
    <div className="space-y-3">
      <DensePanel
        title={`Balances · ${currentYearMonth().slice(0, 4)}`}
        action={<TabLink href="/dashboard/hr/leave">Open Leave</TabLink>}
      >
        {balances.length === 0 ? (
          <EmptyHint>No balances yet.</EmptyHint>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {balances.map((b) => {
              const entitled = Math.max(1, Number(b.entitledDays) || 1);
              const remaining = Number(b.remainingDays) || 0;
              const pct = Math.min(
                100,
                Math.round((remaining / entitled) * 100),
              );
              return (
                <div
                  key={b.id}
                  className="rounded-md border bg-muted/15 px-3 py-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[13px] font-semibold leading-snug">
                      {b.leaveTypeName}
                    </p>
                    <p className="text-[15px] font-semibold tabular-nums">
                      {remaining}
                      <span className="text-[11px] font-normal text-muted-foreground">
                        /{entitled}
                      </span>
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] tabular-nums text-muted-foreground">
                    Used {b.usedDays} · Pending {b.pendingDays}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </DensePanel>
      <DensePanel title="Recent requests">
        {requests.length === 0 ? (
          <EmptyHint>No leave requests.</EmptyHint>
        ) : (
          requests.map((r) => (
            <DenseRow
              key={r.id}
              title={`${r.leaveTypeName} · ${formatDate(r.fromDate)}${
                r.toDate !== r.fromDate ? ` → ${formatDate(r.toDate)}` : ''
              }`}
              meta={`${r.days} day(s)${r.reason ? ` · ${r.reason}` : ''}`}
              trailing={<LeaveStatusBadge status={r.status} />}
            />
          ))
        )}
      </DensePanel>
    </div>
  );
}

export function EmployeeSalaryTab({
  employeeId,
  employeeName,
}: {
  employeeId: string;
  employeeName: string;
}) {
  const [profile, setProfile] = React.useState<EmployeeSalaryProfile | null>(
    null,
  );
  const [lines, setLines] = React.useState<
    Array<PayrollLine & { yearMonth: string }>
  >([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const profiles = await payrollApi.listProfilesPaged({
          employeeId,
          page: 1,
          pageSize: 5,
        });
        const latest =
          [...profiles.items].sort((a, b) =>
            (b.effectiveFrom ?? '').localeCompare(a.effectiveFrom ?? ''),
          )[0] ?? null;
        if (!cancelled) setProfile(latest);

        const periods = await payrollApi.listPeriods();
        const recent = [...periods]
          .sort((a, b) => b.yearMonth.localeCompare(a.yearMonth))
          .slice(0, 6);
        const slips: Array<PayrollLine & { yearMonth: string }> = [];
        for (const p of recent) {
          try {
            const period = await payrollApi.getPeriod(p.yearMonth);
            const hit = (period.lines ?? []).find(
              (l) => l.employeeId === employeeId,
            );
            if (hit) slips.push({ ...hit, yearMonth: p.yearMonth });
          } catch {
            // skip missing period
          }
        }
        if (!cancelled) setLines(slips);
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load salary');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId, employeeName]);

  if (loading) return <LoadingHint>Loading salary…</LoadingHint>;

  return (
    <div className="space-y-3">
      <DensePanel
        title="Salary profile"
        action={
          <TabLink href="/dashboard/hr/payroll?tab=salaries">
            Open Payroll
          </TabLink>
        }
      >
        {!profile ? (
          <EmptyHint>No salary profile yet.</EmptyHint>
        ) : (
          <DenseSection cols="tight">
            <DenseField label="Basic" value={money(profile.basicBdt)} />
            <DenseField
              label="Allowances"
              value={money(profile.allowancesTotalBdt)}
            />
            <DenseField label="Gross" value={money(profile.grossBdt)} />
            <DenseField
              label="Effective from"
              value={
                profile.effectiveFrom ? formatDate(profile.effectiveFrom) : '—'
              }
            />
            <DenseField
              label="Working days"
              value={profile.expectedWorkingDays ?? 'Follows payroll rules'}
            />
            <DenseField
              label="Late penalty / day"
              value={money(profile.latePenaltyBdt ?? 0)}
            />
          </DenseSection>
        )}
      </DensePanel>
      <DensePanel title="Recent payslips">
        {lines.length === 0 ? (
          <EmptyHint>No payroll lines yet.</EmptyHint>
        ) : (
          lines.map((l) => (
            <DenseRow
              key={`${l.yearMonth}-${l.id}`}
              title={l.yearMonth}
              meta={`Gross ${money(l.grossBdt)} · Net ${money(l.netBdt)}`}
            />
          ))
        )}
      </DensePanel>
    </div>
  );
}

export function EmployeeRosterTab({ employeeId }: { employeeId: string }) {
  const [rows, setRows] = React.useState<RosterAssignment[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [reloadKey, setReloadKey] = React.useState(0);
  const today = todayYmd();
  const to = addDaysYmd(today, 21);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const list = await rosterApi.listAssignments(today, to, { employeeId });
        if (!cancelled) {
          setRows([...list].sort((a, b) => a.date.localeCompare(b.date)));
        }
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load roster');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId, today, to, reloadKey]);

  return (
    <div className="space-y-4">
      <Can permission={['attendance.manage', 'settings.manage']}>
        <MyRosterCard
          employeeId={employeeId}
          canEditShift
          canEditOffDays
          onSaved={() => setReloadKey((k) => k + 1)}
        />
      </Can>
      {loading ? (
        <LoadingHint>Loading roster…</LoadingHint>
      ) : (
        <RosterAssignmentsPanel rows={rows} today={today} to={to} />
      )}
    </div>
  );
}

function RosterAssignmentsPanel({
  rows,
  today,
  to,
}: {
  rows: RosterAssignment[];
  today: string;
  to: string;
}) {
  return (
    <DensePanel
      title={`Roster · ${formatDate(today)} → ${formatDate(to)}`}
      action={<TabLink href="/dashboard/hr/roster">Open Roster</TabLink>}
    >
      {rows.length === 0 ? (
        <EmptyHint>No roster assignments in this range.</EmptyHint>
      ) : (
        rows.map((r) => (
          <DenseRow
            key={`${r.employeeId}-${r.date}`}
            title={formatDate(r.date)}
            trailing={
              <span className="text-[12px] tabular-nums text-muted-foreground">
                {r.isOff
                  ? 'Off'
                  : r.shiftTemplateName ||
                    `${r.effectiveStartTime ?? r.startTime ?? '—'}–${r.effectiveEndTime ?? r.endTime ?? '—'}`}
              </span>
            }
          />
        ))
      )}
    </DensePanel>
  );
}

export function EmployeePurchasesTab({ employeeId }: { employeeId: string }) {
  const [rows, setRows] = React.useState<StaffProductPurchase[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const paged = await staffPurchasesApi.listPaged({
          employeeId,
          page: 1,
          pageSize: 30,
        });
        if (!cancelled) setRows(paged.items);
      } catch (e) {
        if (!cancelled) {
          toast.error(
            e instanceof Error ? e.message : 'Failed to load purchases',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  if (loading) return <LoadingHint>Loading purchases…</LoadingHint>;

  return (
    <DensePanel
      title="Staff purchases"
      action={
        <TabLink href="/dashboard/hr/staff-purchases">Open purchases</TabLink>
      }
    >
      {rows.length === 0 ? (
        <EmptyHint>No purchases.</EmptyHint>
      ) : (
        rows.map((r) => (
          <DenseRow
            key={r.id}
            title={`${r.yearMonth} · ${r.lines.length} item(s)`}
            meta={money(r.totalBdt)}
            trailing={
              <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                {r.status}
              </Badge>
            }
          />
        ))
      )}
    </DensePanel>
  );
}

export function EmployeeKpiTab({
  userId,
}: {
  userId: string | null | undefined;
}) {
  const [lines, setLines] = React.useState<
    Array<{
      planName?: string | null;
      agentName?: string | null;
      actualValue?: number | null;
      incentiveBdt?: number | null;
      totalPayBdt?: number | null;
      warning?: string | null;
    }>
  >([]);
  const [assignments, setAssignments] = React.useState<
    Array<{ planName?: string | null; agentName: string; isActive: boolean }>
  >([]);
  const [loading, setLoading] = React.useState(true);
  const ym = currentYearMonth();

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!userId) {
        setLoading(false);
        setLines([]);
        setAssignments([]);
        return;
      }
      setLoading(true);
      try {
        const [overview, perf] = await Promise.all([
          incentiveApi.getOverview(),
          incentiveApi.getPerformance(ym),
        ]);
        if (cancelled) return;
        setAssignments(
          (overview.assignments ?? [])
            .filter((a) => a.userId === userId)
            .map((a) => ({
              planName: a.planName,
              agentName: a.agentName,
              isActive: a.isActive,
            })),
        );
        setLines(
          (perf.lines ?? [])
            .filter((l) => l.userId === userId)
            .map((l) => ({
              planName: l.planName,
              agentName: l.agentName,
              actualValue: l.actualValue,
              incentiveBdt: l.incentiveBdt,
              totalPayBdt: l.totalPayBdt,
              warning: l.warning,
            })),
        );
      } catch (e) {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : 'Failed to load KPI');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, ym]);

  if (!userId) {
    return (
      <EmptyHint>
        No CRM login linked — KPI/incentive needs a linked user.
      </EmptyHint>
    );
  }

  if (loading) return <LoadingHint>Loading KPI…</LoadingHint>;

  return (
    <div className="space-y-3">
      <DensePanel
        title="Assignments"
        action={<TabLink href="/dashboard/incentive">Open Incentive</TabLink>}
      >
        {assignments.length === 0 ? (
          <EmptyHint>No incentive assignment.</EmptyHint>
        ) : (
          assignments.map((a, i) => (
            <DenseRow
              key={`${a.agentName}-${i}`}
              title={a.planName || 'Plan'}
              trailing={
                <Badge
                  variant={a.isActive ? 'default' : 'secondary'}
                  className="h-5 px-1.5 text-[10px]"
                >
                  {a.isActive ? 'Active' : 'Inactive'}
                </Badge>
              }
            />
          ))
        )}
      </DensePanel>
      <DensePanel title={`Performance · ${ym}`}>
        {lines.length === 0 ? (
          <EmptyHint>No performance rows.</EmptyHint>
        ) : (
          lines.map((l, i) => (
            <DenseRow
              key={i}
              title={l.planName || 'Plan'}
              meta={`Actual ${l.actualValue ?? '—'} · Incentive ${money(
                l.incentiveBdt ?? 0,
              )}${
                l.totalPayBdt != null ? ` · Total ${money(l.totalPayBdt)}` : ''
              }${l.warning ? ` · ${l.warning}` : ''}`}
            />
          ))
        )}
      </DensePanel>
    </div>
  );
}

export function EmployeeAssetsTab({ employeeId }: { employeeId: string }) {
  const [assets, setAssets] = React.useState<EmployeeAsset[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [name, setName] = React.useState('');
  const [category, setCategory] =
    React.useState<EmployeeAssetCategory>('laptop');
  const [serial, setSerial] = React.useState('');
  const [assignedOn, setAssignedOn] = React.useState(todayYmd());
  const [editingAsset, setEditingAsset] = React.useState<EmployeeAsset | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setAssets(await attendanceApi.listAssets(employeeId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function fillAssetForm(asset: EmployeeAsset | null) {
    setEditingAsset(asset);
    setName(asset?.name ?? '');
    setCategory(asset?.category ?? 'laptop');
    setSerial(asset?.serialNumber ?? '');
    setAssignedOn(asset?.assignedOn ?? todayYmd());
  }

  async function handleAdd() {
    if (!name.trim()) {
      toast.error('Enter asset name');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        serialNumber: serial.trim() || null,
        assignedOn,
      };
      if (editingAsset) {
        await attendanceApi.updateAsset(employeeId, editingAsset.id, payload);
        toast.success('Asset updated');
      } else {
        await attendanceApi.createAsset(employeeId, payload);
        toast.success('Asset added');
      }
      fillAssetForm(null);
      await load();
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : editingAsset
            ? 'Could not update asset'
            : 'Could not add asset',
      );
    } finally {
      setSaving(false);
    }
  }

  async function markReturned(asset: EmployeeAsset) {
    setSaving(true);
    try {
      await attendanceApi.updateAsset(employeeId, asset.id, {
        status: 'returned',
        returnedOn: todayYmd(),
      });
      toast.success('Marked returned');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function removeAsset(asset: EmployeeAsset) {
    setSaving(true);
    try {
      await attendanceApi.deleteAsset(employeeId, asset.id);
      toast.success('Removed');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <Can permission="attendance.manage">
        <DensePanel title={editingAsset ? 'Edit asset' : 'Assign asset'}>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Name">
              <Input
                className="h-8"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="MacBook / Samsung A15"
              />
            </FormField>
            <FormField label="Category">
              <FormSelect
                value={category}
                onChange={(v) => setCategory(v as EmployeeAssetCategory)}
                options={ASSET_CATEGORY_OPTIONS}
              />
            </FormField>
            <FormField label="Serial / IMEI">
              <Input
                className="h-8"
                value={serial}
                onChange={(e) => setSerial(e.target.value)}
              />
            </FormField>
            <FormField label="Assigned on">
              <Input
                type="date"
                className="h-8"
                value={assignedOn}
                onChange={(e) => setAssignedOn(e.target.value)}
              />
            </FormField>
            <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
              <Button
                size="sm"
                className="h-8 w-fit text-xs"
                disabled={saving}
                onClick={() => void handleAdd()}
              >
                <Plus className="mr-1 size-3.5" />
                {editingAsset ? 'Save asset' : 'Add asset'}
              </Button>
              {editingAsset ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={saving}
                  onClick={() => fillAssetForm(null)}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
          </div>
        </DensePanel>
      </Can>

      <DensePanel title="Company assets">
        {loading ? (
          <EmptyHint>Loading…</EmptyHint>
        ) : assets.length === 0 ? (
          <EmptyHint>No assets issued.</EmptyHint>
        ) : (
          assets.map((a) => (
            <DenseRow
              key={a.id}
              title={
                <>
                  {a.name}{' '}
                  <span className="text-[11px] font-normal text-muted-foreground">
                    ({a.category})
                  </span>
                </>
              }
              meta={`Assigned ${formatDate(a.assignedOn)}${
                a.serialNumber ? ` · ${a.serialNumber}` : ''
              }${a.returnedOn ? ` · Returned ${formatDate(a.returnedOn)}` : ''}`}
              trailing={
                <div className="flex items-center gap-1">
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                    {a.status}
                  </Badge>
                  <Can permission="attendance.manage">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 px-0"
                      disabled={saving}
                      onClick={() => fillAssetForm(a)}
                      aria-label={`Edit ${a.name}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    {a.status === 'assigned' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        disabled={saving}
                        onClick={() => void markReturned(a)}
                      >
                        Return
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 px-0"
                      disabled={saving}
                      onClick={() => void removeAsset(a)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </Can>
                </div>
              }
            />
          ))
        )}
      </DensePanel>
    </div>
  );
}

export function EmployeeAccessTab({
  employee,
}: {
  employee: AttendanceEmployee;
}) {
  return (
    <DensePanel title="Access & reporting">
      <DenseSection cols="tight">
        <DenseField label="CRM user" value={employee.userName} />
        <DenseField label="CRM email" value={employee.userEmail} />
        <DenseField
          label="CRM status"
          value={
            employee.userStatus || (employee.userId ? 'linked' : 'HR only')
          }
        />
        <DenseField label="Manager" value={employee.managerName} />
        <DenseField label="Manager email" value={employee.managerEmail} />
        <DenseField label="Device PIN" value={employee.devicePin} />
        <DenseField label="Active" value={employee.isActive ? 'Yes' : 'No'} />
      </DenseSection>
    </DensePanel>
  );
}

export function EmployeeTimelineTab({
  employeeId,
  employeeName,
}: {
  employeeId: string;
  employeeName: string;
}) {
  const [items, setItems] = React.useState<
    Array<{ at: string; title: string; detail?: string }>
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [events, requests, purchases] = await Promise.all([
          attendanceApi.listCareerEvents(employeeId, {
            page: 1,
            pageSize: 20,
          }),
          leaveApi.listRequestsPaged({
            employeeId,
            page: 1,
            pageSize: 20,
          }),
          staffPurchasesApi.listPaged({
            employeeId,
            page: 1,
            pageSize: 20,
          }),
        ]);
        if (cancelled) return;
        const feed: Array<{ at: string; title: string; detail?: string }> = [];
        for (const e of events.items) {
          feed.push({
            at: e.effectiveDate || e.createdAt.slice(0, 10),
            title: `Career · ${e.kind}`,
            detail: e.notes || undefined,
          });
        }
        for (const r of requests.items) {
          feed.push({
            at: r.createdAt.slice(0, 10),
            title: `Leave · ${r.leaveTypeName} (${r.status})`,
            detail: `${formatDate(r.fromDate)} → ${formatDate(r.toDate)}`,
          });
        }
        for (const p of purchases.items) {
          feed.push({
            at: p.createdAt.slice(0, 10),
            title: `Purchase · ${p.yearMonth} (${p.status})`,
            detail: money(p.totalBdt),
          });
        }
        feed.sort((a, b) => b.at.localeCompare(a.at));
        setItems(feed.slice(0, 60));
      } catch (e) {
        if (!cancelled) {
          toast.error(
            e instanceof Error ? e.message : 'Failed to load timeline',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [employeeId, employeeName]);

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = items.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (loading) return <LoadingHint>Loading timeline…</LoadingHint>;

  return (
    <DensePanel title="Timeline">
      {items.length === 0 ? (
        <EmptyHint>No events yet.</EmptyHint>
      ) : (
        pageItems.map((it, i) => (
          <DenseRow
            key={`${it.at}-${i}`}
            title={it.title}
            meta={it.detail}
            trailing={
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {formatDate(it.at)}
              </span>
            }
          />
        ))
      )}
      {items.length > 0 ? (
        <CrmDataTablePagination
          page={safePage}
          pageSize={pageSize}
          total={items.length}
          pageSizeOptions={[5, 10, 25]}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          className="mt-2 rounded-md border border-border/70 px-2"
        />
      ) : null}
    </DensePanel>
  );
}
