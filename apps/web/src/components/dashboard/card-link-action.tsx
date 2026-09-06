'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useIsDashboardPreview } from '@/features/dashboard/providers/dashboard-preview-mode';

type CardLinkActionProps = {
  href: string;
  label?: string;
  className?: string;
};

export function CardLinkAction({
  href,
  label = 'View all',
  className,
}: CardLinkActionProps) {
  const isPreview = useIsDashboardPreview();
  const classNames = cn(
    'h-7 shrink-0 gap-0.5 whitespace-nowrap text-xs text-primary dark:hover:text-primary',
    className,
  );

  if (isPreview) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 text-xs font-medium text-primary',
          className,
        )}
        aria-hidden
      >
        {label}
        <ChevronRight className="size-3.5" />
      </span>
    );
  }

  return (
    <Button variant="ghost" size="xs" className={classNames} asChild>
      <Link href={href} prefetch={false}>
        {label}
        <ChevronRight className="size-3.5" />
      </Link>
    </Button>
  );
}
