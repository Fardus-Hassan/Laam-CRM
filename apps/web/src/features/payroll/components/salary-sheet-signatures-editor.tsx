'use client';

import type { SalarySheetSignature } from '@laam/types';
import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const MAX_SIGNATURES = 6;

/** Sign-off boxes printed under the Excel salary sheet. */
export function SalarySheetSignaturesEditor({
  value,
  onChange,
  disabled,
}: {
  value: SalarySheetSignature[];
  onChange: (next: SalarySheetSignature[]) => void;
  disabled?: boolean;
}) {
  const patch = (index: number, field: keyof SalarySheetSignature, text: string) =>
    onChange(value.map((s, i) => (i === index ? { ...s, [field]: text } : s)));

  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1fr_1fr_1.4fr_auto] gap-2 text-xs text-muted-foreground sm:grid">
        <span>Box title</span>
        <span>Name</span>
        <span>Designation</span>
        <span className="w-8" />
      </div>
      {value.map((s, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
          <Input
            value={s.label}
            maxLength={40}
            placeholder="Prepared By"
            disabled={disabled}
            onChange={(e) => patch(i, 'label', e.target.value)}
          />
          <Input
            value={s.name}
            maxLength={80}
            placeholder="Name"
            disabled={disabled}
            onChange={(e) => patch(i, 'name', e.target.value)}
          />
          <Input
            value={s.title}
            maxLength={120}
            placeholder="e.g. Manager, HR & Admin"
            disabled={disabled}
            onChange={(e) => patch(i, 'title', e.target.value)}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove sign-off box"
            disabled={disabled}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || value.length >= MAX_SIGNATURES}
        onClick={() => onChange([...value, { label: '', name: '', title: '' }])}
      >
        <Plus className="size-4" />
        Add sign-off box
      </Button>
    </div>
  );
}
