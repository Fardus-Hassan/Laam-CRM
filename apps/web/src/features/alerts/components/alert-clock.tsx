'use client';

import { Minus, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const PRESETS = [
  { label: 'Off', minutes: 0 },
  { label: '5m', minutes: 5 },
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
] as const;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function parts(totalMinutes: number) {
  const safe = Math.max(0, Math.min(24 * 60, Math.trunc(totalMinutes)));
  return { hours: Math.floor(safe / 60), minutes: safe % 60 };
}

export function AlertTimerPicker({
  minutes,
  onChange,
  compact = false,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
  compact?: boolean;
}) {
  const { hours, minutes: mins } = parts(minutes);
  const size = compact ? 112 : 148;

  function setHours(next: number) {
    const hour = Math.max(0, Math.min(24, next));
    onChange(hour === 24 ? 24 * 60 : hour * 60 + mins);
  }

  function setMins(next: number) {
    if (hours >= 24) {
      onChange(24 * 60);
      return;
    }
    onChange(hours * 60 + Math.max(0, Math.min(59, next)));
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <ClockFace
        size={size}
        hours={hours}
        minutes={mins}
        seconds={0}
        showSecond={false}
        muted={minutes <= 0}
      />
      <p className="font-mono text-lg font-semibold tabular-nums tracking-wider">
        {minutes <= 0 ? 'Off' : `${pad(hours)}:${pad(mins)}`}
      </p>
      {compact ? null : (
        <div className="flex items-center gap-3">
          <Stepper label="Hours" value={hours} onChange={setHours} />
          <span className="pb-4 text-lg text-muted-foreground">:</span>
          <Stepper label="Min" value={mins} onChange={setMins} />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs',
              minutes === preset.minutes
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-muted-foreground hover:bg-muted',
            )}
            onClick={() => onChange(preset.minutes)}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AlertCountdown({
  endsAt,
  now,
  size = 96,
}: {
  endsAt: string;
  now: number;
  size?: number;
}) {
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const total = Math.ceil(left / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;

  return (
    <div className="flex flex-col items-center">
      <ClockFace size={size} hours={hours % 12} minutes={minutes} seconds={seconds} showSecond />
      <p className="mt-1 font-mono text-sm font-semibold tabular-nums tracking-wide">
        {pad(hours)}:{pad(minutes)}:{pad(seconds)}
      </p>
    </div>
  );
}

function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <Button type="button" size="icon" variant="outline" className="size-7" aria-label={`Increase ${label}`} onClick={() => onChange(value + 1)}>
        <Plus className="size-3.5" />
      </Button>
      <span className="w-10 text-center font-mono text-sm tabular-nums">{pad(value)}</span>
      <Button type="button" size="icon" variant="outline" className="size-7" aria-label={`Decrease ${label}`} onClick={() => onChange(value - 1)}>
        <Minus className="size-3.5" />
      </Button>
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</span>
    </div>
  );
}

function ClockFace({
  size,
  hours,
  minutes,
  seconds,
  showSecond,
  muted = false,
}: {
  size: number;
  hours: number;
  minutes: number;
  seconds: number;
  showSecond: boolean;
  muted?: boolean;
}) {
  const c = size / 2;
  const outer = size / 2 - 4;
  const ticks = Array.from({ length: 12 }, (_, index) => {
    const angle = ((index * 30 - 90) * Math.PI) / 180;
    const inner = outer - (index % 3 === 0 ? 8 : 5);
    return {
      x1: c + Math.cos(angle) * inner,
      y1: c + Math.sin(angle) * inner,
      x2: c + Math.cos(angle) * outer,
      y2: c + Math.sin(angle) * outer,
      strong: index % 3 === 0,
    };
  });
  const minuteAngle = minutes * 6 + seconds * 0.1;
  const hourAngle = (hours % 12) * 30 + minutes * 0.5;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className={cn(muted && 'opacity-45')}>
      <circle cx={c} cy={c} r={outer} className="fill-muted/40 stroke-border" strokeWidth="1.5" />
      {ticks.map((tick) => (
        <line
          key={`${tick.x2}-${tick.y2}`}
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
          className={tick.strong ? 'stroke-foreground' : 'stroke-muted-foreground'}
          strokeWidth={tick.strong ? 2 : 1}
          strokeLinecap="round"
        />
      ))}
      <Hand cx={c} cy={c} angle={hourAngle} length={outer * 0.48} width={3} />
      <Hand cx={c} cy={c} angle={minuteAngle} length={outer * 0.7} width={2} />
      {showSecond ? <Hand cx={c} cy={c} angle={seconds * 6} length={outer * 0.78} width={1} accent /> : null}
      <circle cx={c} cy={c} r={3.5} className="fill-primary" />
    </svg>
  );
}

function Hand({
  cx,
  cy,
  angle,
  length,
  width,
  accent = false,
}: {
  cx: number;
  cy: number;
  angle: number;
  length: number;
  width: number;
  accent?: boolean;
}) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return (
    <line
      x1={cx}
      y1={cy}
      x2={cx + Math.cos(rad) * length}
      y2={cy + Math.sin(rad) * length}
      className={accent ? 'stroke-primary' : 'stroke-foreground'}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}
