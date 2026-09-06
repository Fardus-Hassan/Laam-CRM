'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';

import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';
import { cn } from '@/lib/utils';

type PreviewSafeLinkProps = ComponentProps<typeof Link>;

/** Renders a non-prefetching span inside dashboard layout preview. */
export function PreviewSafeLink({
  href,
  className,
  children,
  ...rest
}: PreviewSafeLinkProps) {
  const isPreview = useIsDashboardPreview();

  if (isPreview) {
    return <span className={cn(className)}>{children}</span>;
  }

  return (
    <Link href={href} prefetch={false} className={className} {...rest}>
      {children}
    </Link>
  );
}
