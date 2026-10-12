'use client';

import type { ReactNode } from 'react';

import { DateRangePicker } from '@/components/date-range/date-range-picker';
import { FormField } from '@/components/form/form-field';
import { FormSelect } from '@/components/form/form-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { queryParam } from '@/lib/use-persist-query';
import { cn } from '@/lib/utils';

export type MetaPeriodPreset = 'today' | 'yesterday' | '3' | '7' | 'custom';
export type MetaCompareMode = 'previous' | 'custom';

const DATE_PRESETS: Array<{ id: MetaPeriodPreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '3', label: '3 days' },
  { id: '7', label: '7 days' },
  { id: 'custom', label: 'Custom' },
];

export function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function shift(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + days);
  return ymd(date);
}

export function presetRange(preset: Exclude<MetaPeriodPreset, 'custom'>): { from: string; to: string } {
  const today = ymd(new Date());
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') {
    const day = shift(today, -1);
    return { from: day, to: day };
  }
  const length = preset === '3' ? 3 : 7;
  return { from: shift(today, -(length - 1)), to: today };
}

/** The same number of days, ending the day before `from`. */
export function previousRange(from: string, to: string): { from: string; to: string } {
  const start = new Date(`${from}T00:00:00`).getTime();
  const end = new Date(`${to}T00:00:00`).getTime();
  const days = Math.max(1, Math.round((end - start) / 86_400_000) + 1);
  const compareTo = shift(from, -1);
  return { from: shift(compareTo, -(days - 1)), to: compareTo };
}

export function readMetaPeriod(params: { get(key: string): string | null }) {
  const raw = params.get('preset') ?? '';
  const preset = (['today', 'yesterday', '3', '7', 'custom'].includes(raw) ? raw : 'today') as MetaPeriodPreset;
  const fallback = presetRange(preset === 'custom' ? 'today' : preset);
  const from = queryParam(params, 'from', fallback.from);
  const to = queryParam(params, 'to', fallback.to);
  const compareMode: MetaCompareMode = params.get('comparePreset') === 'custom' ? 'custom' : 'previous';
  const previous = previousRange(from, to);
  const compare =
    compareMode === 'custom'
      ? {
          from: queryParam(params, 'compareFrom', previous.from),
          to: queryParam(params, 'compareTo', previous.to),
        }
      : previous;
  return { preset, from, to, compareMode, compare };
}

export function restoreMetaPeriod(next: Record<string, string>) {
  const preset = (['today', 'yesterday', '3', '7', 'custom'].includes(next.preset ?? '')
    ? next.preset
    : 'today') as MetaPeriodPreset;
  const fallback = presetRange(preset === 'custom' ? 'today' : preset);
  const from = next.from || fallback.from;
  const to = next.to || fallback.to;
  const compareMode: MetaCompareMode = next.comparePreset === 'custom' ? 'custom' : 'previous';
  const previous = previousRange(from, to);
  const compare =
    compareMode === 'custom' && next.compareFrom && next.compareTo
      ? { from: next.compareFrom, to: next.compareTo }
      : previous;
  return { preset, from, to, compareMode, compare };
}

export function MetaPeriodBar({
  preset,
  from,
  to,
  compareMode,
  compareFrom,
  compareTo,
  onDatePreset,
  onDateCustom,
  onCompareMode,
  onCompareCustom,
}: {
  preset: MetaPeriodPreset;
  from: string;
  to: string;
  compareMode: MetaCompareMode;
  compareFrom: string;
  compareTo: string;
  onDatePreset: (preset: MetaPeriodPreset) => void;
  onDateCustom: (from: string, to: string) => void;
  onCompareMode: (mode: MetaCompareMode) => void;
  onCompareCustom: (from: string, to: string) => void;
}) {
  return (
    <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-stretch">
      <PeriodPanel label="Date">
        <Segment
          value={preset}
          options={DATE_PRESETS}
          onChange={onDatePreset}
        />
        {preset === 'custom' ? (
          <RangePicker from={from} to={to} onChange={onDateCustom} />
        ) : (
          <RangeText from={from} to={to} />
        )}
      </PeriodPanel>
      <div className="hidden items-center px-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground lg:flex">
        vs
      </div>
      <PeriodPanel label="Compare">
        <Segment
          value={compareMode}
          options={[
            { id: 'previous', label: 'Previous period' },
            { id: 'custom', label: 'Custom' },
          ]}
          onChange={onCompareMode}
        />
        {compareMode === 'custom' ? (
          <RangePicker from={compareFrom} to={compareTo} onChange={onCompareCustom} />
        ) : (
          <RangeText from={compareFrom} to={compareTo} hint="Same length, just before this date" />
        )}
      </PeriodPanel>
    </div>
  );
}

export function MetaAmountFilter({
  label,
  op,
  onOp,
  value,
  onValue,
  placeholder,
}: {
  label: string;
  op: 'gte' | 'eq' | 'lte';
  onOp: (op: 'gte' | 'eq' | 'lte') => void;
  value: string;
  onValue: (value: string) => void;
  placeholder: string;
}) {
  return (
    <FormField label={label}>
      <div className="flex gap-2">
        <div className="w-20 shrink-0">
          <FormSelect
            value={op}
            onChange={(next) => onOp(next as 'gte' | 'eq' | 'lte')}
            options={[
              { value: 'gte', label: '≥' },
              { value: 'eq', label: '=' },
              { value: 'lte', label: '≤' },
            ]}
          />
        </div>
        <Input
          inputMode="decimal"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onValue(event.target.value)}
        />
      </div>
    </FormField>
  );
}

function PeriodPanel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2 rounded-lg bg-muted/40 p-3">
      <p className="text-xs font-medium">{label}</p>
      {children}
    </div>
  );
}

function Segment<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((item) => (
        <Button
          key={item.id}
          type="button"
          size="sm"
          variant={value === item.id ? 'default' : 'outline'}
          className={cn('h-8', value === item.id ? '' : 'bg-background')}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </Button>
      ))}
    </div>
  );
}

function RangeText({ from, to, hint }: { from: string; to: string; hint?: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="tabular-nums text-foreground">
        {from} — {to}
      </span>
      {hint ? <span className="mt-0.5 block">{hint}</span> : null}
    </p>
  );
}

function RangePicker({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}) {
  return (
    <DateRangePicker
      align="start"
      allowAllTime={false}
      fullWidth
      value={{ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) }}
      onChange={(range) => {
        if (!range?.from || !range.to) return;
        onChange(ymd(range.from), ymd(range.to));
      }}
    />
  );
}
