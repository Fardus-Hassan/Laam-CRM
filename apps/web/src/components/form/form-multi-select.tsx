'use client';

import * as React from 'react';
import { ChevronDown, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

import type { FormComboboxOption } from './form-combobox';
import { FORM_CONTROL_HEIGHT_CLASS } from './form-control';

type FormMultiSelectProps = {
  id?: string;
  value: string[];
  onChange: (value: string[]) => void;
  options: FormComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  /** Show the search box even when the list is short. */
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  portal?: boolean;
};

export function FormMultiSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'All',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No results found',
  searchable = false,
  disabled,
  className,
  portal = false,
}: FormMultiSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const selected = React.useMemo(() => new Set(value), [value]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(q) ||
        option.description?.toLowerCase().includes(q),
    );
  }, [options, query]);

  const selectedLabels = options.filter((o) => selected.has(o.value)).map((o) => o.label);
  const triggerLabel =
    selectedLabels.length === 0
      ? placeholder
      : selectedLabels.length <= 2
        ? selectedLabels.join(', ')
        : `${selectedLabels.length} selected`;

  function toggle(optionValue: string) {
    const next = new Set(selected);
    if (next.has(optionValue)) next.delete(optionValue);
    else next.add(optionValue);
    onChange(options.filter((o) => next.has(o.value)).map((o) => o.value));
  }

  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            FORM_CONTROL_HEIGHT_CLASS,
            'w-full min-w-0 shrink justify-between gap-2 px-3 font-normal',
            !selectedLabels.length && 'text-muted-foreground',
            open && 'border-primary/50 ring-1 ring-primary/20',
            className,
          )}
        >
          <span className="truncate">{triggerLabel}</span>
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 opacity-60 transition-transform duration-200',
              open && 'rotate-180',
            )}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        portal={portal}
        className={cn(
          'w-[var(--radix-popover-trigger-width)] min-w-56 overflow-hidden p-0',
          portal && 'z-[100]',
        )}
        align="start"
        collisionPadding={12}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {searchable || options.length > 6 ? (
          <div className="border-b border-border/70 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className={cn(
                  FORM_CONTROL_HEIGHT_CLASS,
                  'flex w-full rounded-md border border-input bg-background py-0 pr-3 pl-9 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              />
            </div>
          </div>
        ) : null}
        <div className="custom-scrollbar max-h-56 overflow-y-auto overscroll-contain p-1">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            filtered.map((option) => (
              <label
                key={option.value}
                className="flex w-full cursor-pointer items-start gap-2 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <Checkbox
                  className="mt-0.5"
                  checked={selected.has(option.value)}
                  onCheckedChange={() => toggle(option.value)}
                />
                <span className="min-w-0">
                  <span className="block font-medium">{option.label}</span>
                  {option.description ? (
                    <span className="block text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </label>
            ))
          )}
        </div>
        {value.length ? (
          <div className="border-t border-border/70 p-1">
            <button
              type="button"
              className="w-full rounded-md px-3 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
              onClick={() => onChange([])}
            >
              Clear selection
            </button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
