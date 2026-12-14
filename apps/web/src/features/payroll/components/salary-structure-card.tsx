'use client';

import * as React from 'react';
import type {
  PayrollAllowanceType,
  SalaryStructure,
  SalaryStructureItemMode,
  SalaryStructureRule,
} from '@laam/types';
import {
  applySalaryStructure,
  minGrossForSalaryStructure,
} from '@laam/types';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ORDER_CARD_CLASS,
  ORDER_SECTION_BODY_CLASS,
  ORDER_SECTION_HEADER_CLASS,
} from '@/features/orders/components/create-order/section-layout';
import { payrollApi } from '@/features/payroll/api/payroll-api';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

type DraftItem = {
  key: string;
  allowanceTypeId: string;
  mode: SalaryStructureItemMode;
  value: string;
};

const MODE_OPTIONS: Array<{ value: SalaryStructureItemMode; label: string }> = [
  { value: 'percent_basic', label: '% of basic' },
  { value: 'percent_gross', label: '% of gross' },
  { value: 'fixed', label: 'Fixed ৳' },
];

function money(n: number): string {
  return new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(
    Math.round(n),
  );
}

let keySeq = 0;
const nextKey = () => `item-${++keySeq}`;

function toDraft(structure: SalaryStructure | null): DraftItem[] {
  return (structure?.items ?? []).map((i) => ({
    key: nextKey(),
    allowanceTypeId: i.allowanceTypeId,
    mode: i.mode,
    value: String(i.value),
  }));
}

export function SalaryStructureCard({
  structure,
  allowanceTypes,
  canManage,
  onSaved,
}: {
  structure: SalaryStructure | null;
  /** Active allowance types only. */
  allowanceTypes: PayrollAllowanceType[];
  canManage: boolean;
  onSaved: (next: SalaryStructure) => void;
}) {
  const [enabled, setEnabled] = React.useState(false);
  const [basicPercent, setBasicPercent] = React.useState('50');
  const [items, setItems] = React.useState<DraftItem[]>([]);
  const [remainderId, setRemainderId] = React.useState('');
  const [sampleGross, setSampleGross] = React.useState('30000');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!structure) return;
    setEnabled(structure.enabled);
    setBasicPercent(String(structure.basicPercent));
    setItems(toDraft(structure));
    setRemainderId(structure.remainderAllowanceTypeId ?? '');
  }, [structure]);

  const typeName = React.useCallback(
    (id: string) => allowanceTypes.find((t) => t.id === id)?.name ?? 'Unknown',
    [allowanceTypes],
  );

  const rule: SalaryStructureRule = React.useMemo(
    () => ({
      basicPercent: Number(basicPercent) || 0,
      items: items
        .filter((i) => i.allowanceTypeId)
        .map((i) => ({
          allowanceTypeId: i.allowanceTypeId,
          mode: i.mode,
          value: Number(i.value) || 0,
        })),
      remainderAllowanceTypeId: remainderId,
    }),
    [basicPercent, items, remainderId],
  );

  const error = React.useMemo(() => {
    const pct = Number(basicPercent);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100) {
      return 'Basic must be 1–100% of gross';
    }
    if (!remainderId) return 'Pick the allowance that gets the remaining amount';
    if (items.some((i) => !i.allowanceTypeId)) {
      return 'Pick an allowance for every row (or remove it)';
    }
    const ids = items.map((i) => i.allowanceTypeId);
    if (new Set(ids).size !== ids.length) {
      return 'Each allowance can appear only once';
    }
    if (ids.includes(remainderId)) {
      return `${typeName(remainderId)} gets the remaining amount — remove it from the list`;
    }
    for (const i of items) {
      const v = Number(i.value);
      if (!Number.isFinite(v) || v < 0) return 'Values must be 0 or more';
      if (i.mode !== 'fixed' && v > 100) return 'Percent must be 0–100';
    }
    if (minGrossForSalaryStructure(rule) === null) {
      return 'Percentages add up to more than 100% of gross';
    }
    return null;
  }, [basicPercent, items, remainderId, rule, typeName]);

  const minGross = error ? null : minGrossForSalaryStructure(rule);
  const preview = React.useMemo(() => {
    if (error) return null;
    const gross = Number(sampleGross) || 0;
    return gross > 0 ? applySalaryStructure(gross, rule) : null;
  }, [error, rule, sampleGross]);

  const typeOptions = allowanceTypes.map((t) => ({ value: t.id, label: t.name }));
  const usedIds = new Set(items.map((i) => i.allowanceTypeId));
  const canAddRow = allowanceTypes.some(
    (t) => !usedIds.has(t.id) && t.id !== remainderId,
  );
  const locked = !canManage || saving;

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function addRow() {
    const free = allowanceTypes.find(
      (t) => !usedIds.has(t.id) && t.id !== remainderId,
    );
    setItems((prev) => [
      ...prev,
      {
        key: nextKey(),
        allowanceTypeId: free?.id ?? '',
        mode: 'percent_basic',
        value: '0',
      },
    ]);
  }

  async function handleSave() {
    if (error) {
      toast.error(error);
      return;
    }
    const turningOn = enabled && !structure?.enabled;
    const message = enabled
      ? turningOn
        ? 'Turn on the salary structure? Every employee’s basic and allowances will follow it, split from their gross. Already approved or paid months stay unchanged.'
        : 'Save the salary structure? Every employee’s salary split updates. Already approved or paid months stay unchanged.'
      : 'Turn off the salary structure? Each employee keeps their last split and you can edit it per person again.';
    if (!window.confirm(message)) return;
    setSaving(true);
    try {
      const result = await payrollApi.saveSalaryStructure({
        enabled,
        basicPercent: Number(basicPercent),
        items: rule.items,
        remainderAllowanceTypeId: remainderId,
      });
      onSaved(result.structure);
      toast.success(
        enabled
          ? `Salary structure saved — applies to ${result.profilesAffected} employee(s). Regenerate the draft payroll to apply it to this month.`
          : 'Salary structure turned off',
      );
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
          <CardTitle className="text-sm">
            Salary structure (applies to everyone)
          </CardTitle>
          <Badge variant="secondary">{structure?.enabled ? 'On' : 'Off'}</Badge>
        </div>
      </CardHeader>
      <CardContent className={cn(ORDER_SECTION_BODY_CLASS, 'space-y-4')}>
        <p className="text-sm text-muted-foreground">
          Set how gross salary is split once. When on, HR enters only the gross
          for each employee — basic and allowances are calculated
          automatically. Amounts are whole taka; whatever is left goes to the
          remainder allowance so the total always equals gross.
        </p>

        <div className="flex items-center gap-2">
          <Checkbox
            id="salary-structure-enabled"
            checked={enabled}
            disabled={locked}
            onCheckedChange={(v) => setEnabled(v === true)}
          />
          <Label htmlFor="salary-structure-enabled">
            Use this structure for all employees
          </Label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Basic (% of gross)">
            <Input
              type="number"
              min={1}
              max={100}
              value={basicPercent}
              disabled={locked}
              onChange={(e) => setBasicPercent(e.target.value)}
            />
          </FormField>
          <FormField label="Remaining amount goes to">
            <FormSelect
              value={remainderId}
              onChange={setRemainderId}
              options={typeOptions}
              placeholder="Select allowance"
              disabled={locked}
            />
          </FormField>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Allowances</p>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No allowance rules — everything after basic goes to{' '}
              {remainderId ? typeName(remainderId) : 'the remainder allowance'}.
            </p>
          ) : null}
          {items.map((item) => (
            <div
              key={item.key}
              className="flex flex-wrap items-end gap-2 rounded-lg border border-border/60 px-3 py-2"
            >
              <FormField label="Allowance" className="min-w-[180px] flex-1">
                <FormSelect
                  value={item.allowanceTypeId}
                  onChange={(v) => updateItem(item.key, { allowanceTypeId: v })}
                  options={typeOptions}
                  placeholder="Select allowance"
                  disabled={locked}
                />
              </FormField>
              <FormField label="Calculated as" className="min-w-[150px]">
                <FormSelect
                  value={item.mode}
                  onChange={(v) =>
                    updateItem(item.key, { mode: v as SalaryStructureItemMode })
                  }
                  options={MODE_OPTIONS}
                  disabled={locked}
                />
              </FormField>
              <FormField
                label={item.mode === 'fixed' ? 'Amount (৳)' : 'Percent'}
                className="w-32"
              >
                <Input
                  type="number"
                  min={0}
                  max={item.mode === 'fixed' ? undefined : 100}
                  value={item.value}
                  disabled={locked}
                  onChange={(e) => updateItem(item.key, { value: e.target.value })}
                />
              </FormField>
              {canManage ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Remove allowance rule"
                  disabled={saving}
                  onClick={() =>
                    setItems((prev) => prev.filter((i) => i.key !== item.key))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </div>
          ))}
          {canManage ? (
            <Button
              size="sm"
              variant="outline"
              disabled={saving || !canAddRow || items.length >= 20}
              onClick={addRow}
            >
              <Plus className="size-4" />
              Add allowance rule
            </Button>
          ) : null}
        </div>

        <div className="space-y-2 rounded-lg bg-muted/40 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <FormField label="Preview with gross (৳)" className="w-44">
              <Input
                type="number"
                min={0}
                value={sampleGross}
                onChange={(e) => setSampleGross(e.target.value)}
              />
            </FormField>
            {minGross ? (
              <p className="pb-2 text-xs text-muted-foreground">
                Minimum gross for this structure: ৳{money(minGross)}
              </p>
            ) : null}
          </div>
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : preview ? (
            <SalaryStructurePreview
              breakdown={preview}
              typeName={typeName}
            />
          ) : null}
        </div>

        {structure?.updatedAt ? (
          <p className="text-xs text-muted-foreground">
            Last saved {formatDateTime(structure.updatedAt)}
            {structure.updatedByName ? ` by ${structure.updatedByName}` : ''}
          </p>
        ) : null}

        {canManage ? (
          <Button size="sm" disabled={saving} onClick={() => void handleSave()}>
            Save structure
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function SalaryStructurePreview({
  breakdown,
  typeName,
}: {
  breakdown: ReturnType<typeof applySalaryStructure>;
  typeName: (id: string) => string;
}) {
  if (breakdown.remainderBdt < 0) {
    return (
      <p className="text-sm text-destructive">
        Gross ৳{money(breakdown.grossBdt)} is too low for this structure.
      </p>
    );
  }
  const rows: Array<[string, number]> = [
    ['Basic', breakdown.basicBdt],
    ...breakdown.allowances.map(
      (a) => [typeName(a.allowanceTypeId), a.amountBdt] as [string, number],
    ),
  ];
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
      {rows.map(([label, amount], idx) => (
        <div
          key={`${label}-${idx}`}
          className="rounded-lg border border-border/60 bg-background px-3 py-2"
        >
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-medium tabular-nums">৳{money(amount)}</p>
        </div>
      ))}
      <div className="rounded-lg border border-border/60 bg-background px-3 py-2">
        <p className="text-xs text-muted-foreground">Total (gross)</p>
        <p className="font-semibold tabular-nums">
          ৳{money(breakdown.basicBdt + breakdown.allowancesTotalBdt)}
        </p>
      </div>
    </div>
  );
}
