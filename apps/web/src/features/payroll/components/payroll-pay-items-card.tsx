'use client';

import * as React from 'react';
import type {
  PayrollPayItemCalcMode,
  PayrollPayItemKind,
  PayrollPayItemType,
} from '@laam/types';
import { PAYROLL_MAX_PAY_ITEM_TYPES } from '@laam/types';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { cn } from '@/lib/utils';

const MODE_OPTIONS: Array<{ value: PayrollPayItemCalcMode; label: string }> = [
  { value: 'manual', label: 'Enter amount each month' },
  { value: 'percent_basic', label: '% of basic' },
  { value: 'percent_gross', label: '% of gross' },
  { value: 'fixed', label: 'Fixed ৳ every month' },
];

const KIND_OPTIONS: Array<{ value: PayrollPayItemKind; label: string }> = [
  { value: 'earning', label: 'Earning (adds to pay)' },
  { value: 'deduction', label: 'Deduction (cuts pay)' },
];

type Draft = {
  name: string;
  calcMode: PayrollPayItemCalcMode;
  value: string;
  minEarningsBdt: string;
};

function toDraft(t: PayrollPayItemType): Draft {
  return {
    name: t.name,
    calcMode: t.calcMode,
    value: String(t.value),
    minEarningsBdt: String(t.minEarningsBdt),
  };
}

function ruleSummary(t: Pick<PayrollPayItemType, 'calcMode' | 'value' | 'minEarningsBdt'>): string {
  switch (t.calcMode) {
    case 'manual':
      return 'HR enters the amount per employee on the payroll run';
    case 'percent_basic':
      return `${t.value}% of basic, every employee`;
    case 'percent_gross':
      return `${t.value}% of gross (basic + allowances), every employee`;
    case 'fixed':
      return t.minEarningsBdt > 0
        ? `৳${t.value} when total earnings reach ৳${t.minEarningsBdt}`
        : `৳${t.value} for every employee`;
  }
}

/**
 * Org-defined extra earnings and deductions. Each one becomes its own column on
 * the salary sheet, so adding one here adds it to the Excel too.
 */
export function PayrollPayItemsCard({
  canManage,
  onChanged,
}: {
  canManage: boolean;
  onChanged?: (types: PayrollPayItemType[]) => void;
}) {
  const [types, setTypes] = React.useState<PayrollPayItemType[]>([]);
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newKind, setNewKind] = React.useState<PayrollPayItemKind>('earning');
  const [newMode, setNewMode] = React.useState<PayrollPayItemCalcMode>('manual');
  const [newValue, setNewValue] = React.useState('0');
  const [newMin, setNewMin] = React.useState('0');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const rows = await payrollApi.listPayItemTypes();
      setTypes(rows);
      setDrafts(Object.fromEntries(rows.map((t) => [t.id, toDraft(t)])));
      onChanged?.(rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not load pay items');
    } finally {
      setLoading(false);
    }
  }, [onChanged]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const activeCount = types.filter((t) => t.isActive).length;
  const locked = !canManage || busy;

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  function patchDraft(id: string, patch: Partial<Draft>) {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  }

  function isDirty(t: PayrollPayItemType): boolean {
    const d = drafts[t.id];
    if (!d) return false;
    return (
      d.name.trim() !== t.name ||
      d.calcMode !== t.calcMode ||
      Number(d.value) !== t.value ||
      Number(d.minEarningsBdt) !== t.minEarningsBdt
    );
  }

  function saveRow(t: PayrollPayItemType) {
    const d = drafts[t.id];
    if (!d?.name.trim()) {
      toast.error('Name is required');
      return;
    }
    void run(
      () =>
        payrollApi.updatePayItemType(t.id, {
          name: d.name.trim(),
          calcMode: d.calcMode,
          value: Number(d.value) || 0,
          minEarningsBdt: Number(d.minEarningsBdt) || 0,
        }),
      `Saved “${d.name.trim()}”. Regenerate the draft to apply.`,
    );
  }

  function addItem() {
    const name = newName.trim();
    if (!name) {
      toast.error('Enter a name');
      return;
    }
    void run(async () => {
      await payrollApi.createPayItemType({
        name,
        kind: newKind,
        calcMode: newMode,
        value: Number(newValue) || 0,
        minEarningsBdt: Number(newMin) || 0,
      });
      setNewName('');
      setNewValue('0');
      setNewMin('0');
    }, `Added “${name}”. It now shows as a column on the salary sheet.`);
  }

  const groups: Array<{ kind: PayrollPayItemKind; title: string }> = [
    { kind: 'earning', title: 'Earnings' },
    { kind: 'deduction', title: 'Deductions' },
  ];

  return (
    <Card className={ORDER_CARD_CLASS}>
      <CardHeader className={ORDER_SECTION_HEADER_CLASS}>
        <CardTitle className="text-sm">
          Extra earnings & deductions ({activeCount}/{PAYROLL_MAX_PAY_ITEM_TYPES})
        </CardTitle>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        <p className="text-sm text-muted-foreground">
          Arrear, mobile bill, TA/DA, tax, loan, advance, PF, revenue stamp, or
          anything your company adds later. Each active item gets its own column
          on the Excel salary sheet. Turned-off items stay on past sheets.
        </p>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          groups.map((g) => (
            <div key={g.kind} className="space-y-2">
              <p className="text-sm font-medium">{g.title}</p>
              <ul className="space-y-2">
                {types
                  .filter((t) => t.kind === g.kind)
                  .map((t) => {
                    const d = drafts[t.id] ?? toDraft(t);
                    const showValue = d.calcMode !== 'manual';
                    return (
                      <li
                        key={t.id}
                        className={cn(
                          'space-y-2 rounded-lg border border-border/60 px-3 py-2',
                          !t.isActive && 'opacity-60',
                        )}
                      >
                        <div className="flex flex-wrap items-end gap-2">
                          <FormField label="Name" className="min-w-[160px] flex-1">
                            <Input
                              value={d.name}
                              maxLength={60}
                              disabled={locked}
                              onChange={(e) => patchDraft(t.id, { name: e.target.value })}
                            />
                          </FormField>
                          <FormField label="How it is worked out" className="min-w-[200px]">
                            <FormSelect
                              value={d.calcMode}
                              disabled={locked}
                              searchable={false}
                              onChange={(v) =>
                                patchDraft(t.id, { calcMode: v as PayrollPayItemCalcMode })
                              }
                              options={MODE_OPTIONS}
                              placeholder="Select"
                            />
                          </FormField>
                          {showValue ? (
                            <FormField
                              label={d.calcMode === 'fixed' ? 'Amount ৳' : 'Percent'}
                              className="w-28"
                            >
                              <Input
                                type="number"
                                min={0}
                                max={d.calcMode === 'fixed' ? undefined : 100}
                                step="0.01"
                                value={d.value}
                                disabled={locked}
                                onChange={(e) => patchDraft(t.id, { value: e.target.value })}
                              />
                            </FormField>
                          ) : null}
                          {d.calcMode === 'fixed' ? (
                            <FormField label="Only if earnings ≥ ৳" className="w-36">
                              <Input
                                type="number"
                                min={0}
                                value={d.minEarningsBdt}
                                disabled={locked}
                                onChange={(e) =>
                                  patchDraft(t.id, { minEarningsBdt: e.target.value })
                                }
                              />
                            </FormField>
                          ) : null}
                          {!t.isActive ? <Badge variant="secondary">Off</Badge> : null}
                          {canManage ? (
                            <div className="flex gap-1">
                              {isDirty(t) ? (
                                <Button size="sm" disabled={busy} onClick={() => saveRow(t)}>
                                  Save
                                </Button>
                              ) : null}
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      payrollApi.updatePayItemType(t.id, {
                                        isActive: !t.isActive,
                                      }),
                                    t.isActive
                                      ? `“${t.name}” turned off`
                                      : `“${t.name}” turned on`,
                                  )
                                }
                              >
                                {t.isActive ? 'Turn off' : 'Turn on'}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">{ruleSummary(t)}</p>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))
        )}
        {canManage ? (
          <div className="flex flex-wrap items-end gap-2 border-t border-border/60 pt-4">
            <FormField label="New item name" className="min-w-[160px] flex-1">
              <Input
                placeholder="e.g. Festival bonus"
                value={newName}
                maxLength={60}
                disabled={busy || activeCount >= PAYROLL_MAX_PAY_ITEM_TYPES}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItem();
                  }
                }}
              />
            </FormField>
            <FormField label="Type" className="min-w-[180px]">
              <FormSelect
                value={newKind}
                searchable={false}
                onChange={(v) => setNewKind(v as PayrollPayItemKind)}
                options={KIND_OPTIONS}
                placeholder="Select"
              />
            </FormField>
            <FormField label="How it is worked out" className="min-w-[200px]">
              <FormSelect
                value={newMode}
                searchable={false}
                onChange={(v) => setNewMode(v as PayrollPayItemCalcMode)}
                options={MODE_OPTIONS}
                placeholder="Select"
              />
            </FormField>
            {newMode !== 'manual' ? (
              <FormField label={newMode === 'fixed' ? 'Amount ৳' : 'Percent'} className="w-28">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                />
              </FormField>
            ) : null}
            {newMode === 'fixed' ? (
              <FormField label="Only if earnings ≥ ৳" className="w-36">
                <Input
                  type="number"
                  min={0}
                  value={newMin}
                  onChange={(e) => setNewMin(e.target.value)}
                />
              </FormField>
            ) : null}
            <Button
              size="sm"
              disabled={busy || !newName.trim() || activeCount >= PAYROLL_MAX_PAY_ITEM_TYPES}
              onClick={addItem}
            >
              <Plus className="size-4" />
              Add
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
