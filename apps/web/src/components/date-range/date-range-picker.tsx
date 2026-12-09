'use client';

import * as React from 'react';
import { format, isSameDay } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import type { DateRange } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { FORM_CONTROL_HEIGHT_CLASS } from '@/components/form/form-control';
import { useIsMobile } from '@/hooks/use-mobile';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { formatClockLabel, formatClockRange } from '@/lib/clock-time';
import {
  DATE_RANGE_PRESETS,
  detectDateRangePreset,
  formatDateRangeLabel,
  formatDateRangeLabelLong,
  resolvePresetToRange,
  type DateRangePresetId,
} from '@/lib/date-range';

export type DateRangeApply = {
  preset: DateRangePresetId;
  /** Set only for a custom range that is not the full day. */
  timeFrom?: string;
  timeTo?: string;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour));
const MINUTES = Array.from({ length: 60 }, (_, minute) =>
  String(minute).padStart(2, '0'),
);

function splitClock(
  value: string | undefined,
  fallbackHour: string,
  fallbackMinute: string,
) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
  if (!match) return { hour: fallbackHour, minute: fallbackMinute };
  return { hour: String(Number(match[1])), minute: match[2] };
}

function toClock(hour: string, minute: string): string {
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

type DateRangePickerProps = {
  value: DateRange | undefined;
  onChange: (range: DateRange | undefined, apply?: DateRangeApply) => void;
  className?: string;
  align?: 'start' | 'center' | 'end';
  numberOfMonths?: number;
  placeholder?: string;
  variant?: React.ComponentProps<typeof Button>['variant'];
  size?: React.ComponentProps<typeof Button>['size'];
  /** Show Max / All Time preset (default true). */
  allowAllTime?: boolean;
  /** Disable selecting future dates (default true). */
  disableFuture?: boolean;
  /** Optional controlled preset highlight. */
  preset?: DateRangePresetId;
  onPresetChange?: (preset: DateRangePresetId) => void;
  /** Fill the cell like other form controls (filter grids). */
  fullWidth?: boolean;
  /** Extra classes for the popover panel (for example a higher z-index inside a dialog). */
  contentClassName?: string;
  /** Custom Range gets a start time and an end time under the calendar. */
  enableCustomTime?: boolean;
  timeFrom?: string;
  timeTo?: string;
};

export function DateRangePicker({
  value,
  onChange,
  className,
  align = 'end',
  numberOfMonths = 2,
  placeholder = 'All Time',
  variant = 'outline',
  size = 'sm',
  allowAllTime = true,
  disableFuture = true,
  preset: presetProp,
  onPresetChange,
  fullWidth = false,
  contentClassName,
  enableCustomTime = false,
  timeFrom,
  timeTo,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<DateRange | undefined>(value);
  const [activePreset, setActivePreset] = React.useState<DateRangePresetId>(
    () => presetProp ?? detectDateRangePreset(value),
  );
  const initialFrom = splitClock(timeFrom, '0', '00');
  const initialTo = splitClock(timeTo, '23', '59');
  const [fromHour, setFromHour] = React.useState(initialFrom.hour);
  const [fromMinute, setFromMinute] = React.useState(initialFrom.minute);
  const [toHour, setToHour] = React.useState(initialTo.hour);
  const [toMinute, setToMinute] = React.useState(initialTo.minute);
  const isMobile = useIsMobile();
  const months = isMobile ? 1 : numberOfMonths;

  const presets = React.useMemo(
    () => DATE_RANGE_PRESETS.filter((p) => allowAllTime || p.id !== 'all_time'),
    [allowAllTime],
  );

  React.useEffect(() => {
    if (!open) return;
    setDraft(value);
    setActivePreset(presetProp ?? detectDateRangePreset(value));
    const start = splitClock(timeFrom, '0', '00');
    const end = splitClock(timeTo, '23', '59');
    setFromHour(start.hour);
    setFromMinute(start.minute);
    setToHour(end.hour);
    setToMinute(end.minute);
  }, [open, value, presetProp, timeFrom, timeTo]);

  const appliedPreset = presetProp ?? detectDateRangePreset(value);
  const presetLabel =
    DATE_RANGE_PRESETS.find((preset) => preset.id === appliedPreset)?.label ??
    placeholder;
  const draftFromClock = toClock(fromHour, fromMinute);
  const draftToClock = toClock(toHour, toMinute);
  const appliedTime =
    timeFrom &&
    timeTo &&
    (appliedPreset === 'hourly' ||
      (enableCustomTime &&
        appliedPreset === 'custom' &&
        !(timeFrom === '00:00' && timeTo === '23:59')))
      ? formatClockRange(timeFrom, timeTo)
      : undefined;
  const label =
    appliedPreset === 'hourly'
      ? value?.from
        ? `Hourly · ${formatDateRangeLabel(value)}${appliedTime ? ` · ${appliedTime}` : ''}`
        : 'Hourly'
      : appliedPreset === 'custom'
        ? value?.from
          ? appliedTime
            ? `${formatDateRangeLabel(value)} · ${appliedTime}`
            : formatDateRangeLabel(value)
          : placeholder
        : presetLabel;
  const showCustomTime = enableCustomTime && activePreset === 'custom';
  const showHourlyTime = activePreset === 'hourly';
  const showClock = showCustomTime || showHourlyTime;
  const sameDayInverted = Boolean(
    showCustomTime &&
      draft?.from &&
      draft?.to &&
      isSameDay(draft.from, draft.to) &&
      draftFromClock > draftToClock,
  );
  const hourlyInverted = showHourlyTime && draftFromClock > draftToClock;
  const footerLabel =
    showHourlyTime && draft?.from && draft?.to
      ? `Each day ${formatClockLabel(draftFromClock)} – ${formatClockLabel(draftToClock)} · ${formatDateRangeLabel(draft)}`
      : showCustomTime && draft?.from && draft?.to
      ? `${format(draft.from, 'dd/MM/yyyy')} ${formatClockLabel(draftFromClock)} – ${format(draft.to, 'dd/MM/yyyy')} ${formatClockLabel(draftToClock)}`
      : formatDateRangeLabelLong(
          draft?.from && draft?.to
            ? draft
            : activePreset === 'all_time'
              ? undefined
              : draft,
        );

  function commit(next: DateRange | undefined, preset: DateRangePresetId) {
    setActivePreset(preset);
    onPresetChange?.(preset);
    if (preset === 'hourly' || (enableCustomTime && preset === 'custom')) {
      const from = toClock(fromHour, fromMinute);
      const to = toClock(toHour, toMinute);
      const fullDay = preset === 'custom' && from === '00:00' && to === '23:59';
      onChange(next, {
        preset,
        timeFrom: fullDay ? undefined : from,
        timeTo: fullDay ? undefined : to,
      });
    } else {
      onChange(next, { preset });
    }
    setOpen(false);
  }

  function handlePresetClick(id: DateRangePresetId) {
    setActivePreset(id);
    if (id === 'custom' || id === 'hourly') {
      setDraft(value?.from ? value : resolvePresetToRange(id === 'hourly' ? 'last_7' : 'last_30'));
      return;
    }
    if (id === 'all_time') {
      commit(undefined, 'all_time');
      return;
    }
    commit(resolvePresetToRange(id), id);
  }

  function handleApply() {
    if (activePreset === 'custom' || activePreset === 'hourly') {
      if (!draft?.from || !draft.to || hourlyInverted) return;
      commit(draft, activePreset);
      return;
    }
    if (activePreset === 'all_time') {
      commit(undefined, 'all_time');
      return;
    }
    commit(resolvePresetToRange(activePreset), activePreset);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          className={cn(
            'w-full justify-start gap-2 font-normal text-foreground',
            fullWidth
              ? cn(FORM_CONTROL_HEIGHT_CLASS, 'min-w-0 px-3')
              : 'sm:w-auto',
            !value?.from && 'text-muted-foreground',
            className,
          )}
        >
          <CalendarIcon className="size-4 shrink-0 opacity-70" />
          <span className="truncate text-left">{label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn('w-auto max-w-[calc(100vw-1rem)] p-0', contentClassName)}
        align={isMobile ? 'center' : align}
      >
        <div className="flex flex-col sm:flex-row">
          <div className="flex max-h-72 flex-row gap-1 overflow-x-auto border-b p-2 sm:max-h-none sm:w-40 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={cn(
                  'shrink-0 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
                  activePreset === preset.id
                    ? 'bg-primary text-primary-foreground'
                    : 'hover:bg-muted',
                )}
                onClick={() => handlePresetClick(preset.id)}
              >
                {preset.id === 'all_time' ? 'Max' : preset.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col">
            <Calendar
              mode="range"
              defaultMonth={draft?.from ?? value?.from ?? new Date()}
              selected={draft}
              onSelect={(range) => {
                setActivePreset((current) => (current === 'hourly' ? 'hourly' : 'custom'));
                setDraft(range);
              }}
              numberOfMonths={months}
              disabled={disableFuture ? { after: new Date() } : undefined}
            />
            {showClock ? (
              <div className="flex items-center justify-between gap-4 border-t px-3 py-2.5">
                <ClockPair
                  hour={fromHour}
                  minute={fromMinute}
                  hourLabel="Start hour"
                  minuteLabel="Start minute"
                  onHour={setFromHour}
                  onMinute={setFromMinute}
                />
                <ClockPair
                  hour={toHour}
                  minute={toMinute}
                  hourLabel="End hour"
                  minuteLabel="End minute"
                  onHour={setToHour}
                  onMinute={setToMinute}
                />
              </div>
            ) : null}
            <div className="flex flex-col gap-2 border-t px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p
                className={cn(
                  'text-xs text-muted-foreground',
                  (sameDayInverted || hourlyInverted) && 'text-destructive',
                )}
              >
                {sameDayInverted || hourlyInverted
                  ? 'End time is before the start time.'
                  : footerLabel}
              </p>
              <div className="flex justify-end gap-2">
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
                  onClick={handleApply}
                  disabled={
                    ((activePreset === 'custom' || activePreset === 'hourly') &&
                      !(draft?.from && draft?.to)) ||
                    hourlyInverted
                  }
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ClockPair({
  hour,
  minute,
  hourLabel,
  minuteLabel,
  onHour,
  onMinute,
}: {
  hour: string;
  minute: string;
  hourLabel: string;
  minuteLabel: string;
  onHour: (value: string) => void;
  onMinute: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <ClockSelect
        value={hour}
        options={HOURS}
        ariaLabel={hourLabel}
        onChange={onHour}
      />
      <span className="text-sm text-muted-foreground">:</span>
      <ClockSelect
        value={minute}
        options={MINUTES}
        ariaLabel={minuteLabel}
        onChange={onMinute}
      />
    </div>
  );
}

function ClockSelect({
  value,
  options,
  ariaLabel,
  onChange,
}: {
  value: string;
  options: string[];
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-8 min-w-[3.25rem] cursor-pointer rounded-md border border-border bg-muted/60 px-1.5 text-sm tabular-nums text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}
