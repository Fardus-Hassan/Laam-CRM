'use client';

import * as React from 'react';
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
  content: React.ReactNode;
  className?: string;
  contentClassName?: string;
  /** Accessible name for the icon button. */
  label?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
};

/** Compact (i) control — details on hover / focus / click. */
export function InfoHint({
  content,
  className,
  contentClassName,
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
        <TooltipContent
          side={side}
          className={cn(
            'max-w-sm whitespace-pre-wrap text-xs leading-relaxed',
            contentClassName,
          )}
        >
          {content}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
