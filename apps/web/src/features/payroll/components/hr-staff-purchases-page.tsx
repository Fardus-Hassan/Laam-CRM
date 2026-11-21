'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type {
  StaffProductPurchase,
  StaffProductPurchaseStatus,
} from '@laam/types';
import { CheckCircle2, Pencil, Plus, ShoppingBag, XCircle } from 'lucide-react';
import { toast } from 'sonner';

import { Can } from '@/components/auth/can';
import {
  clampCrmPageSize,
  CRM_PAGE_SIZE_OPTIONS,
  CrmDataTable,
  type CrmColumnDef,
} from '@/components/data-table';
import { FormField } from '@/components/form/form-field';
import { PageShell } from '@/components/layout/page-shell';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { EmployeeNameLink } from '@/features/employees/components/employee-name-link';
import {
  AttendanceMonthPicker,
  currentYearMonth,
} from '@/features/attendance/components/attendance-shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormTextarea } from '@/components/form/form-textarea';
import { useConfirmDialog } from '@/components/ui/use-confirm-dialog';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  LeaveEmptyState,
  LeaveSegmentedControl,
} from '@/features/leave/components/leave-ui';
import { CreateOrderProductsSection } from '@/features/orders/components/create-order/create-order-products-section';
import {
  ORDER_CARD_CLASS,
  ORDER_PAGE_GAP,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { useCreateOrderForm } from '@/features/orders/hooks/use-create-order-form';
import { staffPurchasesApi } from '@/features/payroll/api/staff-purchases-api';
import { formatCurrency } from '@/lib/format';
import { queryParam, usePersistQuery } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | StaffProductPurchaseStatus;

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(n));
}

function StatusBadge({ status }: { status: StaffProductPurchaseStatus }) {
  const tone =
    status === 'approved'
      ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
      : status === 'deducted'
        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
        : status === 'cancelled'
          ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300'
          : 'bg-amber-500/15 text-amber-900 dark:text-amber-300';
  return (
    <Badge variant="secondary" className={cn('capitalize', tone)}>
      {status}
    </Badge>
  );
}

export function HrStaffPurchasesPage() {
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const canManage =
    can('payroll.manage') || can('attendance.manage');
  const { confirm, confirmDialog } = useConfirmDialog();
  const [yearMonth, setYearMonth] = React.useState(
    queryParam(searchParams, 'month', currentYearMonth()),
  );
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>(
    (queryParam(searchParams, 'status', 'all') as StatusFilter) || 'all',
  );
  const [query, setQuery] = React.useState(queryParam(searchParams, 'q'));
  const [debouncedQuery, setDebouncedQuery] = React.useState(queryParam(searchParams, 'q'));
  usePersistQuery(
    [
      { key: 'month', value: yearMonth, omit: currentYearMonth() },
      { key: 'status', value: statusFilter, omit: 'all' },
      { key: 'q', value: debouncedQuery },
    ],
    (next) => {
      setYearMonth(next.month || currentYearMonth());
      setStatusFilter((next.status || 'all') as StatusFilter);
      setQuery(next.q || '');
      setDebouncedQuery(next.q || '');
    },
  );
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [listTotal, setListTotal] = React.useState(0);
  const [rows, setRows] = React.useState<StaffProductPurchase[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [employeeId, setEmployeeId] = React.useState('');
  const [createYearMonth, setCreateYearMonth] = React.useState(currentYearMonth);
  const [notes, setNotes] = React.useState('');
  const form = useCreateOrderForm();

  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    setPage(1);
  }, [yearMonth, statusFilter, debouncedQuery]);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [paged] = await Promise.all([
        staffPurchasesApi.listPaged({
          yearMonth,
          ...(statusFilter !== 'all' ? { status: statusFilter } : {}),
          q: debouncedQuery || undefined,
          page,
          pageSize,
        }),
      ]);
      setRows(paged.items);
      setListTotal(paged.total);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  }, [yearMonth, statusFilter, debouncedQuery, page, pageSize]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  function mapFormLines() {
    return form.state.lineItems.map((item) => ({
      productId: item.productId,
      variantId: item.variationId || null,
      productName: item.productName,
      variantLabel: item.variationLabel || null,
      unitPriceBdt: item.unitPrice,
      qty: item.quantity,
      discountType: 'flat' as const,
      discountValue: item.discount,
      lineTotalBdt: item.subtotal,
    }));
  }

  function openCreate() {
    setEditingId(null);
    setEmployeeId('');
    setCreateYearMonth(yearMonth);
    setNotes('');
    form.reset();
    setCreateOpen(true);
  }

  function openEdit(row: StaffProductPurchase) {
    setEditingId(row.id);
    setEmployeeId(row.employeeId);
    setCreateYearMonth(row.yearMonth);
    setNotes(row.notes ?? '');
    form.reset();
    form.patch({
      lineItems: row.lines.map((line, index) => ({
        id: `line-edit-${row.id}-${index}`,
        productId: line.productId,
        productName: line.productName,
        variationId: line.variantId ?? '',
        variationLabel: line.variantLabel ?? '',
        unitPrice: line.unitPriceBdt,
        quantity: line.qty,
        discount: line.discountValue,
        subtotal: line.lineTotalBdt,
      })),
    });
    setCreateOpen(true);
  }

  async function handleSavePurchase() {
    if (!employeeId) {
      toast.error('Select an employee');
      return;
    }
    if (form.state.lineItems.length === 0) {
      toast.error('Add at least one product');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        employeeId,
        yearMonth: createYearMonth,
        notes: notes.trim() || null,
        lines: mapFormLines(),
      };
      if (editingId) {
        await staffPurchasesApi.update(editingId, payload);
        toast.success('Staff purchase updated');
      } else {
        await staffPurchasesApi.create(payload);
        toast.success('Staff purchase created (draft)');
      }
      setCreateOpen(false);
      setEditingId(null);
      await refresh();
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : editingId
            ? 'Update failed'
            : 'Create failed',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(row: StaffProductPurchase) {
    const ok = await confirm({
      title: `Approve purchase for ${row.employeeName}?`,
      description: `Total ৳${money(row.totalBdt)} will be deducted when payroll for ${row.yearMonth} is generated.`,
      confirmLabel: 'Approve',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await staffPurchasesApi.approve(row.id);
      toast.success('Purchase approved');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Approve failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(row: StaffProductPurchase) {
    const ok = await confirm({
      title: `Cancel purchase for ${row.employeeName}?`,
      description: `This draft/approved purchase (৳${money(row.totalBdt)}) will be cancelled.`,
      confirmLabel: 'Cancel purchase',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await staffPurchasesApi.cancel(row.id);
      toast.success('Purchase cancelled');
      if (result.requiresPayrollRegenerate) {
        toast.warning(
          `Regenerate payroll for ${result.yearMonth} to reflect this cancellation.`,
        );
      }
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Cancel failed');
    } finally {
      setBusy(false);
    }
  }

  const columns = React.useMemo<CrmColumnDef<StaffProductPurchase>[]>(
    () => [
      {
        id: 'employee',
        accessorKey: 'employeeName',
        header: 'Employee',
        meta: { priority: 'primary', label: 'Employee' },
        enableSorting: true,
        cell: ({ row }) => (
          <div>
            <div className="font-medium">
              <EmployeeNameLink
                employeeId={row.original.employeeId}
                name={row.original.employeeName}
              />
            </div>
            <div className="text-xs text-muted-foreground">
              {row.original.employeeCode || '—'}
            </div>
          </div>
        ),
      },
      {
        id: 'month',
        accessorKey: 'yearMonth',
        header: 'Month',
        meta: { priority: 'secondary', label: 'Month', align: 'middle' },
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.yearMonth}</span>
        ),
      },
      {
        id: 'lines',
        header: 'Lines',
        meta: { priority: 'hidden-mobile', label: 'Lines', align: 'middle' },
        cell: ({ row }) => (
          <span className="tabular-nums">{row.original.lines.length}</span>
        ),
      },
      {
        id: 'total',
        accessorKey: 'totalBdt',
        header: 'Total',
        meta: { priority: 'primary', label: 'Total', align: 'middle' },
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            ৳{money(row.original.totalBdt)}
          </span>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: 'Status',
        meta: { priority: 'secondary', label: 'Status', align: 'middle' },
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        meta: { priority: 'primary', label: 'Actions', align: 'middle' },
        size: 160,
        cell: ({ row }) => {
          const r = row.original;
          if (!canManage) return null;
          return (
            <div className="flex flex-wrap gap-1">
              {r.status === 'draft' ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => openEdit(r)}
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleApprove(r)}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Approve
                  </Button>
                </>
              ) : null}
              {r.status === 'draft' || r.status === 'approved' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  disabled={busy}
                  onClick={() => void handleCancel(r)}
                >
                  <XCircle className="size-3.5" />
                  Cancel
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers use latest confirm/busy
    [canManage, busy],
  );

  return (
    <PageShell
      title="Staff purchases (PPC)"
      description="Staff buy company products at internal price. Approve cuts stock and deducts on payroll generate; a separate approver may be required by org rules."
      breadcrumbs={[
        { label: 'HR', href: '/dashboard/hr/attendance' },
        { label: 'Staff purchases' },
      ]}
    >
      {confirmDialog}
      <div className={cn(ORDER_PAGE_GAP, 'space-y-4')}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <AttendanceMonthPicker value={yearMonth} onChange={setYearMonth} />
            <LeaveSegmentedControl
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'draft', label: 'Draft' },
                { value: 'approved', label: 'Approved' },
                { value: 'deducted', label: 'Deducted' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
            <FormField label="Search" className="min-w-[200px]">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Employee name or code…"
              />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/hr/payroll">Payroll</Link>
            </Button>
            <Can permission={['payroll.manage', 'attendance.manage']}>
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-4" />
                New purchase
              </Button>
            </Can>
          </div>
        </div>

        <Card className={ORDER_CARD_CLASS}>
          <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShoppingBag className="size-4" />
              Purchases · {yearMonth}
            </CardTitle>
          </CardHeader>
          <CardContent className={ORDER_SECTION_BODY_CLASS}>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : listTotal === 0 ? (
              <LeaveEmptyState
                title="No staff purchases"
                description="New purchase → pick employee + products → Approve (cuts stock; separate approver may be required) → Generate payroll for that month."
              />
            ) : (
              <CrmDataTable
                columns={columns}
                data={rows}
                getRowId={(row) => row.id}
                page={page}
                pageSize={pageSize}
                total={listTotal}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(clampCrmPageSize(size, 25));
                  setPage(1);
                }}
                pageSizeOptions={[...CRM_PAGE_SIZE_OPTIONS]}
                showPagination={listTotal > 0}
                showToolbar={false}
                enableRowSelection={false}
                density="compact"
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setEditingId(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId
                ? 'Edit staff product purchase'
                : 'New staff product purchase'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Employee">
                <EmployeePicker
                  value={employeeId}
                  onChange={setEmployeeId}
                  placeholder="Select employee"
                />
              </FormField>
              <FormField label="Payroll month">
                <AttendanceMonthPicker
                  value={createYearMonth}
                  onChange={setCreateYearMonth}
                />
              </FormField>
            </div>
            <CreateOrderProductsSection form={form} variant="lines-only" />
            <div className="flex justify-end text-sm tabular-nums text-muted-foreground">
              Subtotal{' '}
              <span className="ml-2 font-medium text-foreground">
                {formatCurrency(
                  form.state.lineItems.reduce((s, l) => s + l.subtotal, 0),
                )}
              </span>
            </div>
            <FormField label="Notes (optional)">
              <FormTextarea
                value={notes}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setNotes(e.target.value)
                }
                rows={2}
                placeholder="Optional note"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={busy}
            >
              Close
            </Button>
            <Button disabled={busy} onClick={() => void handleSavePurchase()}>
              {editingId ? 'Save changes' : 'Save draft'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
