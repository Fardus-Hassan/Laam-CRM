'use client';

import Link from 'next/link';

import { cn } from '@/lib/utils';

/** Clickable employee name → HR profile. Use wherever a list shows a name. */
export function EmployeeNameLink({
  employeeId,
  name,
  className,
  title,
}: {
  employeeId: string;
  name: string;
  className?: string;
  title?: string;
}) {
  const id = employeeId.trim();
  if (!id) {
    return <span className={className}>{name}</span>;
  }
  return (
    <Link
      href={`/dashboard/hr/employees/${encodeURIComponent(id)}`}
      className={cn(
        'rounded-sm font-medium text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      title={title ?? `Open profile · ${name}`}
      onClick={(e) => e.stopPropagation()}
    >
      {name}
    </Link>
  );
}
