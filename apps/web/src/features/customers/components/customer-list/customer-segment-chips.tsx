'use client';

import Link from 'next/link';
import type { CustomerSegmentCount } from '@laam/types';

import { cn } from '@/lib/utils';

type CustomerSegmentChipsProps = {
  segments: CustomerSegmentCount[];
  activeId: string;
  mode?: 'segment' | 'status' | 'tag';
  className?: string;
  onSelect?: (id: string) => void;
};

export function CustomerSegmentChips({
  segments,
  activeId,
  mode = 'segment',
  className,
  onSelect,
}: CustomerSegmentChipsProps) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {segments.map((segment) => {
        const isActive = segment.id === activeId;
        const href =
          mode === 'status'
            ? isActive
              ? '/dashboard/customers'
              : `/dashboard/customers?status=${encodeURIComponent(segment.id)}`
            : segment.id === 'all'
              ? '/dashboard/customers'
              : `/dashboard/customers?segment=${encodeURIComponent(segment.id)}`;
        const chipClass = cn(
          'inline-flex max-w-[16rem] items-center gap-1.5 rounded-2xl border px-2.5 py-1 text-xs font-medium transition-colors',
          isActive
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
        );
        const count = (
          <span
            className={cn(
              'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
              isActive ? 'bg-primary-foreground/20' : 'bg-muted',
            )}
          >
            {segment.count}
          </span>
        );
        const label = (
          <span className="min-w-0 whitespace-normal break-words leading-tight" title={segment.label}>
            {segment.label}
          </span>
        );

        if (mode === 'tag' && onSelect) {
          return (
            <button
              key={`${mode}-${segment.id}`}
              type="button"
              className={chipClass}
              title={segment.label}
              onClick={() => onSelect(isActive ? '' : segment.id)}
            >
              {label}
              {count}
            </button>
          );
        }

        return (
          <Link
            key={`${mode}-${segment.id}`}
            href={href}
            className={chipClass}
          >
            {label}
            {count}
          </Link>
        );
      })}
    </div>
  );
}
