'use client';

import * as React from 'react';

import { cn } from '@/lib/utils';

/** Tiny uppercase label + value — dense profile fields. */
export function DenseField({
  label,
  value,
  className,
  wrap = false,
}: {
  label: string;
  value?: React.ReactNode;
  className?: string;
  wrap?: boolean;
}) {
  const empty =
    value == null ||
    (typeof value === 'string' && value.trim() === '');
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          'mt-0.5 text-[13px] leading-snug',
          wrap ? 'break-words whitespace-pre-wrap' : 'truncate',
          empty && 'text-muted-foreground',
        )}
      >
        {empty ? '—' : value}
      </dd>
    </div>
  );
}

export function DenseSection({
  title,
  children,
  className,
  cols = 'default',
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
  cols?: 'default' | 'tight';
}) {
  return (
    <section className={cn(title ? 'space-y-2' : undefined, className)}>
      {title ? (
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </h3>
      ) : null}
      <dl
        className={cn(
          'grid gap-x-3 gap-y-2.5',
          cols === 'tight'
            ? 'grid-cols-2 sm:grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
        )}
      >
        {children}
      </dl>
    </section>
  );
}

export function FactChip({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'warn' | 'ok';
}) {
  return (
    <div
      className={cn(
        'min-w-[6.5rem] rounded-md border px-2.5 py-1.5',
        tone === 'warn' && 'border-amber-500/30 bg-amber-500/5',
        tone === 'ok' && 'border-emerald-500/30 bg-emerald-500/5',
        tone === 'default' && 'bg-muted/30',
      )}
    >
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 text-[13px] font-medium tabular-nums leading-tight">
        {value}
      </p>
    </div>
  );
}

export function ProfileTabBar<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const active = root.querySelector<HTMLElement>('[data-active="true"]');
    active?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [value]);

  return (
    <div className="sticky top-0 z-10 -mx-3 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-4 sm:px-4">
      <div
        ref={scrollerRef}
        className="flex gap-0.5 overflow-x-auto pb-px [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active ? 'true' : undefined}
              onClick={() => onChange(opt.value)}
              className={cn(
                'shrink-0 border-b-2 px-2.5 py-2 text-[12px] font-medium transition-colors',
                active
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DensePanel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-lg border bg-card/40',
        className,
      )}
    >
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
          {title ? (
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              {title}
            </h3>
          ) : (
            <span />
          )}
          {action}
        </div>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export function DenseRow({
  title,
  meta,
  trailing,
}: {
  title: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/60 py-1.5 last:border-0">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium leading-snug">{title}</p>
        {meta ? (
          <p className="truncate text-[11px] text-muted-foreground">{meta}</p>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}
