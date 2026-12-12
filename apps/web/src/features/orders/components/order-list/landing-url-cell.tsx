'use client';

import * as React from 'react';
import { ExternalLink } from 'lucide-react';

import { DataTableEmptyValue } from '@/components/data-table/cells';
import { cn } from '@/lib/utils';

const PREVIEW_CHARS = 48;

function safeHttpUrl(value?: string): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function LandingUrlCell({ landingUrl }: { landingUrl?: string }) {
  const url = safeHttpUrl(landingUrl);
  const [expanded, setExpanded] = React.useState(false);

  if (!url) return <DataTableEmptyValue />;

  const needsMore = url.length > PREVIEW_CHARS;
  const shown = expanded || !needsMore ? url : `${url.slice(0, PREVIEW_CHARS)}…`;

  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-start gap-1">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            'min-w-0 flex-1 break-all text-[11px] leading-snug text-primary hover:underline',
            !expanded && needsMore && 'line-clamp-2 break-all',
          )}
          title={url}
        >
          {shown}
        </a>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Open link"
        >
          <ExternalLink className="size-3" />
        </a>
      </div>
      {needsMore ? (
        <button
          type="button"
          className="text-[10px] font-medium text-muted-foreground hover:text-foreground hover:underline"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'See less' : 'See more'}
        </button>
      ) : null}
    </div>
  );
}
