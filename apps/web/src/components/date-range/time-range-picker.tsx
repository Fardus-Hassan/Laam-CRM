'use client';

import * as React from 'react';
import { Clock } from 'lucide-react';

import { FORM_CONTROL_HEIGHT_CLASS } from '@/components/form/form-control';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { formatClockRange } from '@/lib/clock-time';
import { cn } from '@/lib/utils';

type TimeRangePickerProps = {
  from?: string;
  to?: string;
  onChange: (from: string | undefined, to: string | undefined) => void;
  className?: string;
  fullWidth?: boolean;
};

function normalizeClock(value: string): string {
  return value.trim().slice(0, 5);
}

export function TimeRangePicker({
  from,
  to,
  onChange,
  className,
  fullWidth = false,
}: TimeRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [draftFrom, setDraftFrom] = React.useState(from ?? '');
  const [draftTo, setDraftTo] = React.useState(to ?? '');

  React.useEffect(() => {
    if (!open) return;
    setDraftFrom(from ?? '');
    setDraftTo(to ?? '');
  }, [open, from, to]);

  const active = Boolean(from && to);
  const label = active ? formatClockRange(from, to) : 'Any time';
  const crossesMidnight = Boolean(
    draftFrom && draftTo && draftFrom > draftTo,
  );
  const canApply = Boolean(draftFrom && draftTo);

  function commit(nextFrom: string | undefined, nextTo: string | undefined) {
    onChange(nextFrom, nextTo);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={active ? `Created time ${label}` : 'Created time, any time'}
          className={cn(
            'w-full justify-start gap-2 font-normal text-foreground',
            fullWidth
              ? cn(FORM_CONTROL_HEIGHT_CLASS, 'min-w-0 px-3')
              : 'sm:w-auto',
            !active && 'text-muted-foreground',
            className,
          )}
        >
          <Clock className="size-4 shrink-0 opacity-70" />
          <span className="truncate text-left">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(20.5rem,calc(100vw-1.5rem))] p-0"
      >
        <div className="space-y-1 border-b px-3 py-3">
          <p className="text-sm font-medium">Time of day</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            On every day in the date range. 12 PM to 5 PM keeps only those hours.
          </p>
        </div>

        <div className="space-y-2 px-3 py-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">From</span>
              <Input
                type="time"
                step={60}
                value={draftFrom}
                aria-label="From time"
                onChange={(event) => setDraftFrom(normalizeClock(event.target.value))}
                className={cn(
                  FORM_CONTROL_HEIGHT_CLASS,
                  'bg-background px-2 tabular-nums [color-scheme:light] dark:[color-scheme:dark]',
                )}
              />
            </label>
            <span className="pb-1.5 text-xs text-muted-foreground">to</span>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">To</span>
              <Input
                type="time"
                step={60}
                value={draftTo}
                aria-label="To time"
                onChange={(event) => setDraftTo(normalizeClock(event.target.value))}
                className={cn(
                  FORM_CONTROL_HEIGHT_CLASS,
                  'bg-background px-2 tabular-nums [color-scheme:light] dark:[color-scheme:dark]',
                )}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            {canApply
              ? crossesMidnight
                ? `${formatClockRange(draftFrom, draftTo)} · crosses midnight`
                : formatClockRange(draftFrom, draftTo)
              : 'Pick a start and an end.'}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => commit(undefined, undefined)}
          >
            Clear
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!canApply}
              onClick={() => commit(draftFrom, draftTo)}
            >
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
