'use client';

import * as React from 'react';
import type { EmployeeLoan, EmployeeLoanKind } from '@laam/types';
import { ChevronDown, ChevronRight, HandCoins, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  AttendanceMonthPicker,
  currentYearMonth,
} from '@/features/attendance/components/attendance-shared';
import { EmployeePicker } from '@/features/employees/components/employee-picker';
import { LeaveEmptyState, LeaveSegmentedControl } from '@/features/leave/components/leave-ui';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';

type Filter = 'active' | 'closed' | 'all';

type DialogState =
  | { mode: 'create' }
  | { mode: 'repay'; loan: EmployeeLoan }
  | { mode: 'instalment'; loan: EmployeeLoan }
  | null;

const KIND_LABEL: Record<EmployeeLoanKind, string> = {
  loan: 'Loan',
  advance: 'Salary advance',
};

function money(n: number): string {
  return `৳${Math.round(n).toLocaleString('en-US')}`;
}

function nextYearMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

function StatusBadge({ status }: { status: EmployeeLoan['status'] }) {
  const tone =
    status === 'active'
      ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
      : status === 'closed'
        ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
        : 'bg-muted text-muted-foreground';
  return (
    <Badge variant="secondary" className={cn('capitalize', tone)}>
      {status === 'closed' ? 'Repaid / closed' : status}
    </Badge>
  );
}

/** Loans and salary advances, cut from pay in monthly instalments on generate. */
export function PayrollLoansCard({ canManage }: { canManage: boolean }) {
  const [filter, setFilter] = React.useState<Filter>('active');
  const [loans, setLoans] = React.useState<EmployeeLoan[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState<DialogState>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      setLoans(await payrollApi.listLoans(filter === 'closed' ? 'all' : filter));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not load loans');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const rows = React.useMemo(
    () => (filter === 'closed' ? loans.filter((l) => l.status !== 'active') : loans),
    [loans, filter],
  );

  const active = loans.filter((l) => l.status === 'active');
  const outstanding = active.reduce((s, l) => s + l.outstandingBdt, 0);
  const monthly = active.reduce((s, l) => s + Math.min(l.instalmentBdt, l.outstandingBdt), 0);

  async function changeStatus(loan: EmployeeLoan, status: 'closed' | 'cancelled') {
    const question =
      status === 'cancelled'
        ? `Cancel this ${KIND_LABEL[loan.kind].toLowerCase()} for ${loan.employeeName}? Use this only if it was entered by mistake.`
        : `Close this ${KIND_LABEL[loan.kind].toLowerCase()} for ${loan.employeeName}? ${money(loan.outstandingBdt)} is still unpaid and will no longer be cut from salary.`;
    if (!window.confirm(question)) return;
    setBusyId(loan.id);
    try {
      await payrollApi.updateLoan(loan.id, { status });
      toast.success(status === 'cancelled' ? 'Cancelled' : 'Closed');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">Loans & salary advances</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <LeaveSegmentedControl
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'closed', label: 'Closed' },
                { value: 'all', label: 'All' },
              ]}
            />
            {canManage ? (
              <Button size="sm" onClick={() => setDialog({ mode: 'create' })}>
                <Plus className="size-4" />
                New loan / advance
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        <p className="text-sm text-muted-foreground">
          The monthly instalment is cut automatically when payroll is generated, and counts
          as repaid once that payroll is approved. A loan closes by itself when fully
          repaid.
        </p>

        {filter !== 'closed' ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Active loans', value: String(active.length) },
              { label: 'Still to recover', value: money(outstanding) },
              { label: 'Cut each month', value: money(monthly) },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="text-xl font-semibold tabular-nums">{s.value}</p>
              </div>
            ))}
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <LeaveEmptyState
            title={filter === 'active' ? 'No active loans' : 'Nothing here'}
            description="Loans and salary advances you give to employees appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border/60">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="w-8" />
                  <th className="px-3 py-2 text-left font-medium">Employee</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-3 py-2 text-right font-medium">Monthly</th>
                  <th className="px-3 py-2 text-right font-medium">Repaid</th>
                  <th className="px-3 py-2 text-right font-medium">Left</th>
                  <th className="px-3 py-2 text-left font-medium">From</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((loan) => {
                  const isOpen = expanded === loan.id;
                  const progress =
                    loan.principalBdt > 0
                      ? Math.min(100, (loan.repaidBdt / loan.principalBdt) * 100)
                      : 0;
                  return (
                    <React.Fragment key={loan.id}>
                      <tr className="border-t border-border/40 align-top">
                        <td className="px-2 py-2">
                          <button
                            type="button"
                            aria-label={isOpen ? 'Hide repayments' : 'Show repayments'}
                            className="rounded p-0.5 text-muted-foreground hover:bg-muted"
                            onClick={() => setExpanded(isOpen ? null : loan.id)}
                          >
                            {isOpen ? (
                              <ChevronDown className="size-4" />
                            ) : (
                              <ChevronRight className="size-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium">{loan.employeeName}</p>
                          {loan.employeeCode ? (
                            <p className="text-xs text-muted-foreground">{loan.employeeCode}</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">{KIND_LABEL[loan.kind]}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {money(loan.principalBdt)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {money(loan.instalmentBdt)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {money(loan.repaidBdt)}
                          <div className="mt-1 h-1 w-full rounded bg-muted">
                            <div
                              className="h-1 rounded bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          <span className="font-medium">{money(loan.outstandingBdt)}</span>
                          {loan.status === 'active' ? (
                            <p className="text-xs text-muted-foreground">
                              {loan.instalmentsLeft} month(s)
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">{loan.startYearMonth}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={loan.status} />
                        </td>
                        <td className="px-3 py-2">
                          {canManage && loan.status === 'active' ? (
                            <div className="flex flex-wrap justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyId === loan.id}
                                onClick={() => setDialog({ mode: 'repay', loan })}
                              >
                                Cash repaid
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyId === loan.id}
                                onClick={() => setDialog({ mode: 'instalment', loan })}
                              >
                                Change monthly
                              </Button>
                              {loan.repayments.length === 0 ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  disabled={busyId === loan.id}
                                  onClick={() => void changeStatus(loan, 'cancelled')}
                                >
                                  Cancel
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive"
                                  disabled={busyId === loan.id}
                                  onClick={() => void changeStatus(loan, 'closed')}
                                >
                                  Close
                                </Button>
                              )}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="bg-muted/20">
                          <td />
                          <td colSpan={9} className="px-3 py-2">
                            {loan.note ? (
                              <p className="mb-2 text-xs text-muted-foreground">
                                Note: {loan.note}
                              </p>
                            ) : null}
                            {loan.repayments.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                No repayments yet.
                              </p>
                            ) : (
                              <ul className="space-y-1 text-xs">
                                {loan.repayments.map((r) => (
                                  <li key={r.id} className="flex flex-wrap gap-x-3">
                                    <span className="w-16 tabular-nums">{r.yearMonth}</span>
                                    <span className="w-20 text-right tabular-nums">
                                      {money(r.amountBdt)}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {r.source === 'payroll' ? 'Cut from salary' : 'Paid in cash'}
                                      {r.note ? ` · ${r.note}` : ''}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              Given by {loan.createdByName ?? 'unknown'} on{' '}
                              {formatDate(loan.createdAt)}
                            </p>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <LoanDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onDone={() => {
          setDialog(null);
          void load();
        }}
      />
    </Card>
  );
}

function LoanDialog({
  state,
  onClose,
  onDone,
}: {
  state: DialogState;
  onClose: () => void;
  onDone: () => void;
}) {
  const [employeeId, setEmployeeId] = React.useState('');
  const [kind, setKind] = React.useState<EmployeeLoanKind>('loan');
  const [amount, setAmount] = React.useState('');
  const [instalment, setInstalment] = React.useState('');
  const [month, setMonth] = React.useState(currentYearMonth());
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!state) return;
    setEmployeeId('');
    setKind('loan');
    setAmount(
      state.mode === 'repay' ? String(Math.min(state.loan.instalmentBdt, state.loan.outstandingBdt)) : '',
    );
    setInstalment(state.mode === 'instalment' ? String(state.loan.instalmentBdt) : '');
    setMonth(state.mode === 'create' ? nextYearMonth(currentYearMonth()) : currentYearMonth());
    setNote('');
  }, [state]);

  const amountN = Number(amount) || 0;
  const instalmentN = Number(instalment) || 0;

  let error: string | null = null;
  if (state?.mode === 'create') {
    if (!employeeId) error = 'Choose the employee';
    else if (amountN <= 0) error = 'Enter the amount given';
    else if (instalmentN <= 0) error = 'Enter the monthly instalment';
    else if (instalmentN > amountN) error = 'Monthly instalment cannot be more than the amount';
  } else if (state?.mode === 'repay') {
    if (amountN <= 0) error = 'Enter the amount received';
    else if (amountN > state.loan.outstandingBdt) {
      error = `Only ${money(state.loan.outstandingBdt)} is left to repay`;
    }
  } else if (state?.mode === 'instalment') {
    if (instalmentN <= 0) error = 'Enter the monthly instalment';
  }

  async function submit() {
    if (!state || error) return;
    setSaving(true);
    try {
      if (state.mode === 'create') {
        await payrollApi.createLoan({
          employeeId,
          kind,
          principalBdt: amountN,
          instalmentBdt: instalmentN,
          startYearMonth: month,
          note: note.trim() || null,
        });
        toast.success(`${KIND_LABEL[kind]} recorded`);
      } else if (state.mode === 'repay') {
        await payrollApi.addLoanRepayment(state.loan.id, {
          yearMonth: month,
          amountBdt: amountN,
          note: note.trim() || null,
        });
        toast.success('Repayment recorded');
      } else {
        await payrollApi.updateLoan(state.loan.id, { instalmentBdt: instalmentN });
        toast.success('Monthly instalment updated');
      }
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const title =
    state?.mode === 'create'
      ? 'New loan / salary advance'
      : state?.mode === 'repay'
        ? `Cash repayment: ${state.loan.employeeName}`
        : state?.mode === 'instalment'
          ? `Change monthly instalment: ${state.loan.employeeName}`
          : '';

  const months =
    state?.mode === 'create' && amountN > 0 && instalmentN > 0
      ? Math.ceil(amountN / instalmentN)
      : state?.mode === 'instalment' && instalmentN > 0
        ? Math.ceil(state.loan.outstandingBdt / instalmentN)
        : null;

  return (
    <Dialog open={state !== null} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {state?.mode === 'create'
              ? 'The instalment is cut from salary every month from the start month until it is repaid.'
              : state?.mode === 'repay'
                ? `Money the employee paid back outside payroll. ${money(state.loan.outstandingBdt)} is left.`
                : state?.mode === 'instalment'
                  ? `${money(state.loan.outstandingBdt)} is left. Applies from the next payroll you generate.`
                  : null}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          {state?.mode === 'create' ? (
            <>
              <FormField label="Employee">
                <EmployeePicker
                  value={employeeId}
                  onChange={setEmployeeId}
                  placeholder="Select employee"
                  portal={false}
                />
              </FormField>
              <FormField label="Type">
                <FormSelect
                  value={kind}
                  onChange={(v) => setKind(v as EmployeeLoanKind)}
                  options={[
                    { value: 'loan', label: 'Loan' },
                    { value: 'advance', label: 'Salary advance' },
                  ]}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Amount given (৳)">
                  <Input
                    type="number"
                    min={0}
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </FormField>
                <FormField label="Cut each month (৳)">
                  <Input
                    type="number"
                    min={0}
                    inputMode="decimal"
                    value={instalment}
                    onChange={(e) => setInstalment(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label="First cut in payroll of" hint="Must be a month not yet approved">
                <AttendanceMonthPicker value={month} onChange={setMonth} />
              </FormField>
            </>
          ) : null}

          {state?.mode === 'repay' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Amount received (৳)">
                <Input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </FormField>
              <FormField label="Month">
                <AttendanceMonthPicker value={month} onChange={setMonth} />
              </FormField>
            </div>
          ) : null}

          {state?.mode === 'instalment' ? (
            <FormField label="Cut each month (৳)">
              <Input
                type="number"
                min={0}
                inputMode="decimal"
                value={instalment}
                onChange={(e) => setInstalment(e.target.value)}
              />
            </FormField>
          ) : null}

          {state?.mode !== 'instalment' ? (
            <FormField label="Note (optional)">
              <Input
                value={note}
                maxLength={200}
                placeholder={state?.mode === 'repay' ? 'e.g. Receipt #12' : 'e.g. Medical emergency'}
                onChange={(e) => setNote(e.target.value)}
              />
            </FormField>
          ) : null}

          {error ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">{error}</p>
          ) : months ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <HandCoins className="size-3.5" />
              Repaid in about {months} month(s).
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving || Boolean(error)} onClick={() => void submit()}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
