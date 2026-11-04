'use client';

import * as React from 'react';
import type { PayrollPayItemType } from '@laam/types';
import { ChevronDown, ChevronUp, FileUp } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { PayrollPayItemImportDialog } from '@/features/payroll/components/payroll-pay-item-import-dialog';
import { cn } from '@/lib/utils';

type EmployeeRow = { employeeId: string; name: string; code: string | null };

const PROFILE_PAGE_SIZE = 200;
const MAX_PROFILE_PAGES = 25;

const cellKey = (employeeId: string, typeId: string) => `${employeeId}:${typeId}`;

async function loadSalariedEmployees(): Promise<EmployeeRow[]> {
  const byId = new Map<string, EmployeeRow>();
  for (let page = 1; page <= MAX_PROFILE_PAGES; page += 1) {
    const res = await payrollApi.listProfilesPaged({ page, pageSize: PROFILE_PAGE_SIZE });
    for (const p of res.items) {
      if (!byId.has(p.employeeId)) {
        byId.set(p.employeeId, {
          employeeId: p.employeeId,
          name: p.employeeName,
          code: p.employeeCode ?? null,
        });
      }
    }
    if (page * PROFILE_PAGE_SIZE >= res.total) break;
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Monthly amounts for "enter amount each month" pay items (arrear, loan, TA/DA…). */
export function PayrollPayItemEntriesCard({
  yearMonth,
  canManage,
  periodStatus,
  onSaved,
}: {
  yearMonth: string;
  canManage: boolean;
  periodStatus: 'draft' | 'approved' | 'paid' | null;
  onSaved?: (needsRegenerate: boolean) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [types, setTypes] = React.useState<PayrollPayItemType[]>([]);
  const [employees, setEmployees] = React.useState<EmployeeRow[]>([]);
  const [saved, setSaved] = React.useState<Record<string, number>>({});
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [search, setSearch] = React.useState('');
  const [importOpen, setImportOpen] = React.useState(false);

  const locked = !canManage || (periodStatus != null && periodStatus !== 'draft');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [allTypes, entries, staff] = await Promise.all([
        payrollApi.listPayItemTypes(),
        payrollApi.listPayItemEntries(yearMonth),
        loadSalariedEmployees(),
      ]);
      const manual = allTypes.filter((t) => t.isActive && t.calcMode === 'manual');
      const amounts: Record<string, number> = {};
      for (const e of entries) amounts[cellKey(e.employeeId, e.typeId)] = e.amountBdt;
      setTypes(manual);
      setEmployees(staff);
      setSaved(amounts);
      setValues(
        Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, String(v)])),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not load monthly amounts');
    } finally {
      setLoading(false);
    }
  }, [yearMonth]);

  React.useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const changes = React.useMemo(() => {
    const out: Array<{ employeeId: string; typeId: string; amountBdt: number }> = [];
    for (const emp of employees) {
      for (const t of types) {
        const key = cellKey(emp.employeeId, t.id);
        const next = Math.max(0, Number(values[key] ?? '') || 0);
        if (next !== (saved[key] ?? 0)) {
          out.push({ employeeId: emp.employeeId, typeId: t.id, amountBdt: next });
        }
      }
    }
    return out;
  }, [employees, types, values, saved]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.name.toLowerCase().includes(q) || (e.code ?? '').toLowerCase().includes(q),
    );
  }, [employees, search]);

  const totals = React.useMemo(
    () =>
      Object.fromEntries(
        types.map((t) => [
          t.id,
          employees.reduce(
            (sum, e) => sum + (Number(values[cellKey(e.employeeId, t.id)] ?? '') || 0),
            0,
          ),
        ]),
      ),
    [types, employees, values],
  );

  async function handleSave() {
    if (changes.length === 0) return;
    setSaving(true);
    try {
      const res = await payrollApi.savePayItemEntries({ yearMonth, entries: changes });
      toast.success(
        res.needsRegenerate
          ? 'Amounts saved. Regenerate the draft to put them on payslips.'
          : 'Amounts saved. They apply when you generate this month.',
      );
      onSaved?.(res.needsRegenerate);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">Monthly amounts: {yearMonth}</CardTitle>
          <div className="flex flex-wrap items-center gap-1">
            {!locked ? (
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp className="size-4" />
                Upload Excel
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
              {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              {open ? 'Hide' : 'Enter arrear, TA/DA…'}
            </Button>
          </div>
        </div>
      </CardHeader>
      <PayrollPayItemImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        yearMonth={yearMonth}
        onImported={(needsRegenerate) => {
          onSaved?.(needsRegenerate);
          if (open) void load();
        }}
      />
      {open ? (
        <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-3')}>
          <p className="text-sm text-muted-foreground">
            Type this month&apos;s amount for each employee, or use Upload Excel for many at
            once. Leave blank or 0 for none. Items worked out automatically (PF %, revenue
            stamp) and loan instalments from the Loans tab are not listed here.
          </p>
          {periodStatus && periodStatus !== 'draft' ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              This month is {periodStatus}. Amounts are locked.
            </p>
          ) : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : types.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No “enter amount each month” items are turned on.
            </p>
          ) : employees.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No employees have a salary profile yet.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Input
                  className="h-8 max-w-xs"
                  placeholder="Search employee…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {!locked ? (
                  <Button
                    size="sm"
                    disabled={saving || changes.length === 0}
                    onClick={() => void handleSave()}
                  >
                    {changes.length > 0 ? `Save ${changes.length} change(s)` : 'Saved'}
                  </Button>
                ) : null}
              </div>
              <div className="max-h-[520px] overflow-auto rounded-lg border border-border/60">
                <table className="w-full min-w-max text-sm">
                  <thead className="sticky top-0 z-10 bg-muted">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Employee</th>
                      {types.map((t) => (
                        <th key={t.id} className="px-2 py-2 text-right font-medium">
                          {t.name}
                          <span className="block text-[10px] font-normal text-muted-foreground">
                            {t.kind === 'earning' ? 'adds' : 'cuts'}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((emp) => (
                      <tr key={emp.employeeId} className="border-t border-border/40">
                        <td className="px-3 py-1.5">
                          <span className="font-medium">{emp.name}</span>
                          {emp.code ? (
                            <span className="ml-2 text-xs text-muted-foreground">{emp.code}</span>
                          ) : null}
                        </td>
                        {types.map((t) => {
                          const key = cellKey(emp.employeeId, t.id);
                          return (
                            <td key={t.id} className="px-2 py-1">
                              <Input
                                type="number"
                                min={0}
                                inputMode="decimal"
                                className="h-8 w-28 text-right tabular-nums"
                                value={values[key] ?? ''}
                                placeholder="0"
                                disabled={locked || saving}
                                onChange={(e) =>
                                  setValues((v) => ({ ...v, [key]: e.target.value }))
                                }
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 bg-muted">
                    <tr className="border-t border-border/60">
                      <td className="px-3 py-2 font-medium">Total</td>
                      {types.map((t) => (
                        <td key={t.id} className="px-2 py-2 text-right font-medium tabular-nums">
                          ৳{Math.round(totals[t.id] ?? 0).toLocaleString('en-US')}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </CardContent>
      ) : null}
    </Card>
  );
}
