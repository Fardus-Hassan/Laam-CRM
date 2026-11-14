'use client';

import { Info } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type InfoHintProps = {
  content: string;
  className?: string;
  /** Accessible name for the icon button. */
  label?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
};

/** Compact (i) control — details on hover / focus / click. */
export function InfoHint({
  content,
  className,
  label = 'More information',
  side = 'top',
}: InfoHintProps) {
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              'size-5 shrink-0 text-muted-foreground hover:text-foreground',
              className,
            )}
            aria-label={label}
          >
            <Info className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side={side} className="max-w-xs text-xs leading-relaxed">
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
